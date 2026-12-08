import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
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

test('opens a private stream, reconnects only to the same iPhone, and releases it', async (t) => {
  const temporary = await mkdtemp(join(tmpdir(), 'iphone-ipad-preview-test-'));
  const helper = join(temporary, 'capture');
  const mode = join(temporary, 'mode');
  const service = createPreviewService({ helper });
  t.after(async () => {
    service.stop();
    await rm(temporary, { recursive: true, force: true });
  });

  await writeFile(mode, 'empty');
  await writeFile(helper, `#!${process.execPath}
const fs = require('node:fs');
const { createInterface } = require('node:readline');
const phoneA = { id: 'phone-a', name: 'iPhone' };
const phoneB = { id: 'phone-b', name: 'iPhone' };
let selection = { device: null, generation: 0 };
createInterface({ input: process.stdin })
  .on('line', (line) => { selection = JSON.parse(line); })
  .on('close', () => process.exit(0));

setInterval(() => {
  const mode = fs.readFileSync(${JSON.stringify(mode)}, 'utf8');
  const devices = mode === 'empty' ? [] : mode === 'other' ? [phoneB] : [phoneA, phoneB];
  const present = devices.some((device) => device.id === selection.device);
  const state = selection.device ? (present ? 'capturing' : 'usb') : 'idle';
  console.error(JSON.stringify({ devices, state, generation: selection.generation }));
  if (!present) return;
  const jpeg = Buffer.from([255, 216, selection.device === phoneA.id ? 1 : 2, 255, 217]);
  const frame = Buffer.alloc(16 + jpeg.length);
  frame.writeUInt32BE(selection.generation, 0);
  frame.writeUInt32BE(jpeg.length, 4);
  frame.writeUInt32BE(mode === 'landscape' ? 1200 : 552, 8);
  frame.writeUInt32BE(mode === 'landscape' ? 552 : 1200, 12);
  jpeg.copy(frame, 16);
  process.stdout.write(frame);
}, 30);
`, { mode: 0o755 });

  const { token, stream } = await service.open();
  const empty = await waitFor(service, token, (data) => data.state === 'idle');
  assert.deepEqual(empty.devices, []);
  await writeFile(mode, 'both');
  const idle = await waitFor(service, token, (data) => data.devices.length === 2);
  assert.equal(idle.state, 'idle');
  assert.equal(idle.selected, null);
  assert.equal(service.select(token, 'wrong-device').selected, null);
  service.select(token, 'phone-a');
  const first = await waitFor(service, token, (data) => data.state === 'live');
  assert.deepEqual(first.frameSize, { width: 552, height: 1200 });
  const response = await fetch(`${stream}/${first.generation}?attempt=0`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /multipart\/x-mixed-replace/);
  const reader = response.body.getReader();
  const firstFrame = Buffer.from((await reader.read()).value);
  assert.ok(firstFrame.includes(Buffer.from([255, 216, 1, 255, 217])));
  await reader.cancel();

  await writeFile(mode, 'landscape');
  const landscape = await waitFor(service, token, (data) => data.state === 'live' && data.generation !== first.generation);
  assert.equal(landscape.selected.id, 'phone-a');
  assert.deepEqual(landscape.frameSize, { width: 1200, height: 552 });
  assert.equal((await fetch(`${stream}/${first.generation}`)).status, 404);
  const landscapeResponse = await fetch(`${stream}/${landscape.generation}`);
  assert.equal(landscapeResponse.status, 200);
  await landscapeResponse.body.cancel();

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
});

test('reports an unavailable native helper without crashing the extension', async (t) => {
  const service = createPreviewService({ helper: '/nonexistent/iphone-ipad-preview-helper' });
  t.after(() => service.stop());
  const { token } = await service.open();
  const status = await waitFor(service, token, (data) => data.state === 'helperUnavailable');
  assert.deepEqual(status.devices, []);
});
