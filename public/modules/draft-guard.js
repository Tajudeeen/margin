// Tracks only unsaved form identifiers; never stores amounts or secrets.
export class DraftGuard {
    pending = new Set();
    mark(id) {
        if (id)
            this.pending.add(id);
    }
    clear() {
        this.pending.clear();
    }
    get dirty() {
        return this.pending.size > 0;
    }
    allow(confirmDiscard, keep) {
        if (![...this.pending].some((id) => id !== keep))
            return true;
        if (!confirmDiscard())
            return false;
        for (const id of this.pending)
            if (id !== keep)
                this.pending.delete(id);
        return true;
    }
    saved(id) {
        this.pending.delete(id);
    }
}
