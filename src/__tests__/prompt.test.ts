import { describe, it, expect } from "vitest";
import { buildNapcatAgentPrompt, messageToolHints } from "../prompt.js";

describe("buildNapcatAgentPrompt", () => {
  it("returns a non-empty string", () => {
    const prompt = buildNapcatAgentPrompt();
    expect(prompt.length).toBeGreaterThan(0);
  });

  it("mentions QQ environment", () => {
    const prompt = buildNapcatAgentPrompt();
    expect(prompt).toContain("QQ");
  });

  it("mentions avoiding markdown", () => {
    const prompt = buildNapcatAgentPrompt();
    expect(prompt).toContain("Markdown");
  });

  it("mentions natural conversational Chinese", () => {
    const prompt = buildNapcatAgentPrompt();
    expect(prompt).toContain("口语化");
  });
});

describe("messageToolHints", () => {
  it("mentions group target format", () => {
    const hints = messageToolHints();
    expect(hints.join("\n")).toContain("group:");
  });

  it("mentions user target format", () => {
    const hints = messageToolHints();
    expect(hints.join("\n")).toContain("user:");
  });

  it("mentions avoiding markdown in reply format", () => {
    const hints = messageToolHints();
    expect(hints.join("\n")).toContain("Markdown");
  });
});
