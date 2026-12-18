import { etiketBaglantisi, etiketOku } from './lib/etiket.js';
import { labelSvg } from './lib/label-svg.js';
import {
  categories, impacts, maxRecords, localDate, suggestCategory, nameWarning,
  cleanRecord, storageData, exportBatches, mergeJournal, chronological, filterRecords,
  categoryCounts, recurringIssues, weeklyCounts, sampleRecords,
} from './lib/journal.js';
import { buildPetition, buildCalendar, requests } from './lib/petition.js';
import { claudePrompt, validateClaudeResponse } from './lib/claude.js';

const get = id => document.getElementById(id);
const recordForm = get('record-form');
const settingsForm = get('settings');
const filters = get('filters');
const petitionForm = get('petition-form');
const storageKey = 'yurt-sorun-gunlugu';
const selected = new Set();
let records = [];
let editing = '';
let manualCategory = false;
let sourceNumber = 0;
let busy = false;
let claudeRecords = [];
let candidate = '';
let paragraph = '';
let preview = '';

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function options(select, values, placeholder) {
  if (placeholder) select.add(new Option(placeholder, ''));
  for (const value of values) select.add(new Option(value, value));
}
const read = form => Object.fromEntries(new FormData(form));
const status = (id, message) => { get(id).textContent = message; };
const click = (id, listener) => get(id).addEventListener('click', listener);
const selectedRecords = () => records.filter(record => selected.has(record.id));

options(recordForm.elements.category, categories, 'Kategori seç');
options(recordForm.elements.impact, impacts);
options(filters.elements.category, categories, 'Tümü');
options(petitionForm.elements.preset, requests, 'Talep seç');
petitionForm.elements.date.value = localDate();

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(saved?.records) && saved.settings && typeof saved.settings === 'object') {
    const clean = storageData(saved.records, saved.settings);
    records = clean.records;
    for (const record of records) sourceNumber = Math.max(sourceNumber, Number(record.source.split(' ')[1]) || 0);
    settingsForm.elements.type.value = clean.settings.type;
    settingsForm.elements.dorm.value = clean.settings.dorm;
    settingsForm.elements.persist.checked = true;
  }
} catch {
  status('status', 'Cihazdaki kayıtlar okunamadı.');
}

function save() {
  try {
    if (settingsForm.elements.persist.checked) {
      localStorage.setItem(storageKey, JSON.stringify(storageData(records, read(settingsForm))));
    } else {
      localStorage.removeItem(storageKey);
    }
  } catch {
    status('status', 'Cihazdaki saklama işlemi başarısız oldu. Kayıtlarını JSON olarak dışa aktarabilirsin.');
  }
}

