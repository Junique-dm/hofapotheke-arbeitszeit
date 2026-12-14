import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateShift, createBackup, createCsv, durationLabel, euroLabel, localDate,
  monthSummary, parseBackup, shiftMonth
} from '../model.mjs';

const entry = { id: 'one', date: '2028-02-29', start: '08:02', end: '12:03', breakMinutes: 17 };

test('Arbeitszeit und Verdienst werden minutengenau berechnet', () => {
  assert.deepEqual(calculateShift(entry), { overnight: false, minutes: 224, cents: 5600 });
  assert.deepEqual(calculateShift({ ...entry, end: '08:03', breakMinutes: 0 }),
    { overnight: false, minutes: 1, cents: 25 });
  assert.equal(durationLabel(224), '3 h 44 min');
  assert.match(euroLabel(25), /^0,25\s€$/);
});

test('Nachtschichten werden über Mitternacht und am Monatswechsel berechnet', () => {
  const night = { ...entry, start: '23:54', end: '00:13', breakMinutes: 4 };
  assert.deepEqual(calculateShift(night), { overnight: true, minutes: 15, cents: 375 });
  assert.equal(monthSummary([night], '2028-02').minutes, 15);
  assert.equal(monthSummary([night], '2028-03').minutes, 0);
});

test('Ungültige Eingaben werden abgelehnt', () => {
  const invalid = [
    { date: '2027-02-29' }, { date: '2028-04-31' }, { date: '0000-01-01' },
    { start: '24:00' }, { end: '08:02' }, { end: '12:03:54' },
    { breakMinutes: -1 }, { breakMinutes: 1.5 }, { breakMinutes: '17' }, { breakMinutes: 241 }
  ];
  for (const fields of invalid) assert.throws(() => calculateShift({ ...entry, ...fields }));
});

test('Monatssummen filtern nach Datum, sortieren und zählen jedes Arbeitsdatum einmal', () => {
  const night = { ...entry, id: 'two', start: '23:54', end: '00:13', breakMinutes: 4 };
  const previous = { ...entry, id: 'three', date: '2028-02-02' };
  const next = { ...entry, id: 'four', date: '2028-03-01' };
  assert.deepEqual(monthSummary([night, next, entry, previous], '2028-02'), {
    list: [previous, entry, night], minutes: 463, cents: 11575, days: 2
  });
  assert.deepEqual(monthSummary([], '2028-02'), { list: [], minutes: 0, cents: 0, days: 0 });
});

test('Die Navigation berücksichtigt Jahreswechsel und gültige Datumsgrenzen', () => {
  assert.equal(localDate(new Date(2028, 11, 31, 23, 59)), '2028-12-31');
  assert.equal(shiftMonth('2028-12', 1), '2029-01');
  assert.equal(shiftMonth('2029-01', -1), '2028-12');
  assert.equal(shiftMonth('0001-01', -1), '0001-01');
  assert.equal(shiftMonth('9999-12', 1), '9999-12');
});

test('JSON-Rücksicherung validiert Format, Duplikate und alle Schichten', () => {
  assert.deepEqual(parseBackup(createBackup([entry])), [entry]);
  assert.deepEqual(parseBackup('\uFEFF' + createBackup([])), []);
  assert.throws(() => parseBackup('{'), /kein gültiges JSON/);
  assert.throws(() => parseBackup('{"format":"hofapotheke-arbeitszeit","version":2,"shifts":[]}'), /JSON-Export/);
  assert.throws(() => parseBackup(createBackup([entry, entry])), /doppelte Kennung/);
  assert.throws(() => parseBackup(createBackup([{ ...entry, date: '2028-02-30' }])), /Arbeitsdatum/);
});

test('CSV exportiert alle Schichten mit deutschen Dezimalzahlen und Pausen in Minuten', () => {
  const night = { ...entry, id: 'two', date: '2028-03-01', start: '23:59', end: '00:02', breakMinutes: 2 };
  const csv = createCsv([night, entry]);
  assert.ok(csv.startsWith('\uFEFFArbeitsdatum;'));
  assert.match(csv, /2028-02-29;08:02;12:03;Nein;17;224;56,00\r\n2028-03-01;23:59;00:02;Ja;2;1;0,25\r\n$/);
});
