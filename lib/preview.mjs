import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { qualityPresets, viewPreferences } from '../preferences.mjs';

const HOST = '127.0.0.1';
const HELPER = fileURLToPath(new URL('../bin/iphone-ipad-capture', import.meta.url));
const PANEL_TIMEOUT = 30_000;
const HELPER_TIMEOUT = 15_000;
const FRAME_TIMEOUT = 5_000;
const STARTUP_TIMEOUT = 10_000;
const FRAME_HEADER_SIZE = 16;
const MAX_FRAME_SIZE = 4 * 1024 * 1024;
const BOUNDARY = 'iphone-ipad-preview';
const EMPTY = Buffer.alloc(0);

function writeFrame(res, jpeg) {
  // A slow webview gets the next fresh frame when it catches up.
  if (res.destroyed || res.writableNeedDrain) return;
  const header = Buffer.from(`--${BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg.length}\r\n\r\n`);
  res.write(Buffer.concat([header, jpeg, Buffer.from('\r\n')]));
}

class PreviewSession {
  constructor(helper, remembered, remember, preferences) {
    this.helper = helper;
    this.remembered = remembered;
    this.remember = remember;
    this.preferences = viewPreferences(preferences);
    this.viewers = new Set();
    this.devices = [];
    this.selected = null;
    this.generation = 0;
    this.streamVersion = 0;
    this.state = 'loading';
    this.touched = Date.now();
    this.heartbeat = 0;
    this.selectedAt = 0;
    this.lastFrameAt = 0;
    this.latestFrame = null;
    this.frameSize = null;
    this.captureFailed = false;
    this.closed = false;
    this.start();
  }

  start() {
    this.heartbeat = Date.now();
    const child = spawn(this.helper, { stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child;
    let buffer = EMPTY;
    child.stdin.on('error', () => {});
    child.stdout.on('data', (chunk) => {
      if (this.child !== child) return;
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= FRAME_HEADER_SIZE) {
        const generation = buffer.readUInt32BE(0);
        const length = buffer.readUInt32BE(4);
        const width = buffer.readUInt32BE(8);
        const height = buffer.readUInt32BE(12);
        if (!length || length > MAX_FRAME_SIZE || !width || !height) {
          this.stopHelper();
          return;
        }
        const end = FRAME_HEADER_SIZE + length;
        if (buffer.length < end) break;
        if (this.selected && generation === this.generation && ['starting', 'capturing'].includes(this.state)) {
          if (this.frameSize && (this.frameSize.width !== width || this.frameSize.height !== height)) {
            this.clearFrames();
          }
          this.frameSize ??= { width, height };
          this.latestFrame = buffer.subarray(FRAME_HEADER_SIZE, end);
          this.lastFrameAt = Date.now();
          this.captureFailed = false;
          for (const viewer of this.viewers) writeFrame(viewer, this.latestFrame);
        }
        buffer = buffer.subarray(end);
      }
    });
    const reports = createInterface({ input: child.stderr });
    reports.on('line', (line) => {
      if (this.child !== child) return;
      let report;
      try { report = JSON.parse(line); } catch { return; }
      if (!Array.isArray(report?.devices)) return;
      this.heartbeat = Date.now();
      this.devices = report.devices;
      this.remember(this.devices);
      if (this.selected) this.selected = this.remembered.get(this.selected.id) ?? this.selected;
      if (report.generation !== this.generation) return;
      if (report.state !== 'capturing') this.clearFrames();
      this.state = report.state;
    });
    child.on('error', () => this.helperEnded(child));
    child.on('close', () => this.helperEnded(child));
    this.sendConfiguration();
    if (this.selected || this.generation) this.sendSelection();
  }

  helperEnded(child) {
    if (this.child !== child) return;
    this.child = null;
    this.devices = [];
    this.state = 'helperUnavailable';
    this.clearFrames();
  }

  stopHelper() {
    const child = this.child;
    if (!child) return;
    this.helperEnded(child);
    child.stdin.end();
    const force = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }, 1000);
    force.unref();
    child.once('close', () => clearTimeout(force));
  }

  clearFrames() {
    if (this.latestFrame || this.viewers.size) this.streamVersion += 1;
    this.latestFrame = null;
    this.frameSize = null;
    this.lastFrameAt = 0;
    for (const viewer of this.viewers) viewer.end();
    this.viewers.clear();
  }

  configure(preferences) {
    const next = viewPreferences(preferences);
    const changed = next.fps !== this.preferences.fps || next.quality !== this.preferences.quality;
    this.preferences = next;
    if (changed) this.sendConfiguration();
  }

  sendConfiguration() {
    const { fps, quality } = this.preferences;
    this.child?.stdin.write(JSON.stringify({
      action: 'configure', settings: { fps, ...qualityPresets[quality] }
    }) + '\n');
  }

  sendSelection() {
    this.generation = (this.generation + 1) >>> 0;
    this.clearFrames();
    this.selectedAt = Date.now();
    this.state = !this.selected ? 'idle'
      : this.devices.some(({ id }) => id === this.selected.id) ? 'starting' : 'usb';
    this.child?.stdin.write(JSON.stringify({
      action: 'select', device: this.selected?.id ?? null, generation: this.generation
    }) + '\n');
  }

  select(id) {
    if (id === null) this.selected = null;
    else if (this.selected?.id !== id) {
      const device = this.remembered.get(id);
      if (!device) return this.snapshot();
      this.selected = device;
    }
    this.captureFailed = false;
    if (!this.child) this.start();
    else this.sendSelection();
    return this.snapshot();
  }

  maintain(now) {
    if (!this.child) {
      if (this.selected && now - this.heartbeat > 5000) this.start();
      return;
    }
    if (now - this.heartbeat > HELPER_TIMEOUT) {
      this.stopHelper();
      return;
    }
    if (this.state !== 'capturing') {
      // Give a newly reconnected phone a full startup interval.
      if (this.state === 'usb') this.selectedAt = now;
      return;
    }
    const age = now - (this.lastFrameAt || this.selectedAt);
    const timeout = this.lastFrameAt ? FRAME_TIMEOUT : STARTUP_TIMEOUT;
    if (age <= timeout) return;
    this.captureFailed = true;
    this.sendSelection();
  }

  snapshot() {
    this.touched = Date.now();
    let state = this.state;
    if (state === 'capturing') state = this.lastFrameAt ? 'live' : 'starting';
    if (this.captureFailed && state === 'starting') state = 'interrupted';
    return {
      devices: this.devices,
      remembered: [...this.remembered.values()],
      selected: this.selected,
      state,
      generation: this.streamVersion,
      frameSize: this.frameSize
    };
  }

  subscribe(res, generation) {
    if (generation !== this.streamVersion || !this.latestFrame || this.closed) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': `multipart/x-mixed-replace; boundary=${BOUNDARY}`,
      'Cache-Control': 'no-store',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'X-Content-Type-Options': 'nosniff'
    });
    this.viewers.add(res);
    res.on('close', () => this.viewers.delete(res));
    writeFrame(res, this.latestFrame);
  }

  close() {
    this.closed = true;
    this.stopHelper();
  }
}