function resetRecordForm() {
  status('qr-info', '');
  recordForm.reset();
  recordForm.elements.date.value = localDate();
  recordForm.elements.impact.value = 'Orta';
  editing = '';
  manualCategory = false;
  get('cancel-edit').hidden = true;
  status('form-title', 'Sorun kaydet');
  status('save-record', 'Kaydet');
  status('suggestion', '');
  status('name-warning', '');
}
function showNameWarning() {
  status('name-warning', nameWarning(recordForm.elements.description.value) ?
    'Personelin adını değil görevini yaz (ör. “gece görevlisi”).' : '');
}
recordForm.elements.description.addEventListener('input', () => {
  const category = suggestCategory(recordForm.elements.description.value);
  if (!manualCategory) recordForm.elements.category.value = category ?? '';
  status('suggestion', category ? `Önerilen kategori: ${category}` : '');
  showNameWarning();
});
recordForm.elements.category.addEventListener('change', () => { manualCategory = true; });
click('cancel-edit', () => {
  resetRecordForm();
  recordForm.elements.description.focus();
});
recordForm.addEventListener('submit', event => {
  event.preventDefault();
  if (busy) return;
  const previous = records.find(record => record.id === editing);
  if (!previous && records.length >= maxRecords) return status('status', 'Günlük 5.000 kayıt sınırına ulaştı.');
  const record = cleanRecord({
    ...read(recordForm), id: previous?.id ?? crypto.randomUUID(),
    type: previous?.type ?? settingsForm.elements.type.value,
  });
  if (!record) return status('status', 'Tarih, yer ve açıklamayı kontrol et.');
  if (previous) {
    records = records.map(entry => entry === previous ? { ...record, source: previous.source } : entry);
    if (selected.has(record.id)) resetClaude();
  } else records.push(record);
  status('status', previous ? 'Kayıt güncellendi.' : 'Kayıt eklendi.');
  resetRecordForm();
  save();
  render();
});
function editRecord(record) {
  status('qr-info', '');
  for (const key of ['date', 'time', 'category', 'place', 'description', 'impact', 'evidence']) {
    recordForm.elements[key].value = record[key];
  }
  editing = record.id;
  manualCategory = true;
  get('cancel-edit').hidden = false;
  status('form-title', 'Kaydı düzenle');
  status('save-record', 'Değişiklikleri kaydet');
  status('suggestion', '');
  showNameWarning();
  recordForm.elements.description.focus();
}
function deleteRecord(record) {
  if (busy || !window.confirm('Bu kayıt silinsin mi?')) return;
  records = records.filter(entry => entry !== record);
  if (selected.delete(record.id)) resetClaude();
  if (editing === record.id) resetRecordForm();
  status('status', 'Kayıt silindi.');
  save();
  render();
  get('select-visible').focus();
}
function action(label, handler) {
  const button = element('button', label, 'secondary');
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}
function visibleRecords() {
  return filterRecords(records, read(filters)).sort((a, b) => chronological(b, a));
}
function renderRecords() {
  const list = get('records');
  const visible = visibleRecords();
  list.replaceChildren();
  if (!visible.length) list.append(element('li', 'Bu filtrelere uyan kayıt yok.'));
  for (const record of visible) {
    const item = element('li', undefined, 'record');
    const label = element('label', undefined, 'check');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = selected.has(record.id);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selected.add(record.id);
      else selected.delete(record.id);
      resetClaude();
      renderPetition();
    });
    label.append(checkbox, document.createTextNode(` ${record.category} · ${record.place}`));
    item.append(label, element('p', [record.date, record.time, record.type, record.impact, record.source].filter(Boolean).join(' · '), 'muted'),
      element('p', record.description, 'preserve'));
    if (record.evidence) item.append(element('p', `Kanıt notu: ${record.evidence}`, 'preserve'));
    const controls = element('div', undefined, 'actions');
    controls.append(action('Düzenle', () => editRecord(record)), action('Sil', () => deleteRecord(record)));
    item.append(controls);
    list.append(item);
  }
}
function renderSummary() {
  const counts = get('category-counts');
  counts.replaceChildren(...Object.entries(categoryCounts(records)).map(([category, count]) => {
    const item = element('li');
    item.append(element('span', category), element('strong', count));
    return item;
  }));
  const weeks = weeklyCounts(records);
  const weekly = get('weekly');
  weekly.replaceChildren();
  if (!weeks.length) weekly.append(element('p', 'Henüz haftalık kayıt yok.'));
  else {
    const table = element('table');
    const head = table.createTHead().insertRow();
    for (const title of ['Hafta (Pzt–Paz)', 'Kayıt']) {
      const cell = element('th', title);
      cell.scope = 'col';
      head.append(cell);
    }
    const body = table.createTBody();
    const peak = Math.max(...weeks.map(week => week.count));
    for (const week of weeks) {
      const row = body.insertRow();
      row.insertCell().textContent = `${week.start} – ${week.end}`;
      const cell = row.insertCell();
      const bar = element('span', undefined, 'bar');
      bar.style.width = `${100 * week.count / peak}%`;
      bar.setAttribute('aria-hidden', 'true');
      cell.append(element('span', week.count), bar);
    }
    weekly.append(table);
  }
  const recurring = get('recurring');
  recurring.replaceChildren();
  const groups = recurringIssues(records);
  if (!groups.length) recurring.append(element('p', 'Bugün dahil son 14 günde aynı kategori ve yerde en az üç kayıt bulunamadı.'));
  for (const group of groups) {
    const card = element('article', undefined, 'record');
    const list = element('ul');
    for (const record of group.records) list.append(element('li', `${record.date} · ${record.description}`, 'preserve'));
    card.append(element('h4', `Tekrarlayan sorun · ${group.category} · ${group.place}`),
      element('p', `${group.first} – ${group.last} · ${group.records.length} kayıt`),
      list, action('Bu kayıtlarla dilekçe hazırla', () => {
        select(group.records, true);
        petitionForm.elements.subject.focus();
      }));
    recurring.append(card);
  }
}
function select(entries, replace = false) {
  if (replace) selected.clear();
  for (const record of entries) selected.add(record.id);
  resetClaude();
  renderRecords();
  renderPetition();
}
filters.addEventListener('input', renderRecords);
filters.addEventListener('submit', event => event.preventDefault());
click('select-visible', () => select(visibleRecords()));
click('clear-selection', () => select([], true));

