import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPetition, buildCalendar, disclaimer, foldCalendarLine, missingIdentity } from '../docs/lib/petition.js';
import { record } from './fixtures.js';

test('KYK dilekçesi kronolojik, kullanıcının metni birebir, Türkçe tarihli ve kanun atıflı', () => {
  const records = [
    record({ id: 'later', date: '2026-01-02', description: '  Sonraki olay\nİkinci satır.  ' }),
    record({ time: '13:00', description: 'İlk olay.' }),
  ];
  const { text, warning, notes } = buildPetition(records, { dorm: 'Örnek KYK Yurdu', date: '2026-01-03', request: 'Onarım istiyorum.' });
  assert.match(text, /^ÖRNEK KYK YURT MÜDÜRLÜĞÜNE/);
  assert.match(text, /1\. 01\.01\.2026 13:00, A Blok:\nİlk olay\./);
  assert.match(text, /2\. 02\.01\.2026, A Blok:\n  Sonraki olay\nİkinci satır\.  /);
  assert.match(text, /Onarım istiyorum\./);
  assert.match(text, /3071.*7\. maddesi.*otuz gün içinde gerekçeli cevap/);
  assert.match(text, /Gereğini bilgilerinize arz ederim\.\n\nTarih: 03\.01\.2026/);
  assert.equal(warning, missingIdentity);
  assert.ok(notes.includes(missingIdentity) && notes.includes(disclaimer));
});
test('teslim edilecek metin uyarı, başlık ve sorumluluk notu içermez', () => {
  const { text } = buildPetition([record()], { dorm: 'Örnek KYK Yurdu' });
  assert.doesNotMatch(text, /taslağı|Hukuki danışmanlık|incelenmeyebilir|unutma/);
});
test('özel yurt yazısında yasal atıf yok, toplu imza tablosu N satır ve çoğul dil', () => {
  const { text, warning, notes } = buildPetition([record()], { type: 'Özel', dorm: 'Örnek', signatures: 4 });
  assert.match(text, /^ÖRNEK YURT YÖNETİMİNE/);
  assert.match(text, /Ad soyad \| Oda \| İmza/);
  assert.match(text, /Adres \(ikametgâh\)/);
  assert.match(text, /arz ederiz\./);
  assert.equal(text.match(/^________________ \| ________ \| ________________$/gm).length, 4);
  assert.doesNotMatch(text, /3071|m\.4|otuz gün/);
  assert.equal(warning, '');
  assert.ok(notes.some(note => /kamu kurumuna/.test(note)));
  assert.match(buildPetition([record()], { name: 'Öğrenci', address: '' }).warning, /m\.4/);
  assert.equal(buildPetition([record()], { name: 'Öğrenci', address: 'Adres' }).warning, '');
});
test('takvim yıl geçişinde 30. gün, tüm gün, alarm ve kararlı UID üretir', () => {
  const result = buildCalendar('2025-12-20', ['a', 'b'], new Date('2026-01-01T00:00:00.000Z'));
  assert.match(result, /DTSTART;VALUE=DATE:20260119\r\nDTEND;VALUE=DATE:20260120/);
  assert.match(result, /DTSTAMP:20260101T000000Z/);
  assert.match(result, /TRIGGER:-P1D/);
  const uid = text => text.match(/^UID:.*$/m)[0];
  assert.equal(uid(result), uid(buildCalendar('2025-12-20', ['b', 'a'])));
  assert.notEqual(uid(result), uid(buildCalendar('2025-12-20', ['a'])));
  assert.throws(() => buildCalendar('2025-02-29', ['a']), /Geçerli/);
  const long = 'SUMMARY:' + 'İş😊'.repeat(50);
  const folded = foldCalendarLine(long);
  assert.ok(folded.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  assert.equal(folded.replaceAll('\r\n ', ''), long);
});
