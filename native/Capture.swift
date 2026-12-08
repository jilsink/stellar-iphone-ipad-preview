import AVFoundation
import CoreImage
import CoreMediaIO
import Foundation
import IOKit

private let systemObject = CMIOObjectID(kCMIOObjectSystemObject)

private func setCaptureProperty(_ selector: Int, _ value: UInt32) -> OSStatus {
    var address = CMIOObjectPropertyAddress(
        mSelector: CMIOObjectPropertySelector(selector),
        mScope: CMIOObjectPropertyScope(kCMIOObjectPropertyScopeGlobal),
        mElement: CMIOObjectPropertyElement(kCMIOObjectPropertyElementMain)
    )
    var flag = value
    return CMIOObjectSetPropertyData(systemObject, &address, 0, nil, UInt32(MemoryLayout<UInt32>.size), &flag)
}

private func refreshSystemDevices() {
    var address = CMIOObjectPropertyAddress(
        mSelector: CMIOObjectPropertySelector(kCMIOHardwarePropertyDevices),
        mScope: CMIOObjectPropertyScope(kCMIOObjectPropertyScopeGlobal),
        mElement: CMIOObjectPropertyElement(kCMIOObjectPropertyElementMain)
    )
    var size: UInt32 = 0
    guard CMIOObjectGetPropertyDataSize(systemObject, &address, 0, nil, &size) == noErr, size > 0 else { return }
    let data = UnsafeMutableRawPointer.allocate(byteCount: Int(size), alignment: MemoryLayout<CMIOObjectID>.alignment)
    defer { data.deallocate() }
    var used: UInt32 = 0
    _ = CMIOObjectGetPropertyData(systemObject, &address, 0, nil, size, &used, data)
}

private func hasWiredMobileDevice() -> Bool {
    var iterator: io_iterator_t = 0
    guard IOServiceGetMatchingServices(kIOMainPortDefault, IOServiceMatching("IOUSBHostDevice"), &iterator) == KERN_SUCCESS else {
        return false
    }
    defer { IOObjectRelease(iterator) }
    while case let device = IOIteratorNext(iterator), device != 0 {
        defer { IOObjectRelease(device) }
        let vendorValue = IORegistryEntryCreateCFProperty(device, "idVendor" as CFString, kCFAllocatorDefault, 0)
        let vendor = vendorValue?.takeRetainedValue() as? NSNumber
        guard vendor?.intValue == 0x05ac else { continue }
        let productValue = IORegistryEntryCreateCFProperty(device, "USB Product Name" as CFString, kCFAllocatorDefault, 0)
        let product = productValue?.takeRetainedValue() as? String
        if let product, product.hasPrefix("iPhone") || product.hasPrefix("iPad") { return true }
    }
    return false
}

private struct Command: Decodable {
    let action: String
    let device: String?
    let generation: UInt32?
}

private func report(_ value: [String: Any]) {
    guard var data = try? JSONSerialization.data(withJSONObject: value) else { return }
    data.append(0x0A)
    FileHandle.standardError.write(data)
}

private final class VideoOutput: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    private let context = CIContext(options: [.cacheIntermediates: false])
    private let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
    private let generation: UInt32
    private var lastFrame = 0.0

    init(generation: UInt32) {
        self.generation = generation
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sample: CMSampleBuffer, from connection: AVCaptureConnection) {
        let now = ProcessInfo.processInfo.systemUptime
        guard now - lastFrame >= 1.0 / 27.0, let pixels = CMSampleBufferGetImageBuffer(sample) else { return }
        lastFrame = now
        let image = CIImage(cvPixelBuffer: pixels)
        let scale = min(1, 1200 / max(image.extent.width, image.extent.height))
        let preview = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        guard let jpeg = context.jpegRepresentation(of: preview, colorSpace: colorSpace) else { return }
        // A rotation can change the dimensions without starting a new capture session.
        var fields = [
            generation.bigEndian, UInt32(jpeg.count).bigEndian,
            UInt32(preview.extent.width.rounded(.up)).bigEndian,
            UInt32(preview.extent.height.rounded(.up)).bigEndian
        ]
        let header = fields.withUnsafeMutableBytes { Data($0) }
        FileHandle.standardOutput.write(header + jpeg)
    }
}

