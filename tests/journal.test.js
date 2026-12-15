import test from 'node:test';
import assert from 'node:assert/strict';
import {
  suggestCategory, nameWarning, validDate, categoryCounts, filterRecords, weeklyCounts, recurringIssues,
  maxFileSize, maxRecords, storageData, mergeJournal, exportBatches, sampleRecords,
} from '../docs/lib/journal.js';
import { file, record } from './fixtures.js';

test('kategori önerisi Türkçe İ/ı ve kelime sınırlarını kullanır', () => {
  for (const [input, expected] of [
    ['SOĞUK SU AKTI', 'Isınma/sıcak su'], ['ISINMA YETERSİZ', 'Isınma/sıcak su'],
    ['İNTERNET çekmiyor', 'İnternet'], ['KIRIK musluk', 'Bakım-onarım'],
    ['WİFİ bağlanmıyor', 'İnternet'], ['WIFI yok', 'İnternet'], ['KALORİFER çalışmadı', 'Isınma/sıcak su'],
    ['çiğ tavuk', 'Yemek'], ['bayattı', 'Yemek'], ['küf ve böcek', 'Hijyen'],
    ['elektrik kesildi', 'Elektrik/su kesintisi'], ['gürültü', 'Gürültü'],
    ['görevli', 'Personel/iletişim'], ['çamaşırhane', 'Çamaşırhane'], ['güvenlik', 'Güvenlik'],
    ['çiğdem', undefined], ['sabah internetçi geldi', undefined], ['yeni internetvari sistem', undefined],
    ['çıkış zili', undefined], ['bugün hiç sorun yaşanmadı', undefined],
  ]) assert.equal(suggestCategory(input), expected, input);
});
test('ad uyarısı tek ve çift adlarla çalışır, unvan eklerini ayırır', () => {
  for (const input of ['İpek Hanım geldi', 'Ali Bey geldi', 'Ömer Hoca', 'Ali Demir Müdür geldi', 'ALİ DEMİR Müdür geldi']) assert.ok(nameWarning(input), input);
  for (const input of ['gece görevlisi geldi', 'Ali Beylikte kaldı', 'A Blok', 'ali bey']) assert.ok(!nameWarning(input), input);
});
test('yerel takvim gerçek tarihleri kabul eder', () => {
  assert.ok(validDate('2024-02-29'));
  for (const value of ['2025-02-29', '2026-01-32', '2026-00-01', '0000-01-01', {}]) assert.ok(!validDate(value));
});
test('bugün dahil 14 gün, kategori ve normalleştirilmiş yer eşiği', () => {
  const inside = [
    record({ date: '2026-01-01' }),
    record({ id: 'r2', date: '2026-01-02', place: ' a  blok ' }),
    record({ id: 'r3', date: '2026-01-14' }),
  ];
  const outside = [
    record({ id: 'old', date: '2025-12-31' }),
    record({ id: 'future', date: '2026-01-15' }),
    record({ id: 'other', place: 'B Blok' }),
    record({ id: 'meal', category: 'Yemek' }),
  ];
  const [group] = recurringIssues([...outside, ...inside], '2026-01-14');
  assert.deepEqual(group.records.map(entry => entry.id), ['r1', 'r2', 'r3']);
  assert.equal(group.first, '2026-01-01');
  assert.equal(group.last, '2026-01-14');
  assert.deepEqual(recurringIssues([...outside, ...inside.slice(0, 2)], '2026-01-14'), []);
  assert.deepEqual(filterRecords([...inside, ...outside], { place: 'A BLOK', category: inside[0].category, from: inside[0].date, to: inside[2].date }), inside);
  assert.equal(categoryCounts([...inside, ...outside]).Yemek, 1);
});
test('hafta pazartesi başlar ve yeni yıla taşar', () => {
  assert.deepEqual(weeklyCounts(['2025-12-28', '2025-12-29', '2026-01-01', '2026-01-04', '2026-01-05'].map(date => record({ date }))), [
    { start: '2026-01-05', end: '2026-01-11', count: 1 },
    { start: '2025-12-29', end: '2026-01-04', count: 3 },
    { start: '2025-12-22', end: '2025-12-28', count: 1 },
  ]);
});
test('örnek sekiz kayıt ve üç sıcak su olayı içerir', () => {
  let id = 0;
  const records = sampleRecords('2026-01-14', () => String(++id));
  assert.equal(records.length, 8);
  const [group, ...others] = recurringIssues(records, '2026-01-14');
  assert.equal(group.records.length, 3);
  assert.equal(others.length, 0);
});
test('içe aktarımda şema, alan, dosya boyutu ve kayıt sınırları', async () => {
  await assert.rejects(mergeJournal([], file('{"version":2,"records":[]}'), 'Dosya 1'), /şeması/);
  await assert.rejects(mergeJournal([], file('{"version":1}'), 'Dosya 1'), /şeması/);
  await assert.rejects(mergeJournal([], file('x'), 'Dosya 1'), SyntaxError);
  await assert.rejects(mergeJournal([], file('x', maxFileSize + 1), 'Dosya 1'), /2 MB/);
  for (const invalid of [
    { description: 'a'.repeat(1001) }, { place: '  ' }, { date: '2026-04-31' },
    { type: 'Kamu' }, { time: '24:00' }, { impact: 'Belirsiz' }, { id: 'x y' },
  ]) await assert.rejects(mergeJournal([], file(JSON.stringify({ version: 1, records: [record(invalid)] })), 'Dosya 1'), /geçersiz kayıt/);
  await assert.rejects(mergeJournal([], file(JSON.stringify({ version: 1, records: Array(maxRecords + 1).fill(null) })), 'Dosya 1'), /5.000/);
  const existing = Array.from({ length: maxRecords }, (_, index) => record({ id: String(index) }));
  await assert.rejects(mergeJournal(existing, file(exportBatches([record()])[0]), 'Dosya 1'), /Birleştirme/);
});
test('yinelenen kimlikleri atlar, kaynak etiketi ekler', async () => {
  const fresh = record({ id: 'new' });
  const result = await mergeJournal([record()], file(exportBatches([record(), fresh, fresh])[0], maxFileSize), 'Dosya 2');
  assert.deepEqual(result, { added: [{ ...fresh, source: 'Dosya 2' }], duplicates: 2 });
});
test('dışa aktarım ve saklama izinli alanları kullanır, büyük çıktı geri alınabilir', async () => {
  const privateRecord = record({ name: 'gizliAd', address: 'gizliAdres', source: 'Dosya 2' });
  const [exported] = exportBatches([privateRecord]);
  assert.deepEqual(JSON.parse(exported), { version: 1, records: [record()] });
  const stored = storageData([privateRecord], { dorm: 'Örnek', type: 'KYK', name: 'gizliAd', address: 'gizliAdres' });
  assert.deepEqual(stored, { records: [{ ...record(), source: 'Dosya 2' }], settings: { dorm: 'Örnek', type: 'KYK' } });
  const records = Array.from({ length: 1100 }, (_, index) => record({ id: String(index), description: 'İ'.repeat(1000) }));
  const batches = exportBatches(records);
  assert.equal(batches.length, 2);
  let merged = [];
  for (const batch of batches) {
    assert.ok(Buffer.byteLength(batch) <= maxFileSize);
    merged = [...merged, ...(await mergeJournal(merged, file(batch), 'Dosya 1')).added];
  }
  assert.equal(merged.length, records.length);
});

