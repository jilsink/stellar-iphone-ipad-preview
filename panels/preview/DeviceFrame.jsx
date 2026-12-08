export function DeviceFrame({ name, size, turns, src, alt, onError }) {
  const ratio = size.width / size.height;
  const tablet = /ipad/i.test(name) || (!/iphone/i.test(name) && Math.max(ratio, 1 / ratio) < 1.6);
  const bezel = tablet ? 10 : 6;
  const radius = tablet ? 'clamp(13px, 2.8cqmin, 24px)' : 'clamp(17px, 4cqmin, 36px)';
  const innerRadius = `calc(${radius} - ${bezel}px)`;
  const availableWidth = turns % 2 ? '100cqh' : '100cqw';
  const availableHeight = turns % 2 ? '100cqw' : '100cqh';
  const inset = 2 * bezel + 2;
  const width = `max(0px, min(calc(${availableWidth} - ${inset}px), calc((${availableHeight} - ${inset}px) * ${ratio})))`;

  return (
    <div className="relative h-full w-full" style={{ containerType: 'size' }}>
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          width,
          aspectRatio: ratio,
          boxSizing: 'content-box',
          padding: bezel,
          border: '1px solid #6c7077',
          borderRadius: radius,
          background: 'linear-gradient(145deg, #30333a 0%, #17191e 45%, #22252b 100%)',
          boxShadow: 'inset 0 0 0 1px #141519, 0 3px 12px #0005',
          transform: `translate(-50%, -50%) rotate(${turns * 90}deg)`
        }}
      >
        <img
          className="block h-full w-full object-contain"
          style={{ borderRadius: innerRadius, background: '#09090a' }}
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={onError}
        />
      </div>
    </div>
  );
}
