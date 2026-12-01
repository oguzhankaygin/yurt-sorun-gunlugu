export const record = (overrides = {}) => ({
  id: 'r1', date: '2026-01-01', time: '', type: 'KYK', category: 'Isınma/sıcak su',
  place: 'A Blok', description: 'Sıcak su yoktu.', impact: 'Orta', evidence: '',
  ...overrides,
});
export const file = (json, size = Buffer.byteLength(json)) => ({ size, text: async () => json });