function renderPetition() {
  const { type, dorm } = read(settingsForm);
  const fields = read(petitionForm);
  const active = selectedRecords();
  status('selection-status', `${active.length} kayıt seçili.`);
  get('legal').hidden = type !== 'KYK';
  get('tracking').hidden = type !== 'KYK';
  get('rows-label').hidden = !fields.group;
  const dateValid = petitionForm.elements.date.validity.valid;
  const rowsValid = !fields.group || petitionForm.elements.signatures.validity.valid;
  const ready = active.length > 0 && dateValid && rowsValid;
  for (const id of ['copy', 'download', 'print']) get(id).disabled = !ready;
  const submitted = get('submitted');
  get('ics').disabled = !active.length || !submitted.value || !submitted.validity.valid;
  get('open-claude').disabled = !active.length;
  get('validate').disabled = !claudeRecords.length;
  get('remove-paragraph').hidden = !paragraph;
  get('copy-fallback').hidden = true;
  get('copy-fallback').querySelector('textarea').value = '';
  const built = ready ? buildPetition(active, {
    ...fields, type, dorm, paragraph, signatures: fields.group ? Number(fields.signatures) : 0,
  }) : null;
  preview = built ? built.text : '';
  get('petition-notes').replaceChildren(...(built ? built.notes : []).map(note => element('li', note)));
  status('preview', preview || (active.length ? 'Tarih ve imza satırı sayısını kontrol et.' : 'Taslak için günlükten kayıt seç.'));
}
function render() {
  get('export-parts').replaceChildren();
  renderRecords();
  renderSummary();
  renderPetition();
}
settingsForm.addEventListener('input', () => { save(); renderPetition(); });
settingsForm.addEventListener('submit', event => event.preventDefault());
petitionForm.addEventListener('submit', event => event.preventDefault());
petitionForm.addEventListener('input', () => {
  if (petitionForm.elements.preset.value) {
    const preset = petitionForm.elements.preset;
    petitionForm.elements.request.value = `${preset.value} ${petitionForm.elements.group.checked ? 'rica ederiz' : 'rica ederim'}.`;
    preset.value = '';
  }
  renderPetition();
});
get('submitted').addEventListener('input', renderPetition);
function download(name, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = element('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
click('copy', async () => {
  const text = preview;
  try {
    await navigator.clipboard.writeText(text);
    status('petition-status', 'Taslak panoya kopyalandı.');
  } catch {
    if (preview !== text) return;
    const label = get('copy-fallback');
    label.hidden = false;
    const textarea = label.querySelector('textarea');
    textarea.value = text;
    textarea.focus();
    textarea.select();
    status('petition-status', 'Tarayıcı panoya erişemedi. Seçili taslağı elle kopyalayabilirsin.');
  }
});
click('download', () => download('yurt-dilekce-taslagi.txt', 'text/plain;charset=utf-8', preview));
click('print', () => window.print());
click('ics', () => {
  try {
    download('yurt-dilekce-takibi.ics', 'text/calendar;charset=utf-8',
      buildCalendar(get('submitted').value, [...selected]));
  } catch (error) { status('petition-status', error.message); }
});
click('export', () => {
  const batches = exportBatches(records);
  const links = get('export-parts');
  links.replaceChildren();
  if (batches.length === 1) {
    download('yurt-sorun-gunlugu.json', 'application/json', batches[0]);
    status('import-status', 'Günlük dışa aktarıldı.');
  } else {
    for (const [index, batch] of batches.entries()) {
      links.append(action(`Dosya ${index + 1} indir`, () =>
        download(`yurt-sorun-gunlugu-${index + 1}.json`, 'application/json', batch)));
    }
    status('import-status', `Günlük, 2 MB sınırına uygun ${batches.length} dosyaya bölündü.`);
  }
});
get('import').addEventListener('change', async event => {
  const input = event.currentTarget;
  if (busy || !input.files.length) return;
  busy = true;
  input.disabled = true;
  const messages = [];
  status('import-status', 'Dosyalar okunuyor…');
  try {
    for (const file of input.files) {
      const source = `Dosya ${++sourceNumber}`;
      try {
        const { added, duplicates } = await mergeJournal(records, file, source);
        records.push(...added);
        messages.push(`${source}: ${added.length} eklendi, ${duplicates} yinelenen atlandı.`);
      } catch (error) {
        messages.push(`${source}: ${error instanceof SyntaxError ? 'JSON okunamadı.' : error.message}`);
      }
    }
    save();
    render();
    status('import-status', messages.join(' '));
  } finally {
    busy = false;
    input.value = '';
    input.disabled = false;
  }
});
click('sample', () => {
  if (busy) return;
  if (records.length + 8 > maxRecords) return status('status', 'Sekiz örnek kayıt için günlükte yeterli alan yok.');
  records.push(...sampleRecords());
  settingsForm.elements.type.value = 'KYK';
  settingsForm.elements.dorm.value = 'Örnek KYK Yurdu';
  status('status', 'Sekiz kurgusal örnek kayıt eklendi.');
  save();
  render();
});
click('erase', () => {
  if (busy || !window.confirm('Tüm kayıtlar, yurt ayarları ve açık taslak silinsin mi?')) return;
  records = [];
  sourceNumber = 0;
  selected.clear();
  settingsForm.reset();
  filters.reset();
  petitionForm.reset();
  petitionForm.elements.date.value = localDate();
  get('submitted').value = '';
  get('response').value = '';
  for (const id of ['import-status', 'petition-status']) status(id, '');
  resetClaude();
  resetRecordForm();
  status('status', 'Veriler silindi.');
  save();
  render();
});

function resetClaude() {
  claudeRecords = [];
  candidate = '';
  paragraph = '';
  get('prompt-label').hidden = true;
  get('prompt').value = '';
  get('response').value = '';
  get('add-paragraph').disabled = true;
  get('claude-result').replaceChildren();
  status('claude-status', '');
}
click('open-claude', async () => {
  claudeRecords = selectedRecords();
  const snapshot = claudeRecords;
  get('validate').disabled = false;
  const prompt = claudePrompt(snapshot);
  const textarea = get('prompt');
  textarea.value = prompt;
  try {
    await navigator.clipboard.writeText(prompt);
    if (snapshot !== claudeRecords) return;
    status('claude-status', 'İstem panoya kopyalandı. Claude sekmesi açılmazsa aşağıdaki bağlantıyı kullan.');
    get('prompt-label').hidden = false;
  } catch {
    if (snapshot !== claudeRecords) return;
    get('prompt-label').hidden = false;
    textarea.focus();
    textarea.select();
    status('claude-status', 'Panoya erişilemedi. Seçili istemi elle kopyalayabilirsin.');
  }
  window.open('https://claude.ai/new', '_blank', 'noopener');
});
get('response').addEventListener('input', () => {
  candidate = '';
  get('add-paragraph').disabled = true;
  get('claude-result').replaceChildren();
  status('claude-status', '');
});
click('validate', () => {
  const output = get('claude-result');
  output.replaceChildren();
  candidate = '';
  get('add-paragraph').disabled = true;
  try {
    const result = validateClaudeResponse(get('response').value, claudeRecords);
    if (result.summary) output.append(element('h3', 'Özet'), element('p', result.summary, 'preserve'));
    if (result.themes.length) {
      const themes = element('ul');
      for (const theme of result.themes) {
        themes.append(element('li', `${theme.kategori} · ${theme.aciklama}`, 'preserve'));
      }
      output.append(element('h3', 'Temalar'), themes);
    }
    if (result.paragraph) output.append(element('h3', 'Dilekçe paragrafı'), element('p', result.paragraph, 'preserve'));
    if (result.unverified) output.append(element('p', 'Paragraf doğrulanamayan sayı/tarih içeriyor.', 'warning'));
    if (!result.unverified) candidate = result.paragraph;
    get('add-paragraph').disabled = !candidate;
    status('claude-status', `Yanıt işlendi. ${result.dropped} öğe atlandı.`);
  } catch (error) { status('claude-status', error.message); }
});
click('add-paragraph', () => {
  paragraph = candidate;
  renderPetition();
  status('claude-status', 'Paragraf taslağa eklendi.');
});
click('remove-paragraph', () => {
  paragraph = '';
  renderPetition();
  status('claude-status', 'Paragraf taslaktan çıkarıldı.');
  get('add-paragraph').focus();
});

resetRecordForm();
render();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    status('status', 'Çevrimdışı önbellek hazırlanamadı.');
  });
}

