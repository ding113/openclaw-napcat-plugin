export class KeywordMatcher {
  private readonly compiled: Array<{ regex: RegExp; source: string }> = [];

  constructor(
    patterns: Array<{ pattern: string; flags?: string }>,
    log?: (...args: unknown[]) => void,
  ) {
    for (const { pattern, flags } of patterns) {
      try {
        this.compiled.push({ regex: new RegExp(pattern, flags ?? "i"), source: pattern });
      } catch {
        log?.(`Skipping invalid regex pattern: ${pattern}`);
      }
    }
  }

  matches(text: string): boolean {
    return this.compiled.some((c) => c.regex.test(text));
  }

  getMatchedPattern(text: string): string | null {
    for (const c of this.compiled) {
      if (c.regex.test(text)) return c.source;
    }
    return null;
  }

  get patternCount(): number {
    return this.compiled.length;
  }
}
