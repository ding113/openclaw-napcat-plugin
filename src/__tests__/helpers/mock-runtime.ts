import { vi } from "vitest";

export interface MockRuntime {
  log: ReturnType<typeof vi.fn>;
  dispatchMessage: ReturnType<typeof vi.fn>;
  getConfig: ReturnType<typeof vi.fn>;
}

export function createMockRuntime(configOverrides: Record<string, unknown> = {}): MockRuntime {
  return {
    log: vi.fn(),
    dispatchMessage: vi.fn().mockResolvedValue(undefined),
    getConfig: vi.fn().mockReturnValue(configOverrides),
  };
}
