export interface NormalizedTarget {
  type: "group" | "user";
  id: string;
}

const VALID_TYPES = new Set(["group", "user"]);
const QQ_NUMBER_RE = /^\d{5,11}$/;

export function normalizeTarget(input: string): NormalizedTarget | null {
  const idx = input.indexOf(":");
  if (idx <= 0) return null;

  const type = input.slice(0, idx);
  const id = input.slice(idx + 1);

  if (!id || !VALID_TYPES.has(type)) return null;

  return { type: type as "group" | "user", id };
}

export function formatTarget(type: "group" | "user", id: string | number): string {
  return `${type}:${String(id)}`;
}

export function looksLikeQQNumber(input: string): boolean {
  return QQ_NUMBER_RE.test(input);
}

export function looksLikeGroupId(input: string): boolean {
  return QQ_NUMBER_RE.test(input);
}

export function extractTargetFromTo(to: string): NormalizedTarget | null {
  if (to.includes(":")) return normalizeTarget(to);
  if (looksLikeQQNumber(to)) return { type: "user", id: to };
  return null;
}
