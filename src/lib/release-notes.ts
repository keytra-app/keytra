export type NoteLine = { kind: "heading" | "item" | "text"; text: string };

/** Reduces release Markdown to plain-text lines; the UI renders them as text, never as HTML. */
export function parseReleaseNotes(markdown: string): NoteLine[] {
  return markdown
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/\r?\n/)
    .flatMap((raw): NoteLine[] => {
      const line = raw
        .trim()
        // Code fences carry no text of their own.
        .replace(/^```.*$/, "")
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\*\*|__|`/g, "");
      const heading = /^#{1,6}\s+(.*)$/.exec(line);
      if (heading) return [{ kind: "heading", text: heading[1] }];
      const item = /^[-*+]\s+(.*)$/.exec(line);
      if (item) return [{ kind: "item", text: item[1] }];
      return line ? [{ kind: "text", text: line }] : [];
    });
}
