import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkForUpdate, getCurrentVersion, isNewerVersion } from "./version";
import pkg from "../../package.json";

const release = {
  tag_name: "1.1.0",
  html_url: "https://github.com/keytra-app/keytra/releases/tag/1.1.0",
  body: "- Fix",
  published_at: "2026-11-28T10:00:00Z",
  draft: false,
  prerelease: false,
};

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  delete (globalThis as { keytraUpdateCache?: unknown }).keytraUpdateCache;
  fetchMock.mockReset().mockImplementation(async () => Response.json(release));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("APP_VERSION", "1.0.0");
  vi.stubEnv("DISABLE_UPDATE_CHECK", "");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("getCurrentVersion", () => {
  it("returns plain SemVer, strips a legacy v prefix and falls back to package.json", () => {
    expect(getCurrentVersion()).toBe("1.0.0");
    vi.stubEnv("APP_VERSION", "v1.0.0");
    expect(getCurrentVersion()).toBe("1.0.0");
    vi.stubEnv("APP_VERSION", "");
    expect(getCurrentVersion()).toBe(pkg.version);
  });
});

describe("isNewerVersion", () => {
  it.each([
    ["0.2.0", "0.2.1"],
    ["0.2.0", "0.3.0"],
    ["0.9.9", "1.0.0"],
    ["0.9.0", "0.10.0"],
    ["v0.2.0", "v0.3.0"],
    ["1.0.0", "v1.0.1"],
    ["1.0.0-rc.1", "1.0.0"],
  ])("%s < %s", (current, latest) => {
    expect(isNewerVersion(current, latest)).toBe(true);
  });

  it.each([
    ["0.2.0", "0.2.0"],
    ["v0.2.0", "0.2.0"],
    ["0.3.0", "0.2.9"],
    ["1.0.0", "1.0.0-rc.1"],
    ["dev", "9.9.9"],
    ["sha-1a2b3c4", "9.9.9"],
    ["0.2.0", "nightly"],
  ])("no update from %s to %s", (current, latest) => {
    expect(isNewerVersion(current, latest)).toBe(false);
  });
});

describe("checkForUpdate", () => {
  it("reports a newer release", async () => {
    expect(await checkForUpdate()).toEqual({
      status: "ok",
      currentVersion: "1.0.0",
      latestVersion: "1.1.0",
      updateAvailable: true,
      releaseUrl: release.html_url,
      releaseNotes: release.body,
      publishedAt: release.published_at,
    });
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ "User-Agent": "keytra/1.0.0" });
  });

  it("accepts a legacy v-prefixed release tag and reports it without the prefix", async () => {
    fetchMock.mockImplementationOnce(async () => Response.json({ ...release, tag_name: "v1.1.0" }));
    expect(await checkForUpdate()).toMatchObject({ latestVersion: "1.1.0", updateAvailable: true });
  });

  it("caches for six hours unless forced", async () => {
    vi.useFakeTimers();
    await checkForUpdate();
    await checkForUpdate();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await checkForUpdate({ forceRefresh: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(6 * 60 * 60 * 1000);
    await checkForUpdate();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does nothing when disabled", async () => {
    vi.stubEnv("DISABLE_UPDATE_CHECK", "true");
    expect(await checkForUpdate({ forceRefresh: true })).toEqual({
      status: "disabled",
      currentVersion: "1.0.0",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails silently on timeout and retries after five minutes", async () => {
    vi.useFakeTimers();
    fetchMock.mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"));
    const failed = { status: "error", currentVersion: "1.0.0" };
    expect(await checkForUpdate()).toEqual(failed);
    expect(await checkForUpdate()).toEqual(failed);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5 * 60 * 1000);
    expect((await checkForUpdate()).status).toBe("ok");
  });

  it.each([
    ["rate limit", () => new Response("{}", { status: 403 })],
    ["invalid JSON", () => new Response("<html>")],
    ["null body", () => Response.json(null)],
    ["draft", () => Response.json({ ...release, draft: true })],
    ["pre-release", () => Response.json({ ...release, prerelease: true })],
    ["foreign URL", () => Response.json({ ...release, html_url: "javascript:alert(1)" })],
  ])("returns error on %s", async (_name, response) => {
    fetchMock.mockImplementationOnce(async () => response());
    expect((await checkForUpdate()).status).toBe("error");
  });
});
