import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const docs = new URL('../docs/', import.meta.url);
const read = file => readFileSync(new URL(file, docs), 'utf8');
const worker = read('sw.js');
const list = worker.match(/const siteFiles = \[([\s\S]+?)\];/)[1].match(/'[^']+'/g).map(value => value.slice(1, -1));
const pngs = ['ikon-192.png', 'ikon-512.png'];

test('service worker listesi tüm yerel çalışma dosyalarını ve manifest ikonlarını kapsar', () => {
  for (const file of ['./lib/etiket.js', './lib/label-svg.js', './lib/vendor/qrcode.mjs', './lib/vendor/LICENSE-qrcode.txt']) assert.ok(list.includes(file));
  for (const file of list) {
    const path = new URL(file, docs);
    if (pngs.includes(file.slice(2)) && !existsSync(path)) continue;
    assert.ok(file === './' ? statSync(path).isDirectory() : statSync(path).isFile());
  }
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const { src } of manifest.icons) assert.ok(list.includes(src));
  for (const reference of read('index.html').matchAll(/(?:src|href)="(\.\/[^"]+)"/g)) {
    assert.ok(list.includes(reference[1]), reference[1]);
  }
  assert.ok(existsSync(new URL('.nojekyll', docs)));
  assert.ok(manifest.short_name.length <= 15);
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
});

test('worker PNG dosyaları yokken kurulur ve aynı köken GET için ağ/önbellek sırasını kullanır', async () => {
  const events = {};
  const calls = [];
  let offline = false;
  const response = { ok: true, status: 200, clone: () => 'cloned' };
  const origin = 'https://example.test';
  runInNewContext(worker, {
    self: {
      addEventListener: (type, handler) => { events[type] = handler; },
      location: { origin }, skipWaiting() {}, clients: { claim() {} },
    },
    caches: {
      open: async () => ({
        addAll: async files => calls.push(...files),
        put: async (request, value) => calls.push([request.url, value]),
        match: async (request, { ignoreSearch }) => ignoreSearch ? request.url.split('?')[0] : null,
      }),
      keys: async () => ['yurt-sorun-gunlugu-v1', 'yurt-sorun-gunlugu-v2', 'yurt-sorun-gunlugu-v3', 'başka'],
      delete: async name => calls.push(name),
    },
    fetch: async request => {
      if (typeof request === 'string') return { ok: false, status: 404 };
      if (offline) throw new Error('offline');
      return response;
    },
    URL, Response,
  });
  for (const event of ['install', 'activate']) {
    let pending;
    events[event]({ waitUntil: work => { pending = work; } });
    await pending;
  }
  assert.deepEqual(calls.splice(0), [...list.filter(file => !pngs.includes(file.slice(2))), 'yurt-sorun-gunlugu-v1', 'yurt-sorun-gunlugu-v2']);
  const request = { url: origin + '/app.js?q=1', method: 'GET' };
  const fetchEvent = req => {
    let pending;
    events.fetch({ request: req, respondWith: work => { pending = work; } });
    return pending;
  };
  assert.equal(await fetchEvent(request), response);
  assert.equal(calls[0][0], request.url);
  offline = true;
  assert.equal(await fetchEvent(request), origin + '/app.js');
  assert.equal(fetchEvent({ ...request, method: 'POST' }), undefined);
  assert.equal(fetchEvent({ ...request, url: 'https://other.test/app.js' }), undefined);
});
