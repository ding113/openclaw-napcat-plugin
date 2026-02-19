import { describe, it, expect } from "vitest";
import { stripMarkdown } from "../markdown.js";

describe("stripMarkdown", () => {
  it("returns empty string for empty input", () => {
    expect(stripMarkdown("")).toBe("");
  });

  it("preserves plain text unchanged", () => {
    expect(stripMarkdown("hello world")).toBe("hello world");
  });

  it("strips bold with **", () => {
    expect(stripMarkdown("this is **bold** text")).toBe("this is bold text");
  });

  it("strips bold with __", () => {
    expect(stripMarkdown("this is __bold__ text")).toBe("this is bold text");
  });

  it("strips italic with *", () => {
    expect(stripMarkdown("this is *italic* text")).toBe("this is italic text");
  });

  it("strips italic with _", () => {
    expect(stripMarkdown("this is _italic_ text")).toBe("this is italic text");
  });

  it("strips inline code", () => {
    expect(stripMarkdown("use `console.log` here")).toBe(
      "use console.log here",
    );
  });

  it("strips fenced code blocks without language tag", () => {
    const input = "before\n```\nconst x = 1;\n```\nafter";
    expect(stripMarkdown(input)).toBe("before\nconst x = 1;\nafter");
  });

  it("strips fenced code blocks with language tag", () => {
    const input = "before\n```typescript\nconst x = 1;\n```\nafter";
    expect(stripMarkdown(input)).toBe("before\nconst x = 1;\nafter");
  });

  it("strips links, keeping text", () => {
    expect(stripMarkdown("click [here](https://example.com) now")).toBe(
      "click here now",
    );
  });

  it("strips images, keeping alt text", () => {
    expect(stripMarkdown("see ![logo](https://img.png) above")).toBe(
      "see logo above",
    );
  });

  it("strips h1 heading", () => {
    expect(stripMarkdown("# Heading 1")).toBe("Heading 1");
  });

  it("strips h2 through h6 headings", () => {
    expect(stripMarkdown("## Heading 2")).toBe("Heading 2");
    expect(stripMarkdown("### Heading 3")).toBe("Heading 3");
    expect(stripMarkdown("#### Heading 4")).toBe("Heading 4");
    expect(stripMarkdown("##### Heading 5")).toBe("Heading 5");
    expect(stripMarkdown("###### Heading 6")).toBe("Heading 6");
  });

  it("strips blockquote prefix", () => {
    expect(stripMarkdown("> quoted text")).toBe("quoted text");
  });

  it("strips nested blockquotes", () => {
    expect(stripMarkdown(">> deeply quoted")).toBe("deeply quoted");
  });

  it("strips unordered list bullet with -", () => {
    expect(stripMarkdown("- item one")).toBe("item one");
  });

  it("strips unordered list bullet with *", () => {
    expect(stripMarkdown("* item two")).toBe("item two");
  });

  it("strips ordered list numbers", () => {
    expect(stripMarkdown("1. first")).toBe("first");
    expect(stripMarkdown("23. twenty-third")).toBe("twenty-third");
  });

  it("strips horizontal rules (--- *** ___)", () => {
    expect(stripMarkdown("above\n---\nbelow")).toBe("above\nbelow");
    expect(stripMarkdown("above\n***\nbelow")).toBe("above\nbelow");
    expect(stripMarkdown("above\n___\nbelow")).toBe("above\nbelow");
  });

  it("handles nested formatting", () => {
    expect(stripMarkdown("**bold *italic***")).toBe("bold italic");
  });

  it("handles multiline input preserving structure", () => {
    const input = [
      "# Title",
      "",
      "Some **bold** and *italic* text.",
      "",
      "> A quote",
      "",
      "- item a",
      "- item b",
    ].join("\n");

    const expected = [
      "Title",
      "",
      "Some bold and italic text.",
      "",
      "A quote",
      "",
      "item a",
      "item b",
    ].join("\n");

    expect(stripMarkdown(input)).toBe(expected);
  });

  it("does not break plain URLs", () => {
    expect(stripMarkdown("visit https://example.com today")).toBe(
      "visit https://example.com today",
    );
  });

  it("handles code block with formatting inside (no stripping)", () => {
    const input = "```\n**not bold** _not italic_\n```";
    expect(stripMarkdown(input)).toBe("**not bold** _not italic_");
  });
});
