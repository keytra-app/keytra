import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Vault for third-party API keys (BYOK). Stored format: v1:<iv b64>:<tag b64>:<cipher b64>
const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const MIN_SECRET_LENGTH = 16;

export const ENCRYPTION_NOT_CONFIGURED =
  "Verschlüsselung nicht konfiguriert: ENCRYPTION_KEY oder AUTH_SECRET (mind. 16 Zeichen) setzen.";

function readMasterSecret(): string | null {
  const secret = process.env.ENCRYPTION_KEY || process.env.AUTH_SECRET || "";
  return secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

function masterKey(): Buffer {
  const secret = readMasterSecret();
  if (!secret) throw new Error(ENCRYPTION_NOT_CONFIGURED);
  return createHash("sha256").update(secret).digest();
}

export function isEncryptionConfigured(): boolean {
  return readMasterSecret() !== null;
}

export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), iv, { authTagLength: TAG_BYTES });
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), encrypted].map((p) => p.toString("base64"));
  return [VERSION, ...parts].join(":");
}

export function decryptSecret(payload: string): string {
  const [version, ivB64, tagB64, cipherB64, ...rest] = payload.split(":");
  if (version !== VERSION || !ivB64 || !tagB64 || cipherB64 === undefined || rest.length > 0) {
    throw new Error("Ungültiges Format des verschlüsselten Secrets.");
  }
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error("Ungültiges Format des verschlüsselten Secrets.");
  }
  const decipher = createDecipheriv("aes-256-gcm", masterKey(), iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([
      decipher.update(Buffer.from(cipherB64, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error(
      "Secret konnte nicht entschlüsselt werden (manipuliert oder falscher ENCRYPTION_KEY/AUTH_SECRET).",
    );
  }
}

/** Safe preview for UI/logs, e.g. "sk-••••9f2a". Never shows more than 3 + 4 characters. */
export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length < 12) return "••••";
  const prefix = /^[A-Za-z]{2,4}[-_]/.exec(trimmed)?.[0] ?? "";
  return `${prefix.slice(0, 3)}••••${trimmed.slice(-4)}`;
}
