const TTL_MS = 60_000;
const CLEANUP_INTERVAL_MS = 30_000;

export class MessageDedup {
  private seen = new Map<number, number>();
  private timer: ReturnType<typeof setInterval>;

  constructor() {
    this.timer = setInterval(() => this.cleanup(), CLEANUP_INTERVAL_MS);
  }

  isDuplicate(messageId: number): boolean {
    const now = Date.now();
    const ts = this.seen.get(messageId);
    if (ts !== undefined && now - ts < TTL_MS) {
      return true;
    }
    this.seen.set(messageId, now);
    return false;
  }

  cleanup(): void {
    const now = Date.now();
    for (const [id, ts] of this.seen) {
      if (now - ts >= TTL_MS) {
        this.seen.delete(id);
      }
    }
  }

  destroy(): void {
    clearInterval(this.timer);
    this.seen.clear();
  }
}
