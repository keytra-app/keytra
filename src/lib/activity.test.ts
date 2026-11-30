import { describe, expect, it } from "vitest";
import { describeActivity } from "./activity";

const base = {
  source: "editor" as const,
  actorLabel: "luca",
  keyCount: 5,
  locale: "de" as string | null,
  localeCount: 1,
  entry: null,
};

describe("describeActivity", () => {
  it("describes translations and source pushes", () => {
    expect(describeActivity(base)).toBe("luca translated 5 keys in de");
    expect(
      describeActivity({ ...base, source: "api", keyCount: 12, locale: null, localeCount: 0 }),
    ).toBe("CLI push updated 12 source keys");
    expect(describeActivity({ ...base, source: "import", locale: null, localeCount: 3 })).toBe(
      "luca imported 5 keys in 3 languages",
    );
  });

  it("names single source key changes by action", () => {
    const entry = { namespace: "default", keyName: "a", locale: null, action: "create" as const };
    const one = { ...base, keyCount: 1, locale: null, localeCount: 0, entry };
    expect(describeActivity(one)).toBe("luca added 1 source key");
    expect(describeActivity({ ...one, entry: { ...entry, action: "delete" } })).toBe(
      "luca deleted 1 source key",
    );
  });
});
