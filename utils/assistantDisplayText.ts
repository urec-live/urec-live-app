/** Internal evidence stays in the API response, outside the user-facing answer. */
export function assistantDisplayText(content: string): string {
  const internalIds = new Set<string>();
  const withoutFooters = content.replace(/^\[(\d+)\] [^\n]* \(checked [^)]*\)\s*$/gm, (_line, id: string) => {
    internalIds.add(id);
    return "";
  });
  return withoutFooters
    .replace(/[ \t]*\[(\d+)(?:\.\d+)+\](?!\()/g, "")
    .replace(/[ \t]*\[(\d+)\]/g, (citation, id: string) => internalIds.has(id) ? "" : citation)
    .replace(/[ \t]*\(available\)/gi, "")
    .trim();
}
