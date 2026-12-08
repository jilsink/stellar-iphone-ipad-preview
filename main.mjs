import { commands, panels } from 'stellar/extension';
import { liveViewsPanel } from './panel.mjs';
import { createPreviewService } from './lib/preview.mjs';

let service;

export function activate(context) {
  service = createPreviewService();
  context.subscriptions.push(
    commands.register('iphone-ipad-preview.open', () => panels.open('preview', liveViewsPanel)),
    panels.handle('preview', {
      open: () => service.open(),
      status: ({ token }) => service.status(token),
      select: ({ token, id }) => service.select(token, id),
      release: ({ token }) => service.release(token)
    })
  );
}

export function deactivate() {
  service?.stop();
}
