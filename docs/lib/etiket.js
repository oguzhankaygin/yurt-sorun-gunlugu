import { categories } from './journal.js';

function temizle(value) {
  if (typeof value !== 'string') throw new Error('Yer ve cihaz metin olmalı.');
  return value.replace(/\s+/gu, ' ').replace(/\p{Cc}/gu, '').replace(/ +/g, ' ').trim();
}

export function etiketBaglantisi(tabanAdres, { kategori, yer = '', cihaz = '' }) {
  if (!categories.includes(kategori)) throw new Error('Geçerli bir kategori seç.');
  yer = temizle(yer);
  cihaz = temizle(cihaz);
  if ([...yer].length > 80) throw new Error('Yer en fazla 80 karakter olabilir.');
  if ([...cihaz].length > 60) throw new Error('Cihaz en fazla 60 karakter olabilir.');
  const params = new URLSearchParams({ kayit: '1', kategori });
  if (yer) params.set('yer', yer);
  if (cihaz) params.set('cihaz', cihaz);
  return tabanAdres + '#?' + params;
}

export function etiketOku(hash) {
  if (typeof hash !== 'string' || hash.length > 2000 || !hash.startsWith('#?')) return null;
  const params = new URLSearchParams(hash.slice(2));
  if (params.get('kayit') !== '1') return null;
  const kategori = params.get('kategori');
  const alan = (key, limit) => [...temizle(params.get(key) ?? '')].slice(0, limit).join('').trimEnd();
  return {
    kategori: categories.includes(kategori) ? kategori : null,
    yer: alan('yer', 80),
    cihaz: alan('cihaz', 60),
  };
}
