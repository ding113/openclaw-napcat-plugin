import { describe, it, expect } from "vitest";
import { NapcatConfigSchema } from "../config-schema.js";
import type { NapcatConfig } from "../types.js";
import {
  isGroupAllowed,
  isUserAllowed,
  isAdmin,
  shouldProcessGroupMessage,
  shouldProcessPrivateMessage,
} from "../policy.js";

const makeConfig = (o: Record<string, unknown> = {}): NapcatConfig =>
  NapcatConfigSchema.parse(o) as NapcatConfig;

describe("isGroupAllowed", () => {
  it("allows all groups when allowGroups is empty", () => {
    const config = makeConfig();
    expect(isGroupAllowed("12345", config)).toBe(true);
    expect(isGroupAllowed("99999", config)).toBe(true);
  });

  it("allows only listed groups when allowGroups is non-empty", () => {
    const config = makeConfig({ allowGroups: ["111", "222"] });
    expect(isGroupAllowed("111", config)).toBe(true);
    expect(isGroupAllowed("222", config)).toBe(true);
    expect(isGroupAllowed("333", config)).toBe(false);
  });

  it("requires exact match", () => {
    const config = makeConfig({ allowGroups: ["111"] });
    expect(isGroupAllowed("1110", config)).toBe(false);
    expect(isGroupAllowed("11", config)).toBe(false);
    expect(isGroupAllowed(" 111", config)).toBe(false);
  });
});

describe("isUserAllowed", () => {
  it("allows all users when allowUsers is empty", () => {
    const config = makeConfig();
    expect(isUserAllowed("u1", config)).toBe(true);
    expect(isUserAllowed("u2", config)).toBe(true);
  });

  it("allows only listed users when allowUsers is non-empty", () => {
    const config = makeConfig({ allowUsers: ["u1", "u2"] });
    expect(isUserAllowed("u1", config)).toBe(true);
    expect(isUserAllowed("u3", config)).toBe(false);
  });
});

describe("isAdmin", () => {
  it("returns true when userId is in adminUsers", () => {
    const config = makeConfig({ adminUsers: ["admin1"] });
    expect(isAdmin("admin1", config)).toBe(true);
  });

  it("returns false when userId is not in adminUsers", () => {
    const config = makeConfig({ adminUsers: ["admin1"] });
    expect(isAdmin("nobody", config)).toBe(false);
  });

  it("returns false when adminUsers is empty", () => {
    const config = makeConfig();
    expect(isAdmin("anyone", config)).toBe(false);
  });
});

describe("shouldProcessGroupMessage", () => {
  it("returns false when group is not allowed", () => {
    const config = makeConfig({ allowGroups: ["111"] });
    const ctx = {
      groupId: "999",
      userId: "u1",
      isMentioned: true,
      isKeywordTriggered: true,
    };
    expect(shouldProcessGroupMessage(ctx, config)).toBe(false);
  });

  it("returns true when mentioned and requireMention is true", () => {
    const config = makeConfig({ requireMention: true });
    const ctx = {
      groupId: "111",
      userId: "u1",
      isMentioned: true,
      isKeywordTriggered: false,
    };
    expect(shouldProcessGroupMessage(ctx, config)).toBe(true);
  });

  it("returns true when keyword triggered and requireMention is true", () => {
    const config = makeConfig({ requireMention: true });
    const ctx = {
      groupId: "111",
      userId: "u1",
      isMentioned: false,
      isKeywordTriggered: true,
    };
    expect(shouldProcessGroupMessage(ctx, config)).toBe(true);
  });

  it("returns true when user is admin and requireMention is true", () => {
    const config = makeConfig({
      requireMention: true,
      adminUsers: ["admin1"],
    });
    const ctx = {
      groupId: "111",
      userId: "admin1",
      isMentioned: false,
      isKeywordTriggered: false,
    };
    expect(shouldProcessGroupMessage(ctx, config)).toBe(true);
  });

  it("returns false when not mentioned, not keyword, not admin, and requireMention is true", () => {
    const config = makeConfig({ requireMention: true });
    const ctx = {
      groupId: "111",
      userId: "u1",
      isMentioned: false,
      isKeywordTriggered: false,
    };
    expect(shouldProcessGroupMessage(ctx, config)).toBe(false);
  });

  it("returns true when requireMention is false regardless of mention/keyword", () => {
    const config = makeConfig({ requireMention: false });
    const ctx = {
      groupId: "111",
      userId: "u1",
      isMentioned: false,
      isKeywordTriggered: false,
    };
    expect(shouldProcessGroupMessage(ctx, config)).toBe(true);
  });
});

describe("shouldProcessPrivateMessage", () => {
  it("returns true when user is allowed", () => {
    const config = makeConfig({ allowUsers: ["u1"] });
    expect(shouldProcessPrivateMessage({ userId: "u1" }, config)).toBe(true);
  });

  it("returns false when user is not allowed", () => {
    const config = makeConfig({ allowUsers: ["u1"] });
    expect(shouldProcessPrivateMessage({ userId: "u2" }, config)).toBe(false);
  });

  it("returns true when allowUsers is empty (allow all)", () => {
    const config = makeConfig();
    expect(shouldProcessPrivateMessage({ userId: "anyone" }, config)).toBe(
      true
    );
  });
});
