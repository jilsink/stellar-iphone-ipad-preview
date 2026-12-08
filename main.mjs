import { commands, panels, storage } from 'stellar/extension';
import { liveViewsPanel } from './panel.mjs';
import { createPreviewService } from './lib/preview.mjs';

let service;

export function activate(context) {
  service = createPreviewService({
    loadDevices: () => storage.get('usb-devices'),
    saveDevices: (devices) => storage.set('usb-devices', devices),
    onStorageError: (error) => context.log(`USB devices: ${error.message}`)
  });
  context.subscriptions.push(
    commands.register('iphone-ipad-preview.open', () => panels.open('preview', liveViewsPanel)),
    panels.handle('preview', {
      open: ({ preferences }) => service.open(preferences),
      configure: ({ token, preferences }) => service.configure(token, preferences),
      status: ({ token }) => service.status(token),
      select: ({ token, id }) => service.select(token, id),
      release: ({ token }) => service.release(token)
    })
  );
}

export function deactivate() {
  return service?.stop();
}
