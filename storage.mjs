import { sameShift } from './model.mjs';

const STORE = 'shifts';

export function openStorage() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('hofapotheke-arbeitszeit', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}

export function readShifts(database) {
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE).objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function changeShifts(database, change) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, 'readwrite');
    let result;
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error ?? new Error('Speichern wurde abgebrochen.'));
    change(transaction.objectStore(STORE), value => { result = value; });
  });
}

export function writeShift(database, shift, previous = null) {
  return changeShifts(database, (store, setResult) => {
    if (!previous) {
      store.add(shift);
      setResult(true);
      return;
    }
    const request = store.get(previous.id);
    request.onsuccess = () => {
      const current = request.result;
      if (!current || !sameShift(current, previous)) {
        setResult(false);
        return;
      }
      if (shift) store.put(shift);
      else store.delete(previous.id);
      setResult(true);
    };
  });
}

export function mergeShifts(database, imported) {
  return changeShifts(database, (store, setResult) => {
    const request = store.getAll();
    request.onsuccess = () => {
      const existing = new Map(request.result.map(shift => [shift.id, shift]));
      const result = { added: 0, repeated: 0, conflicts: 0 };
      for (const shift of imported) {
        const current = existing.get(shift.id);
        if (!current) {
          store.add(shift);
          result.added++;
        } else if (sameShift(current, shift)) {
          result.repeated++;
        } else {
          result.conflicts++;
        }
      }
      setResult(result);
    };
  });
}
