export const HOURLY_CENTS = 1500;
const CENTS_PER_MINUTE = HOURLY_CENTS / 60;
const MINUTES_PER_DAY = 1440;
const BACKUP_FORMAT = 'hofapotheke-arbeitszeit';
const BACKUP_VERSION = 1;
const euroFormat = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const decimalFormat = new Intl.NumberFormat('de-DE', {
  useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2
});
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function localDate(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftMonth(month, delta) {
  const [year, monthNumber] = month.split('-').map(Number);
  const index = (year - 1) * 12 + monthNumber - 1 + delta;
  if (index < 0 || index >= 9999 * 12) return month;
  return `${String(Math.floor(index / 12) + 1).padStart(4, '0')}-${String(index % 12 + 1).padStart(2, '0')}`;
}

function isValidDate(value) {
  if (typeof value !== 'string' || !datePattern.test(value) || value.startsWith('0000')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function clockMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function calculateShift({ date, start, end, breakMinutes }) {
  if (!isValidDate(date)) throw new Error('Wähle ein gültiges Arbeitsdatum.');
  if (typeof start !== 'string' || typeof end !== 'string' || !timePattern.test(start) || !timePattern.test(end)) {
    throw new Error('Gib Beginn und Ende in Stunden und Minuten ein.');
  }
  if (start === end) throw new Error('Beginn und Ende müssen sich unterscheiden.');
  if (!Number.isInteger(breakMinutes) || breakMinutes < 0) {
    throw new Error('Gib die Pause als ganze, positive Minutenzahl oder 0 ein.');
  }
  const difference = clockMinutes(end) - clockMinutes(start);
  const overnight = difference < 0;
  const grossMinutes = difference + (overnight ? MINUTES_PER_DAY : 0);
  if (breakMinutes >= grossMinutes) throw new Error('Die Pause muss kürzer als die Schicht sein.');
  const minutes = grossMinutes - breakMinutes;
  return { overnight, minutes, cents: minutes * CENTS_PER_MINUTE };
}

export function chronological(shifts) {
  return shifts.slice().sort((first, second) =>
    first.date.localeCompare(second.date) ||
    first.start.localeCompare(second.start) ||
    first.end.localeCompare(second.end) ||
    first.id.localeCompare(second.id)
  );
}

export function monthSummary(shifts, month) {
  const list = chronological(shifts.filter(shift => shift.date.startsWith(`${month}-`)));
  let minutes = 0;
  const dates = new Set();
  for (const shift of list) {
    minutes += calculateShift(shift).minutes;
    dates.add(shift.date);
  }
  return { list, minutes, cents: minutes * CENTS_PER_MINUTE, days: dates.size };
}

export function durationLabel(minutes) {
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

export function euroLabel(cents) {
  return euroFormat.format(cents / 100);
}

export function sameShift(first, second) {
  return first.id === second.id && first.date === second.date && first.start === second.start &&
    first.end === second.end && first.breakMinutes === second.breakMinutes;
}

export function createBackup(shifts, now = new Date()) {
  return JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    shifts: chronological(shifts)
  }, null, 2) + '\n';
}

export function parseBackup(contents) {
  let backup;
  try {
    backup = JSON.parse(contents.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Die Datei enthält kein gültiges JSON.');
  }
  if (backup?.format !== BACKUP_FORMAT || backup.version !== BACKUP_VERSION || !Array.isArray(backup.shifts)) {
    throw new Error('Wähle einen gültigen JSON-Export dieser App.');
  }
  const seen = new Set();
  return backup.shifts.map((shift, index) => {
    const position = index + 1;
    if (typeof shift?.id !== 'string' || !/^[\w-]{1,128}$/.test(shift.id) || seen.has(shift.id)) {
      throw new Error(`Schicht ${position} hat eine ungültige oder doppelte Kennung.`);
    }
    const entry = {
      id: shift.id, date: shift.date, start: shift.start, end: shift.end, breakMinutes: shift.breakMinutes
    };
    try {
      calculateShift(entry);
    } catch (error) {
      throw new Error(`Schicht ${position}: ${error.message}`);
    }
    seen.add(entry.id);
    return entry;
  });
}

export function createCsv(shifts) {
  const rows = ['Arbeitsdatum;Beginn;Ende;Über Mitternacht;Pause (Minuten);Arbeitszeit (Minuten);Verdienst (EUR)'];
  for (const shift of chronological(shifts)) {
    const { overnight, minutes, cents } = calculateShift(shift);
    rows.push([
      shift.date, shift.start, shift.end, overnight ? 'Ja' : 'Nein',
      shift.breakMinutes, minutes, decimalFormat.format(cents / 100)
    ].join(';'));
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}
