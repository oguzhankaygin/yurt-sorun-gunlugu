import { addDays, chronological, fold, localDate, validDate } from './journal.js';

export const disclaimer = 'Hukuki danışmanlık değildir.';
export const missingIdentity = 'Ad-soyad veya adres boş. Çıktıya elle yazıp imzala: 3071 sayılı Kanun m.4 gereği ad-soyad, imza ve adres olmadan dilekçe incelenmeyebilir.';
export const signReminder = 'Teslim etmeden önce imzalamayı unutma.';
export const requests = [
  'Belirtilen arızaların giderilmesini',
  'Belirtilen sorunların yerinde denetlenmesini',
  'Yapılan işlemler hakkında bilgi verilmesini',
  'Menü ve hijyen koşullarının kontrol edilmesini',
];
const trDate = value => validDate(value) ? value.split('-').reverse().join('.') : value;

// Dönen `text` yalnızca teslim edilecek dilekçedir; uyarılar ve sorumluluk notu ayrı döner ve arayüzde metnin dışında gösterilir.
export function buildPetition(records, options = {}) {
  const {
    type = 'KYK', dorm = '', subject = '', request = '', paragraph = '', date = localDate(),
    name = '', address = '', signatures = 0,
  } = options;
  const publicDorm = type === 'KYK';
  const count = Number.isFinite(signatures) ? Math.max(0, Math.min(100, Math.trunc(signatures))) : 0;
  const group = count > 0;
  const events = [...records].sort(chronological).map((record, index) =>
    `${index + 1}. ${trDate(record.date)}${record.time ? ` ${record.time}` : ''}, ${record.place}:\n${record.description}`);
  const label = dorm.trim();
  const recipient = fold(label).endsWith(' yurdu') ? `${label.slice(0, -5)}Yurt` :
    fold(label).endsWith(' yurt') ? label : `${label || '…'} Yurt`;
  const we = (one, many) => group ? many : one;
  const signature = group
    ? `Adres (ikametgâh): ${address.trim() || '________________'}\n\nAd soyad | Oda | İmza\n` +
      Array.from({ length: count }, () => '________________ | ________ | ________________').join('\n')
    : `Ad soyad: ${name.trim() || '________________'}\nAdres: ${address.trim() || '________________'}\nİmza: ________________`;
  const lines = [
    `${recipient.toLocaleUpperCase('tr')} ${publicDorm ? 'MÜDÜRLÜĞÜNE' : 'YÖNETİMİNE'}`,
    `Konu: ${subject.trim() || 'Yurtta yaşanan sorunlar hakkında'}`,
    `${label || 'Yurt'}${we(' öğrencisiyim', ' öğrencileriyiz')}. Aşağıda tarihleri ve yerleri belirtilen sorunları bilgilerinize ${we('sunarım', 'sunarız')}.`,
    events.join('\n\n'),
    paragraph,
    request.trim() || `Belirtilen sorunların değerlendirilmesini ve gerekli işlemlerin yapılmasını ${we('rica ederim', 'rica ederiz')}.`,
    publicDorm ? `3071 sayılı Dilekçe Hakkının Kullanılmasına Dair Kanun’un 7. maddesi uyarınca başvurunun sonucu veya işlemin safahatı hakkında en geç otuz gün içinde gerekçeli cevap verilmesini ${we('rica ederim', 'rica ederiz')}.` : '',
    `Gereğini bilgilerinize arz ${we('ederim', 'ederiz')}.`,
    `Tarih: ${trDate(date)}`,
    signature,
  ];
  const missing = !address.trim() || (!group && !name.trim());
  const notes = [
    publicDorm && missing ? missingIdentity : '',
    signReminder,
    publicDorm ? '' : 'Özel yurtlar 3071 sayılı Kanun kapsamında idari makam değildir; sonuç alamazsan ilgili kamu kurumuna başvurabilirsin.',
    disclaimer,
  ].filter(Boolean);
  return { text: lines.filter(Boolean).join('\n\n'), warning: notes[0] === missingIdentity ? missingIdentity : '', notes };
}

export function foldCalendarLine(line) {
  const encoder = new TextEncoder();
  let result = '';
  let bytes = 0;
  for (const character of line) {
    const length = encoder.encode(character).length;
    if (bytes + length > 75) {
      result += '\r\n ';
      bytes = 1;
    }
    result += character;
    bytes += length;
  }
  return result;
}
export function buildCalendar(submitted, recordIds, now = new Date()) {
  if (!validDate(submitted)) throw new Error('Geçerli bir başvuru tarihi girin.');
  const day = addDays(submitted, 30);
  if (!validDate(addDays(day, 1))) throw new Error('Başvuru tarihi takvim aralığının dışında.');
  const compact = value => value.replaceAll('-', '');
  let hash = 2166136261;
  for (const character of JSON.stringify([...new Set(recordIds)].sort())) {
    hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  }
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Yurt Sorun Günlüğü//TR', 'BEGIN:VEVENT',
    `UID:${compact(submitted)}-${(hash >>> 0).toString(16)}@yurt-sorun-gunlugu`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART;VALUE=DATE:${compact(day)}`, `DTEND;VALUE=DATE:${compact(addDays(day, 1))}`,
    'SUMMARY:Yurt dilekçesi yanıt takibi', 'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY',
    'DESCRIPTION:Yurt dilekçesi takip tarihi yarın.', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
  ].map(foldCalendarLine).join('\r\n') + '\r\n';
}
