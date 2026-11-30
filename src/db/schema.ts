import { relations, sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => timestamptz("created_at").notNull().defaultNow();

export const userRole = pgEnum("user_role", ["admin", "translator"]);
export const translatorAccess = pgEnum("translator_access", ["all", "selected"]);
export const translationStatus = pgEnum("translation_status", ["translated", "outdated"]);
export const translationProviderType = pgEnum("translation_provider_type", [
  "openai_compatible",
  "anthropic",
  "gemini",
  "deepl",
]);

// Emails are stored lowercased by the app; uniqueness is case-sensitive at DB level.
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("translator"),
  // Base64 PNG/WebP, validated by @/lib/avatars; kept in Postgres so no extra volume is needed.
  avatarData: text("avatar_data"),
  avatarMime: text("avatar_mime"),
  avatarUpdatedAt: timestamptz("avatar_updated_at"),
  createdAt: createdAt(),
});

// id is the SHA-256 hash of the session token; the raw token only lives in the cookie.
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamptz("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

export const invites = pgTable(
  "invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull().unique(),
    role: userRole("role").notNull().default("translator"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamptz("expires_at").notNull(),
    usedAt: timestamptz("used_at"),
    createdAt: createdAt(),
  },
  (t) => [index("invites_created_by_idx").on(t.createdBy)],
);

// Admin-issued, single-use password reset links (no SMTP). Same token scheme as invites.
export const passwordResets = pgTable(
  "password_resets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamptz("expires_at").notNull(),
    usedAt: timestamptz("used_at"),
    createdAt: createdAt(),
  },
  (t) => [index("password_resets_user_id_idx").on(t.userId)],
);

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  sourceLocale: text("source_locale").notNull(),
  translatorAccess: translatorAccess("translator_access").notNull().default("all"),
  // Project-wide tone/context for LLM translation, e.g. "Informal German du, keep brand names".
  translationContext: text("translation_context"),
  // Optional: POSTed (debounced) after translations change, e.g. to trigger a CI pull.
  webhookUrl: text("webhook_url"),
  avatarData: text("avatar_data"),
  avatarMime: text("avatar_mime"),
  // Preset key from AVATAR_COLORS for the monogram fallback.
  avatarColor: text("avatar_color"),
  avatarUpdatedAt: timestamptz("avatar_updated_at"),
  createdAt: createdAt(),
});

export const projectMembers = pgTable(
  "project_members",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.userId] }),
    index("project_members_user_id_idx").on(t.userId),
  ],
);

export const projectLocales = pgTable(
  "project_locales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique("project_locales_project_code_uq").on(t.projectId, t.code)],
);

export const translationKeys = pgTable(
  "translation_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    namespace: text("namespace").notNull().default("default"),
    key: text("key").notNull(),
    description: text("description"),
    sourceValue: text("source_value").notNull(),
    // Hex SHA-256 of sourceValue; a change marks existing translations as outdated.
    sourceHash: text("source_hash").notNull(),
    createdAt: createdAt(),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [unique("translation_keys_project_ns_key_uq").on(t.projectId, t.namespace, t.key)],
);

export const translations = pgTable(
  "translations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    keyId: uuid("key_id")
      .notNull()
      .references(() => translationKeys.id, { onDelete: "cascade" }),
    localeId: uuid("locale_id")
      .notNull()
      .references(() => projectLocales.id, { onDelete: "cascade" }),
    value: text("value").notNull(),
    status: translationStatus("status").notNull().default("translated"),
    // True only while the value is untouched machine output; any manual save resets it.
    isMachineTranslated: boolean("is_machine_translated").notNull().default(false),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique("translations_key_locale_uq").on(t.keyId, t.localeId),
    index("translations_locale_id_idx").on(t.localeId),
  ],
);

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    lastUsedAt: timestamptz("last_used_at"),
    createdAt: createdAt(),
  },
  (t) => [index("api_keys_project_id_idx").on(t.projectId)],
);