const labelForm = get('label-form');
const labelList = get('label-list');
options(labelForm.elements.kategori, categories, 'Kategori seç');

function updateLabels() {
  const count = labelList.childElementCount;
  get('add-label').disabled = count >= 12;
  get('print-labels').disabled = !count;
  status('label-status', count + ' / 12 etiket');
}

labelForm.addEventListener('submit', event => {
  event.preventDefault();
  if (labelList.childElementCount >= 12) return;
  const data = read(labelForm);
  try {
    const base = location.origin + location.pathname;
    const url = etiketBaglantisi(base, data);
    const label = etiketOku(url.slice(base.length));
    if (!label.yer || !label.cihaz) return status('label-status', 'Yer ve cihaz bilgilerini gir.');
    const svg = labelSvg(url, { ...label, note: data.note.trim().replace(/\s+/g, ' ') });
    const item = element('li');
    const actions = element('div', undefined, 'actions');
    const saveSvg = element('button', 'SVG indir', 'secondary');
    const remove = element('button', 'Sil', 'secondary');
    saveSvg.addEventListener('click', () => download(label.cihaz + '.svg', 'image/svg+xml', new XMLSerializer().serializeToString(svg)));
    remove.addEventListener('click', () => {
      item.remove();
      updateLabels();
      get('add-label').focus();
    });
    actions.append(saveSvg, remove);
    item.append(svg, actions);
    labelList.append(item);
    updateLabels();
    labelForm.elements.cihaz.select();
  } catch (error) {
    status('label-status', error instanceof Error ? error.message : 'QR oluşturulamadı. Metni kısaltmayı dene.');
  }
});

click('print-labels', () => {
  document.body.classList.add('printing-labels');
  window.print();
});
window.addEventListener('afterprint', () => document.body.classList.remove('printing-labels'));

const scanned = etiketOku(location.hash);
if (scanned) {
  history.replaceState(history.state, '', location.pathname + location.search);
  const fields = recordForm.elements;
  fields.category.value = scanned.kategori ?? '';
  manualCategory = Boolean(scanned.kategori);
  fields.place.value = scanned.yer;
  fields.description.value = scanned.cihaz ? 'Cihaz: ' + scanned.cihaz + ' — ' : '';
  status('qr-info', 'QR etiketinden açıldı; açıklamayı tamamlayıp kaydet.');
  fields.description.focus({ preventScroll: true });
  get('kayit').scrollIntoView();
}
