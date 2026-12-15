export const categories = ['Yemek', 'Hijyen', 'Isınma/sıcak su', 'Elektrik/su kesintisi', 'İnternet', 'Bakım-onarım', 'Güvenlik', 'Gürültü', 'Çamaşırhane', 'Personel/iletişim', 'Diğer'];
export const impacts = ['Düşük', 'Orta', 'Yüksek'];
export const maxRecords = 5000;
export const maxFileSize = 2 * 1024 * 1024;
export const fold = value => value.normalize('NFC').toLocaleLowerCase('tr');
const rules = [
  [2, /(?<!\p{L})(soğuk su|sıcak su|kalorifer|petek|ısınma|ısıtıcı|ısıtma|kombi|üşü)\p{L}*(?!\p{L})|(?<!\p{L})(?:oda|salon|koridor|banyo|duş|etüt|su)\p{L}{0,4} (?:çok |aşırı |buz gibi )?soğuk|buz gibi/u],
  [3, /(?<!\p{L})(?:elektrik\p{L}*|su|sular|suyu|suyumuz) (?:kes(?:il|inti|ik)|gitti|yok)\p{L}*/u],
  [4, /(?<!\p{L})(w[iı][ -]?f[iı]|internet|modem)(?:imiz|imizde|in|e|i|ten|te|teki|ler|leri)?(?!\p{L})/u],
  [1, /(?<!\p{L})(\p{L}{0,10}böce[kğ]|küf|kirli|pis(?!uvar)|fare|koku|tahtakurusu|haşere|pire|bit(?:ler|lendi)?(?!\p{L})|rutubet)\p{L}*/u],
  [0, /(?<!\p{L})(?:çiğ(?:di|den)?|bayat(?:tı|lamış)?|menü\p{L}*|yemek\p{L}*|yemeğ\p{L}*|kahvaltı\p{L}*|kantin\p{L}*|kafeterya\p{L}*)(?!\p{L})/u],
  [8, /(?<!\p{L})(?:çamaşır|kurutma makine)\p{L}*/u],
  // Kamera/kapı kartı arızası önce güvenlik sorunudur; genel "bozuk" kuralından önce gelir.
  [6, /(?<!\p{L})(?:kamera|turnike|kapı kart|giriş kontrol|hırsız|çalındı|yabancı biri)\p{L}*/u],
  [5, /(?<!\p{L})(musluk|musluğ|kırık|arıza|bozuk|tıkalı|akıtıyor|sızıntı|asansör|priz|ampul|lamba|klima|pencere|cereyan|rutubet)\p{L}*/u],
  [6, /(?<!\p{L})güvenlik\p{L}*/u],
  [7, /(?<!\p{L})(?:(?:gürültü|bağırış|yüksek ses|müzik)\p{L}*|ses(?:ler|i|ten|leri)?(?!\p{L}))/u],
  [9, /(?<!\p{L})(personel|görevli|danışma|müdür|kaba davran)\p{L}*/u],
  [5, /(?<!\p{L})\p{L}{1,20}(?:çalışmıyor|yanmıyor|kapanmıyor|açılmıyor)(?!\p{L})/u],
];
export const suggestCategory = value => categories[rules.find(([, rule]) => rule.test(fold(value)))?.[0]];
export const nameWarning = value => /(?:^|[^\p{L}])\p{Lu}\p{L}+(?:[ \t]+\p{Lu}\p{L}+)?[ \t]+(?:Bey|Hanım|Hoca(?:m)?|Müdür|Öğretmen|Görevli)(?!\p{L})/u.test(value);

