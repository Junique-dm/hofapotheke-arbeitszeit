import {
  calculateShift, createBackup, createCsv, durationLabel, euroLabel, localDate,
  monthSummary, parseBackup, shiftMonth
} from './model.mjs';
import { mergeShifts, openStorage, readShifts, writeShift } from './storage.mjs';

const byId = id => document.getElementById(id);
const monthFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthNameFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', timeZone: 'UTC' });
const weekdayFormat = new Intl.DateTimeFormat('de-DE', { weekday: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'full', timeZone: 'UTC' });
const numberFormat = new Intl.NumberFormat('de-DE');
const SVG_NS = 'http://www.w3.org/2000/svg';

const shiftDialog = byId('shift-dialog');
const monthDialog = byId('month-dialog');
const confirmDialog = byId('confirm-dialog');
const yearField = byId('picker-year');
const shiftForm = byId('shift-form');
const fileInput = byId('import-file');
const editable = ['add-shift', 'export-csv', 'export-json', 'import-json'].map(byId);
const crossTab = typeof BroadcastChannel === 'function' ? new BroadcastChannel('hofapotheke-arbeitszeit') : null;

let database;
let shifts = [];
let currentMonth = localDate().slice(0, 7);
let selectedMonth = currentMonth;
let editorEntry = null;
let toastTimer;
let revision = 0;
let persistenceRequested = false;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const use = document.createElementNS(SVG_NS, 'use');
  svg.classList.add('icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

function dateObject(date) {
  return new Date(`${date}T00:00:00Z`);
}

function setAlert(id, message = '') {
  const element = byId(id);
  element.textContent = message;
  element.hidden = !message;
}

function toast(message) {
  window.clearTimeout(toastTimer);
  byId('toast').textContent = message;
  toastTimer = window.setTimeout(() => { byId('toast').textContent = ''; }, 6500);
}

function shiftRow(shift) {
  const { minutes, cents, overnight } = calculateShift(shift);
  const date = dateObject(shift.date);
  const row = node('button', 'shift-row');
  row.type = 'button';
  row.dataset.shiftId = shift.id;
  row.setAttribute('aria-haspopup', 'dialog');
  const timeRange = `${shift.start}–${shift.end}${overnight ? ' +1' : ''}`;
  const pause = shift.breakMinutes ? `${shift.breakMinutes} min Pause` : '';
  row.setAttribute('aria-label', [
    fullDate.format(date), `${shift.start} bis ${shift.end}${overnight ? ' am Folgetag' : ''}`,
    pause, durationLabel(minutes), euroLabel(cents), 'Schicht bearbeiten'
  ].filter(Boolean).join(', '));

  const dateBadge = node('time', 'shift-date');
  dateBadge.dateTime = shift.date;
  dateBadge.append(node('strong', '', shift.date.slice(-2)), node('span', '', weekdayFormat.format(date)));
  const details = node('span', 'shift-hours');
  details.append(node('strong', '', timeRange));
  if (pause) details.append(node('span', '', pause));
  const value = node('span', 'shift-value');
  value.append(node('strong', '', euroLabel(cents)), node('span', '', durationLabel(minutes)));
  row.append(dateBadge, details, value, icon('right'));
  const item = node('li');
  item.append(row);
  return item;
}

function render() {
  const { list, minutes, cents, days } = monthSummary(shifts, selectedMonth);
  const monthLabel = monthFormat.format(dateObject(`${selectedMonth}-01`));
  byId('month-label').textContent = monthLabel;
  byId('open-month').setAttribute('aria-label', `${monthLabel}, Monat und Jahr auswählen`);
  byId('previous-month').disabled = selectedMonth === '0001-01';
  byId('next-month').disabled = selectedMonth === '9999-12';

  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  const totalWork = byId('total-work');
  totalWork.replaceChildren(numberFormat.format(hours), node('small', '', ' h'), ' ',
    String(remainder).padStart(2, '0'), node('small', '', ' min'));
  totalWork.setAttribute('aria-label', `${hours} ${hours === 1 ? 'Stunde' : 'Stunden'} und ${remainder} ${remainder === 1 ? 'Minute' : 'Minuten'}`);
  byId('total-pay').replaceChildren(euroLabel(cents).replace(/\s*€$/, ''), node('small', '', ' €'));
  byId('total-days').textContent = days === 1 ? '1 Arbeitstag' : `${days} Arbeitstage`;

  byId('empty-state').hidden = !database || list.length > 0;
  const shiftList = byId('shift-list');
  shiftList.hidden = list.length === 0;
  const focusedShift = document.activeElement?.dataset.shiftId;
  shiftList.replaceChildren(...list.map(shiftRow));
  if (focusedShift) {
    const newFocus = Array.from(shiftList.querySelectorAll('button')).find(row => row.dataset.shiftId === focusedShift);
    (newFocus ?? byId('add-shift')).focus({ preventScroll: true });
  }
}

function selectMonth(month) {
  selectedMonth = month;
  render();
}

async function reloadShifts() {
  const request = ++revision;
  const entries = await readShifts(database);
  if (request === revision) {
    shifts = entries;
    render();
  }
}

function refreshWhenReady() {
  if (!database) return;
  reloadShifts().catch(() => setAlert('app-error', 'Die gespeicherten Schichten konnten nicht geladen werden. Öffne die App erneut.'));
}

function requestPersistentStorage() {
  if (persistenceRequested || !navigator.storage?.persist) return;
  persistenceRequested = true;
  navigator.storage.persist().catch(() => {});
}

function readForm() {
  const fields = shiftForm.elements;
  return {
    date: fields.namedItem('date').value,
    start: fields.namedItem('start').value,
    end: fields.namedItem('end').value,
    breakMinutes: fields.namedItem('breakMinutes').value === '' ? 0 : fields.namedItem('breakMinutes').valueAsNumber
  };
}

function showPreview() {
  setAlert('shift-error');
  const preview = byId('shift-preview');
  try {
    const { minutes, cents, overnight } = calculateShift(readForm());
    byId('preview-duration').textContent = durationLabel(minutes);
    byId('preview-pay').textContent = euroLabel(cents);
    byId('preview-overnight').hidden = !overnight;
    preview.hidden = false;
  } catch {
    preview.hidden = true;
  }
}

function openEditor(shift = null) {
  editorEntry = shift;
  const today = localDate();
  shiftForm.reset();
  byId('work-date').value = shift?.date ?? (today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`);
  byId('work-start').value = shift?.start ?? '';
  byId('work-end').value = shift?.end ?? '';
  byId('work-break').value = shift?.breakMinutes || '';
  byId('shift-dialog-heading').textContent = shift ? 'Schicht bearbeiten' : 'Schicht hinzufügen';
  byId('delete-shift').hidden = !shift;
  showPreview();
  shiftDialog.showModal();
}

function setEditorBusy(busy) {
  for (const control of shiftDialog.querySelectorAll('button, input')) control.disabled = busy;
}

function confirmAction(title, description, label, destructive = false) {
  byId('confirm-title').textContent = title;
  byId('confirm-description').textContent = description;
  const action = byId('confirm-action');
  action.textContent = label;
  action.classList.toggle('destructive', destructive);
  confirmDialog.returnValue = 'cancel';
  return new Promise(resolve => {
    confirmDialog.addEventListener('close', () => resolve(confirmDialog.returnValue === 'confirm'), { once: true });
    confirmDialog.showModal();
  });
}

function explainWriteFailure(id) {
  setAlert(id, 'Die Änderung konnte nicht gespeichert werden. Versuche es erneut oder sichere zuerst deine Daten.');
}

async function commitEditor(shift, previous) {
  setEditorBusy(true);
  let written;
  try {
    written = await writeShift(database, shift, previous);
  } catch {
    explainWriteFailure('shift-error');
    return;
  } finally {
    setEditorBusy(false);
  }
  if (!written) {
    refreshWhenReady();
    setAlert('shift-error', 'Die Schicht wurde an anderer Stelle geändert. Schließe das Formular und öffne die Schicht erneut.');
    return;
  }

  shiftDialog.close();
  crossTab?.postMessage('changed');
  if (shift) selectedMonth = shift.date.slice(0, 7);
  try {
    await reloadShifts();
    toast(shift ? 'Schicht gespeichert.' : 'Schicht gelöscht.');
  } catch {
    setAlert('app-error', 'Die Änderung wurde gespeichert. Öffne die App erneut, um die Übersicht zu aktualisieren.');
  }
}

function updateYear() {
  const year = yearField.valueAsNumber;
  const valid = Number.isInteger(year) && year >= 1 && year <= 9999;
  byId('previous-year').disabled = !valid || year === 1;
  byId('next-year').disabled = !valid || year === 9999;
  for (const button of byId('months-grid').children) {
    const month = `${String(year).padStart(4, '0')}-${button.dataset.month}`;
    button.disabled = !valid;
    button.setAttribute('aria-pressed', String(month === selectedMonth));
  }
}

async function exportFile(format) {
  const csv = format === 'csv';
  const contents = csv ? createCsv(shifts) : createBackup(shifts);
  const filename = `hofapotheke-arbeitszeit-${localDate()}.${format}`;
  const file = new File([contents], filename, { type: csv ? 'text/csv' : 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    const link = node('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    toast(`${format.toUpperCase()}-Download gestartet.`);
  } catch {
    toast('Die Datei konnte nicht exportiert werden.');
  }
}

async function importFile(file) {
  let imported;
  try {
    imported = parseBackup(await file.text());
  } catch (error) {
    toast(`Import fehlgeschlagen. ${error.message}`);
    return;
  }
  if (imported.length === 0) {
    toast('Diese Sicherung enthält keine Schichten.');
    return;
  }
  const count = imported.length === 1 ? '1 Schicht' : `${numberFormat.format(imported.length)} Schichten`;
  const approved = await confirmAction('Sicherung importieren?', `Die Datei enthält ${count}. Neue Schichten werden ergänzt. Vorhandene Schichten bleiben erhalten.`, 'Importieren');
  if (!approved) return;

  let result;
  requestPersistentStorage();
  try {
    result = await mergeShifts(database, imported);
  } catch {
    explainWriteFailure('app-error');
    return;
  }
  const status = [`${result.added} importiert.`];
  if (result.repeated) status.push(`${result.repeated} bereits vorhanden.`);
  if (result.conflicts) status.push(`${result.conflicts} mit lokalen Änderungen übersprungen.`);
  crossTab?.postMessage('changed');
  refreshWhenReady();
  toast(status.join(' '));
}

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('cancel', event => {
    if (dialog === shiftDialog && byId('save-shift').disabled) event.preventDefault();
  });
}

byId('previous-month').addEventListener('click', () => selectMonth(shiftMonth(selectedMonth, -1)));
byId('next-month').addEventListener('click', () => selectMonth(shiftMonth(selectedMonth, 1)));
byId('open-month').addEventListener('click', () => {
  yearField.value = Number(selectedMonth.slice(0, 4));
  updateYear();
  monthDialog.showModal();
});
byId('previous-year').addEventListener('click', () => { yearField.stepDown(); updateYear(); });
byId('next-year').addEventListener('click', () => { yearField.stepUp(); updateYear(); });
yearField.addEventListener('input', updateYear);
yearField.addEventListener('keydown', event => {
  if (event.key === 'Enter' && yearField.validity.valid && yearField.value) byId('months-grid').firstElementChild.focus();
});
byId('current-month').addEventListener('click', () => {
  currentMonth = localDate().slice(0, 7);
  selectMonth(currentMonth);
  monthDialog.close();
});
for (let month = 1; month <= 12; month++) {
  const key = String(month).padStart(2, '0');
  const button = node('button', 'secondary-button', monthNameFormat.format(dateObject(`2000-${key}-01`)));
  button.type = 'button';
  button.dataset.month = key;
  button.addEventListener('click', () => {
    selectMonth(`${String(yearField.valueAsNumber).padStart(4, '0')}-${key}`);
    monthDialog.close();
  });
  byId('months-grid').append(button);
}

byId('add-shift').addEventListener('click', () => openEditor());
byId('shift-list').addEventListener('click', event => {
  const button = event.target.closest('button[data-shift-id]');
  const entry = shifts.find(shift => shift.id === button?.dataset.shiftId);
  if (entry) openEditor(entry);
});
shiftForm.addEventListener('input', showPreview);
shiftForm.addEventListener('submit', event => {
  event.preventDefault();
  if (byId('save-shift').disabled) return;
  const fields = readForm();
  try {
    calculateShift(fields);
  } catch (error) {
    setAlert('shift-error', error.message);
    return;
  }
  requestPersistentStorage();
  commitEditor({ id: editorEntry?.id ?? crypto.randomUUID(), ...fields }, editorEntry);
});
byId('delete-shift').addEventListener('click', async () => {
  const previous = editorEntry;
  const description = `${fullDate.format(dateObject(previous.date))}, ${previous.start}–${previous.end} Uhr.`;
  if (await confirmAction('Schicht löschen?', description, 'Löschen', true)) await commitEditor(null, previous);
});

byId('export-csv').addEventListener('click', () => exportFile('csv'));
byId('export-json').addEventListener('click', () => exportFile('json'));
byId('import-json').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (file) await importFile(file);
});

crossTab?.addEventListener('message', refreshWhenReady);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const todayMonth = localDate().slice(0, 7);
  if (selectedMonth === currentMonth && todayMonth !== currentMonth) selectMonth(todayMonth);
  currentMonth = todayMonth;
  refreshWhenReady();
});

if ('serviceWorker' in navigator) {
  const showOfflineStatus = () => {
    if (navigator.serviceWorker.controller) {
      byId('device-status').textContent = 'Offline bereit';
      byId('status-icon').setAttribute('href', '#i-check');
    }
  };
  navigator.serviceWorker.addEventListener('controllerchange', showOfflineStatus);
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(showOfflineStatus).catch(() => {
    byId('device-status').textContent = 'Nur lokal';
  });
  showOfflineStatus();
}

render();
try {
  database = await openStorage();
  await reloadShifts();
  for (const control of editable) control.disabled = false;
} catch {
  database = undefined;
  setAlert('app-error', 'Der lokale Speicher ist nicht verfügbar. Öffne die App erneut, um auf deine Schichten zuzugreifen.');
}
