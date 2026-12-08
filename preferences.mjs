export const frameRates = [15, 30, 60];
export const qualityPresets = {
  low: { longEdge: 720, jpegQuality: 0.6 },
  normal: { longEdge: 1200, jpegQuality: 0.75 },
  high: { longEdge: 1600, jpegQuality: 0.85 }
};
export const orientations = ['auto', 'portrait', 'landscape'];

export function viewPreferences(value) {
  return {
    fps: frameRates.includes(value?.fps) ? value.fps : 30,
    quality: Object.hasOwn(qualityPresets, value?.quality) ? value.quality : 'normal',
    orientation: orientations.includes(value?.orientation) ? value.orientation : 'auto',
    rotationButtons: value?.rotationButtons === true
  };
}

export function previewRotation(orientation, size, turns) {
  if (!size) return 0;
  if (orientation === 'auto') return turns;
  const landscape = size.width > size.height;
  return (orientation === 'landscape') === landscape ? 0 : 1;
}
