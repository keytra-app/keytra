import { describe, expect, it } from "vitest";
import { parseReleaseNotes } from "./release-notes";

describe("parseReleaseNotes", () => {
  it("turns Markdown into plain lines", () => {
    const markdown =
      "<!-- hidden -->\r\n## **Added**\r\n\r\n- [Docs](https://x.test) for `push`\r\n```bash\r\nDone\r\n```";
    expect(parseReleaseNotes(markdown)).toEqual([
      { kind: "heading", text: "Added" },
      { kind: "item", text: "Docs for push" },
      { kind: "text", text: "Done" },
    ]);
  });
});