const pad = number => String(number).padStart(2, '0');
export const localDate = (date = new Date()) => `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
function calendarDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month - 1, day);
  return date;
}
export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000') && localDate(calendarDate(value)) === value;
}
export function addDays(value, days) {
  const date = calendarDate(value);
  date.setDate(date.getDate() + days);
  return localDate(date);
}

const fields = { id: 100, date: 10, time: 5, type: 4, category: 40, place: 160, description: 1000, impact: 10, evidence: 240 };
const bounded = (value, max) => typeof value === 'string' && value.length <= max;
export function cleanRecord(record) {
  if (!record || typeof record !== 'object' ||
      !Object.entries(fields).every(([key, max]) => bounded(record[key], max)) ||
      !/^[a-zA-Z0-9_-]+$/.test(record.id) || !validDate(record.date) ||
      (record.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(record.time)) ||
      !['KYK', 'Özel'].includes(record.type) || !categories.includes(record.category) ||
      !impacts.includes(record.impact) || !record.place.trim() || !record.description.trim()) return null;
  return Object.fromEntries(Object.keys(fields).map(key => [key, record[key]]));
}

export function exportBatches(records) {
  const encoder = new TextEncoder();
  const prefix = '{"version":1,"records":[';
  const suffix = ']}';
  const overhead = prefix.length + suffix.length;
  const batches = [];
  let lines = [];
  let size = overhead;
  for (const entry of records) {
    const record = cleanRecord(entry);
    if (!record) continue;
    const line = JSON.stringify(record);
    const bytes = encoder.encode(line).length;
    if (size + bytes + Number(lines.length > 0) > maxFileSize) {
      batches.push(prefix + lines.join(',') + suffix);
      lines = [];
      size = overhead;
    }
    size += bytes + Number(lines.length > 0);
    lines.push(line);
  }
  batches.push(prefix + lines.join(',') + suffix);
  return batches;
}
export async function mergeJournal(records, file, source) {
  if (file.size > maxFileSize) throw new Error('Dosya 2 MB sınırını aşıyor.');
  const data = JSON.parse(await file.text());
  if (data?.version !== 1 || !Array.isArray(data.records)) throw new Error('JSON şeması geçersiz.');
  if (data.records.length > maxRecords) throw new Error('Dosya 5.000 kayıt sınırını aşıyor.');
  const seen = new Set(records.map(record => record.id));
  const added = [];
  for (const entry of data.records) {
    const record = cleanRecord(entry);
    if (!record) throw new Error('Dosyada geçersiz kayıt var.');
    if (seen.has(record.id)) continue;
    seen.add(record.id);
    added.push({ ...record, source });
  }
  if (records.length + added.length > maxRecords) throw new Error('Birleştirme 5.000 kayıt sınırını aşıyor.');
  return { added, duplicates: data.records.length - added.length };
}
export function storageData(records, settings) {
  return {
    records: records.slice(0, maxRecords).flatMap(entry => {
      const record = cleanRecord(entry);
      return record ? [{ ...record, source: /^Dosya [1-9]\d{0,8}$/.test(entry.source) ? entry.source : '' }] : [];
    }),
    settings: {
      type: settings.type === 'Özel' ? 'Özel' : 'KYK',
      dorm: bounded(settings.dorm, 120) ? settings.dorm : '',
    },
  };
}
export const chronological = (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time);
const normalizedPlace = place => fold(place.normalize('NFC').trim().replace(/\s+/g, ' '));
export function filterRecords(records, { category, from, to, place }) {
  return records.filter(record => (!category || record.category === category) &&
    (!from || record.date >= from) && (!to || record.date <= to) &&
    (!place || normalizedPlace(record.place).includes(normalizedPlace(place))));
}
export function categoryCounts(records) {
  const counts = Object.fromEntries(categories.map(category => [category, 0]));
  for (const record of records) counts[record.category]++;
  return counts;
}
export function recurringIssues(records, today = localDate()) {
  const groups = new Map();
  const start = addDays(today, -13);
  for (const record of records) {
    if (record.date < start || record.date > today) continue;
    const key = JSON.stringify([record.category, normalizedPlace(record.place)]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  }
  return [...groups.values()].filter(group => group.length >= 3).map(group => {
    group.sort(chronological);
    const [{ category, place, date: first }] = group;
    return { category, place, first, last: group.at(-1).date, records: group };
  });
}
export function weeklyCounts(records) {
  const weeks = new Map();
  for (const { date } of records) {
    const weekday = (calendarDate(date).getDay() + 6) % 7;
    const monday = addDays(date, -weekday);
    weeks.set(monday, (weeks.get(monday) ?? 0) + 1);
  }
  return [...weeks].sort(([a], [b]) => b.localeCompare(a))
    .map(([start, count]) => ({ start, end: addDays(start, 6), count }));
}
export function sampleRecords(today = localDate(), id = () => crypto.randomUUID()) {
  return [
    [12, 2, 'A Blok duşları', 'Sabah sıcak su akmadı.'],
    [8, 2, 'A Blok duşları', 'Duşlarda yalnızca soğuk su aktı.'],
    [2, 2, 'A Blok duşları', 'Akşam sıcak su yoktu.'],
    [13, 0, 'Yemekhane', 'Akşam ekmeği bayattı.'],
    [10, 1, 'B Blok lavabo', 'Lavabo kenarında küf görüldü.'],
    [7, 4, 'A Blok 2. kat', 'İnternet bağlantısı kesildi.'],
    [4, 5, 'B Blok giriş', 'Kapı kolu kırıktı.'],
    [0, 8, 'Çamaşırhane', 'Bir çamaşır makinesi çalışmadı.'],
  ].map(([days, category, place, description]) => ({
    id: id(), date: addDays(today, -days), time: '', type: 'KYK', category: categories[category],
    place, description, impact: 'Orta', evidence: '',
  }));
}
