// Tracks only unsaved form identifiers; never stores amounts or secrets.
export class DraftGuard {
  private pending = new Set<string>();
  mark(id: string) {
    if (id) this.pending.add(id);
  }
  clear() {
    this.pending.clear();
  }
  get dirty() {
    return this.pending.size > 0;
  }
  allow(confirmDiscard: () => boolean, keep?: string) {
    if (![...this.pending].some((id) => id !== keep)) return true;
    if (!confirmDiscard()) return false;
    for (const id of this.pending) if (id !== keep) this.pending.delete(id);
    return true;
  }
  saved(id: string) {
    this.pending.delete(id);
  }
}
