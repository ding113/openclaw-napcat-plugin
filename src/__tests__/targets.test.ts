import { describe, it, expect } from "vitest";
import {
  normalizeTarget,
  formatTarget,
  looksLikeQQNumber,
  looksLikeGroupId,
  extractTargetFromTo,
} from "../targets.js";
import type { NormalizedTarget } from "../targets.js";

describe("normalizeTarget", () => {
  it("parses group:123 → { type: 'group', id: '123' }", () => {
    expect(normalizeTarget("group:123")).toEqual({ type: "group", id: "123" });
  });

  it("parses user:456 → { type: 'user', id: '456' }", () => {
    expect(normalizeTarget("user:456")).toEqual({ type: "user", id: "456" });
  });

  it("parses group with long id", () => {
    expect(normalizeTarget("group:12345678901")).toEqual({
      type: "group",
      id: "12345678901",
    });
  });

  it("returns null for unknown type prefix", () => {
    expect(normalizeTarget("channel:123")).toBeNull();
  });

  it("returns null for missing colon", () => {
    expect(normalizeTarget("group123")).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(normalizeTarget("")).toBeNull();
  });

  it("returns null for colon only", () => {
    expect(normalizeTarget(":")).toBeNull();
  });

  it("returns null for missing id after colon", () => {
    expect(normalizeTarget("group:")).toBeNull();
  });

  it("returns null for missing type before colon", () => {
    expect(normalizeTarget(":123")).toBeNull();
  });
});

describe("formatTarget", () => {
  it("formats group target", () => {
    expect(formatTarget("group", "123456")).toBe("group:123456");
  });

  it("formats user target", () => {
    expect(formatTarget("user", "789012")).toBe("user:789012");
  });

  it("converts numeric id to string", () => {
    expect(formatTarget("group", 123456)).toBe("group:123456");
  });

  it("converts numeric user id to string", () => {
    expect(formatTarget("user", 789)).toBe("user:789");
  });
});

describe("looksLikeQQNumber", () => {
  it("returns true for 5-digit number", () => {
    expect(looksLikeQQNumber("12345")).toBe(true);
  });

  it("returns true for 11-digit number", () => {
    expect(looksLikeQQNumber("12345678901")).toBe(true);
  });

  it("returns true for 7-digit number", () => {
    expect(looksLikeQQNumber("1234567")).toBe(true);
  });

  it("returns false for 4-digit number (too short)", () => {
    expect(looksLikeQQNumber("1234")).toBe(false);
  });

  it("returns false for 12-digit number (too long)", () => {
    expect(looksLikeQQNumber("123456789012")).toBe(false);
  });

  it("returns false for non-numeric string", () => {
    expect(looksLikeQQNumber("abcde")).toBe(false);
  });

  it("returns false for mixed alphanumeric", () => {
    expect(looksLikeQQNumber("123ab")).toBe(false);
  });

  it("returns false for empty string", () => {
    expect(looksLikeQQNumber("")).toBe(false);
  });

  it("returns false for string with spaces", () => {
    expect(looksLikeQQNumber("123 456")).toBe(false);
  });
});

describe("looksLikeGroupId", () => {
  it("returns true for valid group id (5 digits)", () => {
    expect(looksLikeGroupId("12345")).toBe(true);
  });

  it("returns true for valid group id (11 digits)", () => {
    expect(looksLikeGroupId("12345678901")).toBe(true);
  });

  it("returns false for too short", () => {
    expect(looksLikeGroupId("1234")).toBe(false);
  });

  it("returns false for too long", () => {
    expect(looksLikeGroupId("123456789012")).toBe(false);
  });

  it("returns false for non-numeric", () => {
    expect(looksLikeGroupId("hello")).toBe(false);
  });

  it("returns false for empty string", () => {
    expect(looksLikeGroupId("")).toBe(false);
  });
});

describe("extractTargetFromTo", () => {
  it("extracts group target from 'group:123'", () => {
    expect(extractTargetFromTo("group:123")).toEqual({
      type: "group",
      id: "123",
    });
  });

  it("extracts user target from 'user:456'", () => {
    expect(extractTargetFromTo("user:456")).toEqual({
      type: "user",
      id: "456",
    });
  });

  it("treats plain QQ number as user type", () => {
    expect(extractTargetFromTo("1234567")).toEqual({
      type: "user",
      id: "1234567",
    });
  });

  it("treats 5-digit plain number as user", () => {
    expect(extractTargetFromTo("12345")).toEqual({
      type: "user",
      id: "12345",
    });
  });

  it("returns null for too-short plain number", () => {
    expect(extractTargetFromTo("1234")).toBeNull();
  });

  it("returns null for non-numeric non-prefixed string", () => {
    expect(extractTargetFromTo("hello")).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(extractTargetFromTo("")).toBeNull();
  });

  it("returns null for invalid prefix format", () => {
    expect(extractTargetFromTo("channel:123")).toBeNull();
  });
});