private final class Capture {
    private let frameQueue = DispatchQueue(label: "iphone-ipad-preview.frames")
    private lazy var discovery = AVCaptureDevice.DiscoverySession(
        deviceTypes: [.external], mediaType: .muxed, position: .unspecified
    )
    private var device: String?
    private var generation: UInt32 = 0
    private var session: AVCaptureSession?
    private var output: VideoOutput?
    private var authorizationRequested = false
    private var retryAfter = Date.distantPast
    private var state = "idle"

    func update(_ command: Command) {
        guard command.action == "select", let nextGeneration = command.generation else { return }
        stopSession()
        generation = nextGeneration
        device = command.device
        retryAfter = .distantPast
        tick()
    }

    func tick() {
        refreshSystemDevices()
        let devices = discovery.devices.filter(\.isConnected)
        updateSession(devices: devices)
        report([
            "devices": devices.map { ["id": $0.uniqueID, "name": $0.localizedName] },
            "state": state,
            "generation": generation
        ])
    }

    private func updateSession(devices: [AVCaptureDevice]) {
        guard let device else {
            if devices.isEmpty && hasWiredMobileDevice() {
                let permission = AVCaptureDevice.authorizationStatus(for: .video)
                state = permission == .denied || permission == .restricted ? "permission" : "waitingForSource"
            } else {
                state = "idle"
            }
            return
        }
        guard let source = devices.first(where: { $0.uniqueID == device }) else {
            stopSession()
            state = "usb"
            return
        }

        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .denied, .restricted:
            stopSession()
            state = "permission"
            return
        case .notDetermined:
            state = "authorizing"
            if !authorizationRequested {
                authorizationRequested = true
                AVCaptureDevice.requestAccess(for: .video) { _ in
                    DispatchQueue.main.async {
                        self.authorizationRequested = false
                        self.tick()
                    }
                }
            }
            return
        case .authorized:
            break
        @unknown default:
            state = "permission"
            return
        }

        if let session, session.isRunning { state = "capturing"; return }
        guard Date() >= retryAfter else { return }
        stopSession()
        do {
            try startSession(source)
            state = session?.isRunning == true ? "capturing" : "unavailable"
        } catch {
            state = "unavailable"
        }
        retryAfter = Date().addingTimeInterval(2)
    }

    private func startSession(_ device: AVCaptureDevice) throws {
        let session = AVCaptureSession()
        let input = try AVCaptureDeviceInput(device: device)
        let video = AVCaptureVideoDataOutput()
        let output = VideoOutput(generation: generation)
        video.alwaysDiscardsLateVideoFrames = true
        video.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
        video.setSampleBufferDelegate(output, queue: frameQueue)

        session.beginConfiguration()
        guard session.canAddInput(input) else { session.commitConfiguration(); return }
        session.addInput(input)
        guard session.canAddOutput(video) else { session.commitConfiguration(); return }
        session.addOutput(video)
        session.commitConfiguration()
        self.output = output
        self.session = session
        session.startRunning()
    }

    private func stopSession() {
        guard let session else { return }
        session.stopRunning()
        // Finish the old delegate's writes before starting a new generation.
        frameQueue.sync {}
        self.session = nil
        output = nil
    }
}

guard setCaptureProperty(kCMIOHardwarePropertyAllowScreenCaptureDevices, 1) == noErr,
      setCaptureProperty(kCMIOHardwarePropertyAllowWirelessScreenCaptureDevices, 0) == noErr else {
    report(["error": "captureUnavailable"])
    exit(1)
}

private let capture = Capture()
DispatchQueue.global(qos: .userInitiated).async {
    let decoder = JSONDecoder()
    while let line = readLine() {
        guard let command = try? decoder.decode(Command.self, from: Data(line.utf8)) else { continue }
        DispatchQueue.main.async { capture.update(command) }
    }
    exit(0)
}

Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { _ in capture.tick() }
capture.tick()
RunLoop.main.run()
