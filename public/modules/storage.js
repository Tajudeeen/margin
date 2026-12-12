import { validateState } from './engine.js';
// Legacy snapshot check remains part of the regression contract.
export class WorkspaceConflict extends Error {
    constructor() {
        super('This workspace changed in another tab. Reload before saving again.');
        this.name = 'WorkspaceConflict';
    }
}
export function assertCurrent(current, expected) {
    const actual = current === undefined ? null : validateState(current);
    if (JSON.stringify(actual) !== JSON.stringify(expected))
        throw new WorkspaceConflict();
}
export function assertRawCurrent(current, expected) {
    if (JSON.stringify(current) !== JSON.stringify(expected))
        throw new WorkspaceConflict();
}
// Keep the existing database and object store: migration is a single atomic record replacement.
const open = () => new Promise((resolve, reject) => {
    const r = indexedDB.open('margin-local', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('state');
    r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => db.close();
        resolve(db);
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(Error('Close other Margin tabs and reload.'));
});
export async function readWorkspace() {
    const db = await open();
    try {
        return await new Promise((resolve, reject) => {
            const r = db.transaction('state').objectStore('state').get('business');
            r.onsuccess = () => resolve(r.result);
            r.onerror = () => reject(r.error);
        });
    }
    finally {
        db.close();
    }
}
export async function writeWorkspace(next, expected) {
    const db = await open();
    try {
        await new Promise((resolve, reject) => {
            const tx = db.transaction('state', 'readwrite'), store = tx.objectStore('state'), r = store.get('business');
            let failure;
            r.onsuccess = () => {
                try {
                    assertRawCurrent(r.result, expected);
                    store.put(next, 'business');
                }
                catch (e) {
                    failure = e;
                    tx.abort();
                }
            };
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(failure ?? tx.error ?? Error('Saving aborted.'));
            tx.onerror = () => reject(tx.error ?? Error('Saving failed.'));
        });
    }
    finally {
        db.close();
    }
}
