import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { previewRotation, viewPreferences } from '../preferences.mjs';
import { createPreviewService } from '../lib/preview.mjs';

async function waitFor(service, token, match) {
  const deadline = Date.now() + 5000;
  let latest;
  do {
    latest = service.status(token);
    if (match(latest)) return latest;
    await sleep(20);
  } while (Date.now() < deadline);
  assert.fail(`Unexpected preview state: ${JSON.stringify(latest)}`);
}

test('streams privately and remembers devices for selection and reconnection after restart', async (t) => {
  const temporary = await mkdtemp(join(tmpdir(), 'iphone-ipad-preview-test-'));
  const helper = join(temporary, 'capture');
  const mode = join(temporary, 'mode');
  let saved = [];
  const options = {
    helper,
    loadDevices: async () => saved,
    saveDevices: async (devices) => { saved = devices; }
  };
  let service = createPreviewService(options);
  t.after(async () => {
    await service.stop();
    await rm(temporary, { recursive: true, force: true });
  });

  await writeFile(mode, 'empty');
  await writeFile(helper, `#!${process.execPath}
const fs = require('node:fs');
const { createInterface } = require('node:readline');
const phoneA = { id: 'phone-a', name: 'iPhone' };
const phoneB = { id: 'phone-b', name: 'iPhone' };
let selection = { device: null, generation: 0 };
let settings;
createInterface({ input: process.stdin })
  .on('line', (line) => {
    const command = JSON.parse(line);
    if (command.action === 'select') selection = command;
    if (command.action === 'configure') settings = command.settings;
  })
  .on('close', () => process.exit(0));

setInterval(() => {
  const mode = fs.readFileSync(${JSON.stringify(mode)}, 'utf8');
  const devices = mode === 'empty' ? [] : mode === 'other' ? [phoneB] : [phoneA, phoneB];
  const present = devices.some((device) => device.id === selection.device);
  const state = selection.device ? (present ? 'capturing' : 'usb') : 'idle';
  console.error(JSON.stringify({ devices, state, generation: selection.generation }));
  if (!present || !settings) return;
  const jpeg = Buffer.from([255, 216, selection.device === phoneA.id ? 1 : 2, settings.fps, Math.round(settings.jpegQuality * 100), 255, 217]);
  const frame = Buffer.alloc(16 + jpeg.length);
  frame.writeUInt32BE(selection.generation, 0);
  frame.writeUInt32BE(jpeg.length, 4);
  const short = Math.round(settings.longEdge * 0.46);
  frame.writeUInt32BE(mode === 'landscape' ? settings.longEdge : short, 8);
  frame.writeUInt32BE(mode === 'landscape' ? short : settings.longEdge, 12);
  jpeg.copy(frame, 16);
  process.stdout.write(frame);
}, 30);
`, { mode: 0o755 });

  const { token, stream } = await service.open();
  const empty = await waitFor(service, token, (data) => data.state === 'idle');
  assert.deepEqual(empty.devices, []);
  assert.deepEqual(empty.remembered, []);
  await writeFile(mode, 'both');
  const idle = await waitFor(service, token, (data) => data.devices.length === 2);
  assert.equal(idle.state, 'idle');
  assert.equal(idle.selected, null);
  assert.deepEqual(idle.remembered.map(({ id }) => id), ['phone-a', 'phone-b']);
  assert.equal(service.select(token, 'wrong-device').selected, null);
  service.select(token, 'phone-a');
  const first = await waitFor(service, token, (data) => data.state === 'live');
  assert.deepEqual(first.frameSize, { width: 552, height: 1200 });
  const response = await fetch(`${stream}/${first.generation}?attempt=0`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /multipart\/x-mixed-replace/);
  const reader = response.body.getReader();
  const firstFrame = Buffer.from((await reader.read()).value);
  assert.ok(firstFrame.includes(Buffer.from([255, 216, 1, 30, 75, 255, 217])));
  await reader.cancel();

  await writeFile(mode, 'landscape');
  const landscape = await waitFor(service, token, (data) => data.state === 'live' && data.generation !== first.generation);
  assert.equal(landscape.selected.id, 'phone-a');
  assert.deepEqual(landscape.frameSize, { width: 1200, height: 552 });
  assert.equal((await fetch(`${stream}/${first.generation}`)).status, 404);
  const landscapeResponse = await fetch(`${stream}/${landscape.generation}`);
  assert.equal(landscapeResponse.status, 200);
  await landscapeResponse.body.cancel();

  service.configure(token, { fps: 15, quality: 'low' });
  const reduced = await waitFor(service, token, (data) => data.state === 'live' && data.frameSize.width === 720);
  const reducedResponse = await fetch(`${stream}/${reduced.generation}`);
  const reducedReader = reducedResponse.body.getReader();
  const reducedFrame = Buffer.from((await reducedReader.read()).value);
  assert.ok(reducedFrame.includes(Buffer.from([255, 216, 1, 15, 60, 255, 217])));
  await reducedReader.cancel();

  await writeFile(mode, 'other');
  const disconnected = await waitFor(service, token, (data) => data.state === 'usb');
  assert.equal(disconnected.selected.id, 'phone-a');
  assert.deepEqual(disconnected.devices.map((device) => device.id), ['phone-b']);
  assert.equal((await fetch(`${stream}/${first.generation}`)).status, 404);

  await writeFile(mode, 'both');
  const reconnected = await waitFor(service, token, (data) => data.state === 'live');
  assert.equal(reconnected.selected.id, 'phone-a');
  assert.notEqual(reconnected.generation, first.generation);

  service.select(token, null);
  const stopped = await waitFor(service, token, (data) => data.state === 'idle');
  assert.equal(stopped.selected, null);
  assert.equal((await fetch(`${stream}/${reconnected.generation}`)).status, 404);
  service.release(token);
  assert.equal(service.status(token), null);

  await service.stop();
  await writeFile(mode, 'empty');
  service = createPreviewService(options);
  const reopened = await service.open();
  const afterRestart = await waitFor(service, reopened.token, (data) => data.state === 'idle');
  assert.deepEqual(afterRestart.devices, []);
  assert.deepEqual(afterRestart.remembered.map(({ id }) => id), ['phone-a', 'phone-b']);
  assert.equal(afterRestart.selected, null);
  const waiting = service.select(reopened.token, 'phone-a');
  assert.equal(waiting.selected.id, 'phone-a');
  assert.equal(waiting.state, 'usb');

  await writeFile(mode, 'other');
  const unrelated = await waitFor(service, reopened.token, (data) => data.devices.length === 1);
  assert.equal(unrelated.devices[0].id, 'phone-b');
  assert.equal(unrelated.selected.id, 'phone-a');
  assert.equal(unrelated.state, 'usb');

  await writeFile(mode, 'both');
  const resumed = await waitFor(service, reopened.token, (data) => data.state === 'live');
  assert.equal(resumed.selected.id, 'phone-a');
});

test('reports an unavailable native helper without crashing the extension', async (t) => {
  const service = createPreviewService({ helper: '/nonexistent/iphone-ipad-preview-helper' });
  t.after(() => service.stop());
  const { token } = await service.open();
  const status = await waitFor(service, token, (data) => data.state === 'helperUnavailable');
  assert.deepEqual(status.devices, []);
});


test('rotation controls are opt-in and fixed orientations match the requested layout', () => {
  assert.deepEqual(viewPreferences(), { fps: 30, quality: 'normal', orientation: 'auto', rotationButtons: false });
  assert.equal(viewPreferences({ rotationButtons: true }).rotationButtons, true);
  assert.deepEqual(viewPreferences({ fps: 100, quality: '__proto__', orientation: 'other' }), viewPreferences());
  const portrait = { width: 900, height: 1200 };
  const landscape = { width: 1200, height: 900 };
  assert.equal(previewRotation('auto', portrait, 3), 3);
  assert.equal(previewRotation('portrait', landscape, 0), 1);
  assert.equal(previewRotation('landscape', landscape, 0), 0);
  assert.equal(previewRotation('landscape', portrait, 0), 1);
});
