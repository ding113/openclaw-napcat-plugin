/**
 * Strip markdown formatting from text, returning plain text.
 *
 * Processing order matters: code blocks first (to protect their content),
 * then inline elements, then block-level prefixes.
 */
export function stripMarkdown(text: string): string {
  if (!text) return "";

  // 1. Extract fenced code blocks — preserve content, skip markdown processing inside
  const codeBlocks: string[] = [];
  let result = text.replace(
    /^```[^\n]*\n([\s\S]*?)^```$/gm,
    (_match, content: string) => {
      const idx = codeBlocks.length;
      // Trim trailing newline from content if present
      codeBlocks.push(content.replace(/\n$/, ""));
      return `\x00CB${idx}\x00`;
    },
  );

  // 2. Process line-by-line for block-level elements
  result = result
    .split("\n")
    .map((line) => {
      // Horizontal rules (must check before list bullets since --- could conflict)
      if (/^(?:[-*_]){3,}\s*$/.test(line)) return null;

      // Headings
      line = line.replace(/^#{1,6}\s+/, "");

      // Blockquotes (possibly nested)
      line = line.replace(/^(?:>\s*)+/, "");

      // Unordered list bullets (- or *)
      line = line.replace(/^[\t ]*[-*]\s+/, "");

      // Ordered list numbers
      line = line.replace(/^[\t ]*\d+\.\s+/, "");

      return line;
    })
    .filter((line) => line !== null)
    .join("\n");

  // 3. Inline elements
  // Images: ![alt](url)
  result = result.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");

  // Links: [text](url)
  result = result.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

  // Inline code
  result = result.replace(/`([^`]+)`/g, "$1");

  // Bold: **text** or __text__
  result = result.replace(/\*\*(.+?)\*\*/g, "$1");
  result = result.replace(/__(.+?)__/g, "$1");

  // Italic: *text* or _text_
  result = result.replace(/\*(.+?)\*/g, "$1");
  result = result.replace(/(?<!\w)_(.+?)_(?!\w)/g, "$1");

  // 4. Restore code blocks
  result = result.replace(/\x00CB(\d+)\x00/g, (_match, idx: string) => {
    return codeBlocks[Number(idx)];
  });

  return result;
}
