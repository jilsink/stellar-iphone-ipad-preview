import { DeviceScreen } from 'stellar/ui';

export function DeviceFrame({ name, size, turns, src, alt, onError }) {
  const ratio = size.width / size.height;
  const tablet = /ipad/i.test(name) || (!/iphone/i.test(name) && Math.max(ratio, 1 / ratio) < 1.6);
  // Use a stable size in points so changing JPEG quality only changes the stream resolution.
  const shortSide = tablet ? 768 : 402;
  const scale = shortSide / Math.min(size.width, size.height);
  const screen = { width: size.width * scale, height: size.height * scale };

  return (
    <DeviceScreen
      className="h-full"
      device={tablet ? 'tablet' : 'iphone'}
      screen={screen}
      rotation={turns * 90}
      src={src}
      alt={alt}
      onError={onError}
    />
  );
}
