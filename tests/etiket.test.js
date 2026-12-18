import test from 'node:test';
import assert from 'node:assert/strict';
import { etiketBaglantisi, etiketOku } from '../docs/lib/etiket.js';
import qrcode from '../docs/lib/vendor/qrcode.mjs';

const base = 'https://oguzhankaygin.github.io/yurt-sorun-gunlugu/';
const label = { kategori: 'Çamaşırhane', yer: 'B & #2 = ğüşıöçİ', cihaz: 'Makine 3' };

test('Türkçe ve özel karakterler QR bağlantısında korunur', () => {
  const url = etiketBaglantisi(base, { ...label, cihaz: '  Mak\0ine\t 3 ', not: 'gizli' });
  assert.ok(url.startsWith(base + '#?kayit=1&kategori='));
  assert.ok(!url.includes('gizli'));
  assert.deepEqual(etiketOku(new URL(url).hash), label);
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  assert.ok(qr.getModuleCount() > 0);
});

test('boş alanlar atlanır, bilinmeyen kategori yalnızca okumada kabul edilir', () => {
  assert.equal(etiketBaglantisi(base, { kategori: 'Hijyen', yer: ' ' }), base + '#?kayit=1&kategori=Hijyen');
  assert.throws(() => etiketBaglantisi(base, { kategori: 'x' }), /kategori/);
  assert.deepEqual(etiketOku('#?kayit=1&kategori=x&foo=bar'), { kategori: null, yer: '', cihaz: '' });
  for (const hash of ['', '#kayit', '#?yer=A', '#?kayit=0', '#?kayit=1&' + 'a'.repeat(1991)]) {
    assert.equal(etiketOku(hash), null);
  }
});

test('uzun alanlar üretimde reddedilir, okumada kesilir', () => {
  for (const [key, limit] of [['yer', 80], ['cihaz', 60]]) {
    const value = 'ş'.repeat(limit + 1);
    assert.throws(() => etiketBaglantisi(base, { ...label, [key]: value }), /karakter/);
    assert.equal(etiketOku('#?kayit=1&' + key + '=' + value)[key], value.slice(1));
  }
});