export function createPreviewService({
  helper = HELPER,
  loadDevices = async () => [],
  saveDevices = async () => {},
  onStorageError = () => {}
} = {}) {
  const sessions = new Map();
  const remembered = new Map();
  let ready;
  let writes = Promise.resolve();
  let needsSave = false;

  function addDevices(devices) {
    let changed = false;
    for (const device of devices) {
      const { id, name } = device ?? {};
      if (typeof id !== 'string' || !id || typeof name !== 'string' || !name) continue;
      if (remembered.get(id)?.name === name) continue;
      remembered.set(id, { id, name });
      changed = true;
    }
    return changed;
  }

  function remember(devices) {
    if (!addDevices(devices) && !needsSave) return;
    needsSave = false;
    const updated = [...remembered.values()];
    writes = writes.then(() => saveDevices(updated)).catch((error) => {
      needsSave = true;
      onStorageError(error);
    });
  }
  let listening;
  let closed = false;
  const server = createServer((req, res) => {
    const match = /^\/stream\/([\da-f]{48})\/(\d{1,10})(?:\?attempt=\d+)?$/.exec(req.url ?? '');
    const session = match && sessions.get(match[1]);
    if (req.method !== 'GET' || !session) { res.writeHead(404).end(); return; }
    session.subscribe(res, Number(match[2]));
  });
  const remove = (token, session) => {
    session.close();
    sessions.delete(token);
  };
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [token, session] of sessions) {
      if (now - session.touched > PANEL_TIMEOUT) remove(token, session);
      else session.maintain(now);
    }
  }, 1000);
  timer.unref();

  return {
    async open(preferences) {
      if (closed) throw new Error('Preview service closed');
      ready ??= Promise.resolve().then(loadDevices)
        .then((devices) => { if (Array.isArray(devices)) addDevices(devices); })
        .catch(onStorageError);
      await ready;
      if (closed) throw new Error('Preview service closed');
      listening ??= new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, HOST, () => {
          server.off('error', reject);
          resolve(`http://${HOST}:${server.address().port}`);
        });
      }).catch((error) => { listening = null; throw error; });
      const base = await listening;
      if (closed) throw new Error('Preview service closed');
      const token = randomBytes(24).toString('hex');
      sessions.set(token, new PreviewSession(helper, remembered, remember, preferences));
      return { token, stream: `${base}/stream/${token}` };
    },
    status(token) { return sessions.get(token)?.snapshot() ?? null; },
    configure(token, preferences) { sessions.get(token)?.configure(preferences); },
    select(token, id) { return sessions.get(token)?.select(id) ?? null; },
    release(token) {
      const session = sessions.get(token);
      if (session) remove(token, session);
    },
    stop() {
      closed = true;
      clearInterval(timer);
      for (const [token, session] of sessions) remove(token, session);
      if (server.listening) server.close();
      else if (listening) listening.then(() => server.close(), () => {});
      return writes;
    }
  };
}
