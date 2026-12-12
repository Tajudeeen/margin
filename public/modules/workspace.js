import { empty, validateState } from './engine.js';
import { encodeEncryptedBackup, decodeBackupFile, BACKUP_FILE_LIMIT } from './backup.js';
import { readWorkspace, writeWorkspace, WorkspaceConflict } from './storage.js';
export function isProtected(value) {
    if (!value || typeof value !== 'object' || !('format' in value))
        return false;
    const v = value;
    if (v.format !== 'margin-workspace-v1' ||
        Object.keys(v).length !== 2 ||
        typeof v.payload !== 'string' ||
        v.payload.length > BACKUP_FILE_LIMIT)
        throw Error('Unsupported or damaged workspace format. Do not overwrite it.');
    // An unencrypted JSON string must never be accepted as a protected workspace.
    let inner;
    try {
        inner = JSON.parse(v.payload);
    }
    catch {
        throw Error('Damaged encrypted workspace.');
    }
    if (!inner || typeof inner !== 'object' || !('format' in inner) || inner.format !== 'margin-encrypted-v1')
        throw Error('Damaged encrypted workspace.');
    return true;
}
export class WorkspaceStore {
    adapter;
    raw;
    secret = null;
    current = null;
    phaseValue = 'loading';
    pending = false;
    constructor(adapter = { read: readWorkspace, write: writeWorkspace }) {
        this.adapter = adapter;
    }
    get phase() {
        return this.phaseValue;
    }
    get state() {
        return this.current;
    }
    get protected() {
        return this.secret !== null || this.phaseValue === 'locked';
    }
    get busy() {
        return this.pending;
    }
    async isCurrent() {
        if (this.phaseValue !== 'ready')
            return false;
        const snapshot = this.raw;
        const latest = await this.adapter.read();
        // A local save or lock may have completed during the read.
        if (this.phaseValue !== 'ready')
            return false;
        if (snapshot !== this.raw)
            return this.isCurrent();
        return JSON.stringify(latest) === JSON.stringify(snapshot);
    }
    async open() {
        if (this.pending)
            throw Error('Workspace operation in progress.');
        this.pending = true;
        this.current = null;
        this.secret = null;
        this.phaseValue = 'loading';
        try {
            this.raw = await this.adapter.read();
            if (isProtected(this.raw)) {
                this.phaseValue = 'locked';
                return;
            }
            this.current = this.raw === undefined ? null : validateState(this.raw);
            this.phaseValue = 'ready';
        }
        catch (e) {
            this.phaseValue = 'blocked';
            throw e;
        }
        finally {
            this.pending = false;
        }
    }
    async unlock(password) {
        if (this.pending || this.phaseValue !== 'locked')
            throw Error('Workspace is not ready to unlock.');
        this.pending = true;
        try {
            const latest = await this.adapter.read();
            if (!isProtected(latest))
                throw new WorkspaceConflict();
            const state = await decodeBackupFile(latest.payload, password);
            this.raw = latest;
            this.current = state;
            this.secret = password;
            this.phaseValue = 'ready';
        }
        finally {
            this.pending = false;
        }
    }
    // Return only the latest encrypted payload. Never decrypt or write in this operation.
    async exportLockedBackup() {
        if (this.pending || this.phaseValue !== 'locked')
            throw Error('Lock the protected workspace first.');
        this.pending = true;
        try {
            const latest = await this.adapter.read();
            if (!isProtected(latest))
                throw new WorkspaceConflict();
            return latest.payload;
        }
        finally {
            this.pending = false;
        }
    }
    lock() {
        if (this.pending || !this.secret || !['ready', 'blocked'].includes(this.phaseValue))
            throw Error('Cannot lock this workspace right now.');
        this.current = null;
        this.secret = null;
        this.phaseValue = 'locked';
    }
    async commit(next) {
        await this.persist(next, this.secret);
    }
    async protect(password) {
        if (this.secret || !this.current)
            throw Error('Create an unprotected workspace first.');
        await this.persist(this.current, password);
    }
    async changePassphrase(password) {
        if (!this.secret || !this.current)
            throw Error('Unlock a protected workspace first.');
        await this.persist(this.current, password);
    }
    async persist(next, password) {
        if (this.pending || this.phaseValue !== 'ready')
            throw Error('Workspace is not ready to save.');
        this.pending = true;
        try {
            const state = validateState(next);
            const raw = password === null
                ? state
                : {
                    format: 'margin-workspace-v1',
                    payload: await encodeEncryptedBackup(state, password),
                };
            await this.adapter.write(raw, this.raw);
            this.raw = structuredClone(raw);
            this.current = state;
            this.secret = password;
        }
        catch (e) {
            if (e instanceof WorkspaceConflict)
                this.phaseValue = 'blocked';
            throw e;
        }
        finally {
            this.pending = false;
        }
    }
    // Presentation can use a harmless default without creating a stored business.
    displayState() {
        return this.current ?? empty();
    }
}