test('kategori önerisi yaygın yurt sorunlarını doğru sınıflar', async () => {
  const { suggestCategory } = await import('../docs/lib/journal.js');
  for (const [text, category] of [
    ['Duşlarda sıcak su yok', 'Isınma/sıcak su'], ['Elektrikler kesildi', 'Elektrik/su kesintisi'],
    ['Sular gitti', 'Elektrik/su kesintisi'], ['Isıtıcı çalışmıyor', 'Isınma/sıcak su'],
    ['Çamaşır makinesi bozuk', 'Çamaşırhane'], ['Asansör bozuk', 'Bakım-onarım'],
    ['Gece koridorda bağırış', 'Gürültü'], ['ODADA ÇOK ÜŞÜYORUZ', 'Isınma/sıcak su'],
  ]) assert.equal(suggestCategory(text), category, text);
  assert.equal(suggestCategory('Bugün oda arkadaşımla ders çalıştık'), undefined);
  assert.equal(suggestCategory('Ders sunumu için sunucu yok'), undefined);
  assert.equal(suggestCategory('İnternetten sürekli düşüyoruz'), 'İnternet');
  assert.equal(suggestCategory('Duşlarda sıcak su yok'.normalize('NFD')), 'Isınma/sıcak su');
});

test('yurtlarda sık yazılan sorunlar doğru kategoriye önerilir', async () => {
  const { suggestCategory } = await import('../docs/lib/journal.js');
  for (const [text, category] of [
    ['Üst kattan sürekli ses geliyor', 'Gürültü'], ['Kapı kartı okumuyor', 'Güvenlik'],
    ['Kamera bozuk, giriş kontrolü yok', 'Güvenlik'], ['Yatakta tahtakurusu', 'Hijyen'],
    ['Odada hamamböceği gördüm', 'Hijyen'], ['Duvar rutubetli', 'Hijyen'],
    ['Pencere kapanmıyor, cereyan yapıyor', 'Bakım-onarım'], ['Prizler çalışmıyor', 'Bakım-onarım'],
    ['Kurutma makinesi bozuk', 'Çamaşırhane'], ['Kahvaltı çok erken bitiyor', 'Yemek'],
    ['Etüt salonu soğuk', 'Isınma/sıcak su'], ['Sabah duşta su soğuk akıyor', 'Isınma/sıcak su'],
    ['Yemek soğuktu', 'Yemek'], ['Danışmadaki kişi kaba davrandı', 'Personel/iletişim'],
  ]) assert.equal(suggestCategory(text), category, text);
  for (const text of ['Sessiz çalışma odası açılsın', 'Ödevimi bitirdim', 'Su bitti mi']) assert.equal(suggestCategory(text), undefined, text);
});
