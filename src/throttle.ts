interface ThrottleMessage {
  senderId: string;
  senderName: string;
  text: string;
}

interface ThrottleOptions {
  debounceMs: number;
  maxQueueSize: number;
}

interface ChatState {
  queue: ThrottleMessage[];
  timer: ReturnType<typeof setTimeout> | null;
}

export class MessageThrottle {
  private readonly debounceMs: number;
  private readonly maxQueueSize: number;
  private readonly chats = new Map<string, ChatState>();
  private callback: ((chatId: string, merged: string) => void) | null = null;

  constructor(options: ThrottleOptions) {
    this.debounceMs = options.debounceMs;
    this.maxQueueSize = options.maxQueueSize;
  }

  onFlush(callback: (chatId: string, merged: string) => void): void {
    this.callback = callback;
  }

  enqueue(chatId: string, message: ThrottleMessage): void {
    let state = this.chats.get(chatId);
    if (!state) {
      state = { queue: [], timer: null };
      this.chats.set(chatId, state);
    }

    state.queue.push(message);

    if (state.queue.length >= this.maxQueueSize) {
      this.flush(chatId);
      return;
    }

    this.resetTimer(chatId, state);
  }

  flush(chatId: string): void {
    const state = this.chats.get(chatId);
    if (!state || state.queue.length === 0) return;

    if (state.timer !== null) {
      clearTimeout(state.timer);
      state.timer = null;
    }

    const merged = state.queue
      .map((m) => `[${m.senderName}] ${m.text}`)
      .join("\n");

    state.queue = [];
    this.callback?.(chatId, merged);
  }

  getQueueSize(chatId: string): number {
    return this.chats.get(chatId)?.queue.length ?? 0;
  }

  destroy(): void {
    for (const state of this.chats.values()) {
      if (state.timer !== null) {
        clearTimeout(state.timer);
      }
    }
    this.chats.clear();
  }

  private resetTimer(chatId: string, state: ChatState): void {
    if (state.timer !== null) {
      clearTimeout(state.timer);
    }
    state.timer = setTimeout(() => this.flush(chatId), this.debounceMs);
  }
}