// BYOK machine translation. encryptedApiKey uses the v1 AES-256-GCM format from @/lib/crypto;
// it is nullable for keyless endpoints such as a local Ollama.
export const translationProviders = pgTable(
  "translation_providers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    type: translationProviderType("type").notNull(),
    baseUrl: text("base_url"),
    model: text("model"),
    encryptedApiKey: text("encrypted_api_key"),
    keyMask: text("key_mask"),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  // At most one default provider.
  (t) => [
    uniqueIndex("translation_providers_default_uq")
      .on(t.isDefault)
      .where(sql`${t.isDefault}`),
  ],
);

export const revisionEntity = pgEnum("revision_entity", ["key", "translation"]);
export const revisionAction = pgEnum("revision_action", ["create", "update", "delete", "restore"]);
export const revisionSource = pgEnum("revision_source", [
  "editor",
  "import",
  "api",
  "ai",
  "bulk",
  "rollback",
]);

export type KeyState = { sourceText: string; description: string | null };
export type TranslationState = {
  value: string;
  status: (typeof translationStatus.enumValues)[number];
  isMachineTranslated: boolean;
};
export type RevisionState = KeyState | TranslationState;

// Append-only change log, kept forever. Rows are identified by namespace/keyName/locale, so they
// outlive deleted keys; `id` is the order of writes, which are serialized per project.
export const revisions = pgTable(
  "revisions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    batchId: uuid("batch_id").notNull(),
    entityType: revisionEntity("entity_type").notNull(),
    // No FK: must survive the key's deletion so a rollback can restore it under the same id.
    keyId: uuid("key_id"),
    namespace: text("namespace").notNull(),
    keyName: text("key_name").notNull(),
    // Locale code; null for source key changes.
    locale: text("locale"),
    action: revisionAction("action").notNull(),
    beforeState: jsonb("before_state").$type<RevisionState>(),
    afterState: jsonb("after_state").$type<RevisionState>(),
    source: revisionSource("source").notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorLabel: text("actor_label").notNull(),
    // Millisecond precision so JS Dates round-trip exactly; clock_timestamp() keeps the
    // write order inside long transactions (now() would be the transaction start).
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 })
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (t) => [
    index("revisions_project_created_idx").on(t.projectId, t.createdAt.desc()),
    index("revisions_project_key_created_idx").on(
      t.projectId,
      t.namespace,
      t.keyName,
      t.createdAt.desc(),
    ),
    index("revisions_batch_idx").on(t.batchId),
  ],
);

// Relations (for db.query.* relational queries)

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  invites: many(invites),
  passwordResets: many(passwordResets),
  memberships: many(projectMembers),
  translations: many(translations),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const invitesRelations = relations(invites, ({ one }) => ({
  creator: one(users, { fields: [invites.createdBy], references: [users.id] }),
}));

export const passwordResetsRelations = relations(passwordResets, ({ one }) => ({
  user: one(users, { fields: [passwordResets.userId], references: [users.id] }),
}));

export const projectsRelations = relations(projects, ({ many }) => ({
  members: many(projectMembers),
  locales: many(projectLocales),
  keys: many(translationKeys),
  apiKeys: many(apiKeys),
}));

export const projectMembersRelations = relations(projectMembers, ({ one }) => ({
  project: one(projects, { fields: [projectMembers.projectId], references: [projects.id] }),
  user: one(users, { fields: [projectMembers.userId], references: [users.id] }),
}));

export const projectLocalesRelations = relations(projectLocales, ({ one, many }) => ({
  project: one(projects, { fields: [projectLocales.projectId], references: [projects.id] }),
  translations: many(translations),
}));

export const translationKeysRelations = relations(translationKeys, ({ one, many }) => ({
  project: one(projects, { fields: [translationKeys.projectId], references: [projects.id] }),
  translations: many(translations),
}));

export const translationsRelations = relations(translations, ({ one }) => ({
  key: one(translationKeys, { fields: [translations.keyId], references: [translationKeys.id] }),
  locale: one(projectLocales, { fields: [translations.localeId], references: [projectLocales.id] }),
  updatedByUser: one(users, { fields: [translations.updatedBy], references: [users.id] }),
}));

export const apiKeysRelations = relations(apiKeys, ({ one }) => ({
  project: one(projects, { fields: [apiKeys.projectId], references: [projects.id] }),
}));
