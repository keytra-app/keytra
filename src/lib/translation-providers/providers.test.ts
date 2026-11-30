import { afterEach, describe, expect, it, vi } from "vitest";
import { protectPlaceholders, restorePlaceholders, toDeeplSource, toDeeplTarget } from "./deepl";
import { createTranslationAdapter, entryId } from "./index";
import { parseLlmResult } from "./shared";

vi.mock("@/lib/crypto", () => ({ decryptSecret: (s: string) => s }));

const entries = [
  { namespace: "default", key: "greeting", sourceText: "Hello {name}" },
  { namespace: "default", key: "count", sourceText: "%d items" },
];
const options = { sourceLocale: "en", targetLocale: "de" };

afterEach(() => vi.unstubAllGlobals());

describe("parseLlmResult", () => {
  it("maps ids back and drops translations that lose placeholders", () => {
    const raw = '```json\n{"0": "Hallo {name}", "1": "Elemente"}\n```';
    const result = parseLlmResult(raw, entries);
    expect(result.get(entryId(entries[0]))).toBe("Hallo {name}");
    expect(result.has(entryId(entries[1]))).toBe(false);
  });

  it("throws on non-JSON answers", () => {
    expect(() => parseLlmResult("sorry", entries)).toThrow();
  });
});

describe("DeepL helpers", () => {
  it("protects and restores placeholders and markup", () => {
    const protectedText = protectPlaceholders("Hi {name} & <b>%s</b> 100%%");
    expect(protectedText).toBe("Hi <x>{name}</x> &amp; &lt;b&gt;<x>%s</x>&lt;/b&gt; 100%%");
    expect(restorePlaceholders(protectedText)).toBe("Hi {name} & <b>%s</b> 100%%");
  });

  it("maps locales to DeepL codes", () => {
    expect(toDeeplTarget("de-AT")).toBe("DE");
    expect(toDeeplTarget("en_US")).toBe("EN-US");
    expect(toDeeplTarget("zh-CN")).toBe("ZH-HANS");
    expect(toDeeplSource("pt-BR")).toBe("PT");
  });
});

describe("adapters", () => {
  it("calls an OpenAI-compatible endpoint without auth for keyless Ollama", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      expect(new Headers(init.headers).has("authorization")).toBe(false);
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"0":"Hallo {name}","1":"%d Elemente"}' } }],
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const adapter = createTranslationAdapter({
      type: "openai_compatible",
      baseUrl: "http://localhost:11434/v1/",
      model: "llama3.1",
      apiKey: null,
    });
    const result = await adapter.translateBatch(entries, options);
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:11434/v1/chat/completions");
    expect([...result.values()]).toEqual(["Hallo {name}", "%d Elemente"]);
  });

  it("surfaces HTTP errors without leaking the key", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bad key", { status: 401 })),
    );
    const adapter = createTranslationAdapter({
      type: "deepl",
      baseUrl: null,
      model: null,
      apiKey: "secret-key:fx",
    });
    const error = await adapter.translateBatch(entries, options).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("401");
    expect((error as Error).message).not.toContain("secret-key");
  });

  it("rejects non-http base URLs", () => {
    expect(() =>
      createTranslationAdapter({
        type: "openai_compatible",
        baseUrl: "file:///etc",
        model: null,
        apiKey: null,
      }),
    ).toThrow(/Base URL/);
  });
});
