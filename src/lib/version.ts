import pkg from "../../package.json";

const RELEASES_API = "https://api.github.com/repos/keytra-app/keytra/releases/latest";
const REPO_URL = "https://github.com/keytra-app/keytra/";
const TTL_MS = 6 * 60 * 60 * 1000;
// Failures expire sooner, so a short outage or rate limit does not hide updates for hours.
const ERROR_TTL_MS = 5 * 60 * 1000;
const MAX_NOTES_LENGTH = 5000;

export type UpdateStatus =
  | { status: "disabled" | "error"; currentVersion: string }
  | {
      status: "ok";
      currentVersion: string;
      latestVersion: string;
      updateAvailable: boolean;
      releaseUrl: string;
      releaseNotes: string;
      publishedAt: string;
    };

const stripV = (version: string) => version.trim().replace(/^v/i, "");

export function getCurrentVersion(): string {
  return stripV(process.env.APP_VERSION ?? "") || pkg.version;
}

function parseVersion(version: string) {
  const match = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/.exec(stripV(version));
  return match && { core: match.slice(1, 4).map(Number), prerelease: Boolean(match[4]) };
}

/** False for anything that is not SemVer (`dev`, `sha-*`), so dev builds never raise an alarm. */
export function isNewerVersion(current: string, latest: string): boolean {
  const a = parseVersion(current);
  const b = parseVersion(latest);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a.core[i] !== b.core[i]) return b.core[i] > a.core[i];
  }
  // Same core: only the stable release supersedes its own pre-release.
  return a.prerelease && !b.prerelease;
}

async function fetchLatestRelease(currentVersion: string): Promise<UpdateStatus> {
  const failed: UpdateStatus = { status: "error", currentVersion };
  try {
    const response = await fetch(RELEASES_API, {
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": `keytra/${currentVersion}`,
      },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return failed;

    const release = await response.json();
    const { tag_name: tag, html_url: url } = release;
    if (release.draft || release.prerelease) return failed;
    if (typeof tag !== "string" || !parseVersion(tag)) return failed;
    if (typeof url !== "string" || !url.startsWith(REPO_URL)) return failed;

    return {
      status: "ok",
      currentVersion,
      latestVersion: stripV(tag),
      updateAvailable: isNewerVersion(currentVersion, tag),
      releaseUrl: url,
      releaseNotes: String(release.body ?? "").slice(0, MAX_NOTES_LENGTH),
      publishedAt: String(release.published_at ?? ""),
    };
  } catch {
    return failed;
  }
}

type CacheEntry = { result: Promise<UpdateStatus>; expiresAt: number };
// On globalThis: Next may load this module separately for route handlers and Server Components.
const store = globalThis as typeof globalThis & { keytraUpdateCache?: CacheEntry };

/** Never rejects. Concurrent callers share one request. */
export function checkForUpdate({ forceRefresh = false } = {}): Promise<UpdateStatus> {
  const currentVersion = getCurrentVersion();
  if (process.env.DISABLE_UPDATE_CHECK === "true") {
    return Promise.resolve({ status: "disabled", currentVersion });
  }

  const cached = store.keytraUpdateCache;
  if (!forceRefresh && cached && Date.now() < cached.expiresAt) return cached.result;

  const entry: CacheEntry = {
    result: fetchLatestRelease(currentVersion),
    expiresAt: Date.now() + TTL_MS,
  };
  store.keytraUpdateCache = entry;
  void entry.result.then(({ status }) => {
    if (status === "error") entry.expiresAt = Date.now() + ERROR_TTL_MS;
  });
  return entry.result;
}
