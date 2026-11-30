"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { isUniqueViolation } from "@/db/errors";
import { apiKeys, projectLocales, projects } from "@/db/schema";
import { type ActionResult, asText } from "@/lib/action-result";
import { generateApiKey } from "@/lib/api/auth";
import { requireAdmin, type TranslatorAccess, UUID_RE } from "@/lib/auth/session";
import { isValidLocaleCode, isValidSlug, resolveLocaleName } from "@/lib/i18n/locales";
import { replaceProjectAccess } from "./access";
import { findProjectById, revalidateProject } from "./lookup";

const PROJECT_NOT_FOUND = { ok: false, error: "Project not found." } as const;
const INVALID_PROJECT_ID = { ok: false, error: "Invalid project ID." } as const;
const INVALID_ID = { ok: false, error: "Invalid ID." } as const;

export async function createProjectAction(input: {
  name: string;
  slug: string;
  description?: string;
  sourceLocale: string;
}): Promise<ActionResult<{ slug: string }>> {
  await requireAdmin();

  const name = asText(input.name).trim();
  const slug = asText(input.slug).trim().toLowerCase();
  const description = asText(input.description).trim() || null;
  const sourceLocale = asText(input.sourceLocale).trim();

  if (!name || name.length > 100) {
    return { ok: false, error: "Project name must be between 1 and 100 characters." };
  }
  if (!isValidSlug(slug)) {
    return {
      ok: false,
      error: "Slug may only contain lowercase letters, numbers and hyphens.",
    };
  }
  if (description && description.length > 500) {
    return { ok: false, error: "Description must be at most 500 characters." };
  }
  if (!isValidLocaleCode(sourceLocale)) {
    return { ok: false, error: "Invalid locale code (e.g. en, de, pt-BR)." };
  }

  try {
    await db.insert(projects).values({ name, slug, description, sourceLocale });
  } catch (e) {
    if (isUniqueViolation(e)) return { ok: false, error: `The slug “${slug}” is already taken.` };
    throw e;
  }

  revalidatePath("/");
  return { ok: true, slug };
}

export async function addLocaleAction(input: {
  projectId: string;
  code: string;
  name?: string;
}): Promise<ActionResult<{ code: string }>> {
  await requireAdmin();

  if (!UUID_RE.test(input.projectId)) return INVALID_PROJECT_ID;

  const code = asText(input.code).trim();
  if (!isValidLocaleCode(code)) {
    return { ok: false, error: "Invalid locale code (e.g. de, fr, pt-BR)." };
  }

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  if (code.toLowerCase() === project.sourceLocale.toLowerCase()) {
    return { ok: false, error: `“${code}” is already this project’s source language.` };
  }

  try {
    await db
      .insert(projectLocales)
      .values({ projectId: project.id, code, name: resolveLocaleName(code, asText(input.name)) });
  } catch (e) {
    if (isUniqueViolation(e)) {
      return { ok: false, error: `The language “${code}” already exists in this project.` };
    }
    throw e;
  }

  revalidateProject(project.slug);
  return { ok: true, code };
}

export async function removeLocaleAction(input: {
  projectId: string;
  localeId: string;
}): Promise<ActionResult> {
  await requireAdmin();

  if (!UUID_RE.test(input.projectId) || !UUID_RE.test(input.localeId)) return INVALID_ID;

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  await db
    .delete(projectLocales)
    .where(
      and(eq(projectLocales.id, input.localeId), eq(projectLocales.projectId, input.projectId)),
    );

  revalidateProject(project.slug);
  return { ok: true };
}

export async function updateProjectAccessAction(input: {
  projectId: string;
  translatorAccess: TranslatorAccess;
  memberIds: string[];
}): Promise<ActionResult> {
  await requireAdmin();

  if (!UUID_RE.test(input.projectId)) return INVALID_PROJECT_ID;
  if (input.translatorAccess !== "all" && input.translatorAccess !== "selected") {
    return { ok: false, error: "Invalid access mode." };
  }

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  if (!Array.isArray(input.memberIds)) return { ok: false, error: "Invalid member list." };
  const memberIds = [
    ...new Set(input.memberIds.filter((id) => typeof id === "string" && UUID_RE.test(id))),
  ];
  await replaceProjectAccess(project.id, input.translatorAccess, memberIds);

  revalidateProject(project.slug);
  return { ok: true };
}

export async function createApiKeyAction(input: {
  projectId: string;
  name: string;
}): Promise<ActionResult<{ key: string; keyPrefix: string; name: string }>> {
  await requireAdmin();

  if (!UUID_RE.test(input.projectId)) return INVALID_PROJECT_ID;

  const name = asText(input.name).trim();
  if (!name || name.length > 80) {
    return { ok: false, error: "Enter a name (1–80 characters) for the API key." };
  }

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  const { key, keyPrefix, keyHash } = generateApiKey();
  await db.insert(apiKeys).values({ projectId: project.id, name, keyPrefix, keyHash });

  revalidatePath(`/projects/${project.slug}`);
  return { ok: true, key, keyPrefix, name };
}

export async function revokeApiKeyAction(input: {
  projectId: string;
  apiKeyId: string;
}): Promise<ActionResult> {
  await requireAdmin();

  if (!UUID_RE.test(input.projectId) || !UUID_RE.test(input.apiKeyId)) return INVALID_ID;

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  await db
    .delete(apiKeys)
    .where(and(eq(apiKeys.id, input.apiKeyId), eq(apiKeys.projectId, input.projectId)));

  revalidatePath(`/projects/${project.slug}`);
  return { ok: true };
}

export async function deleteProjectAction(input: {
  projectId: string;
  confirmSlug: string;
}): Promise<ActionResult> {
  await requireAdmin();

  if (!UUID_RE.test(input.projectId)) return INVALID_PROJECT_ID;

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  if (asText(input.confirmSlug).trim() !== project.slug) {
    return { ok: false, error: `Type “${project.slug}” exactly to confirm.` };
  }

  await db.delete(projects).where(eq(projects.id, project.id));

  revalidatePath("/");
  redirect("/");
}

const MAX_CONTEXT_LENGTH = 2000;

function readWebhookUrl(value: string): string | null | undefined {
  if (!value) return null;
  if (value.length > 2000) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Name, description, LLM context and webhook. The slug stays fixed: CI configs depend on it. */
export async function updateProjectSettingsAction(input: {
  projectId: string;
  name: string;
  description: string;
  translationContext: string;
  webhookUrl: string;
}): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(input.projectId)) return INVALID_PROJECT_ID;

  const name = asText(input.name).trim();
  const description = asText(input.description).trim();
  const translationContext = asText(input.translationContext).trim();
  const webhookUrl = readWebhookUrl(asText(input.webhookUrl).trim());

  if (!name || name.length > 100) {
    return { ok: false, error: "Project name must be between 1 and 100 characters." };
  }
  if (description.length > 500) {
    return { ok: false, error: "Description must be at most 500 characters." };
  }
  if (translationContext.length > MAX_CONTEXT_LENGTH || translationContext.includes("\0")) {
    return { ok: false, error: `Context must be at most ${MAX_CONTEXT_LENGTH} characters.` };
  }
  if (webhookUrl === undefined) {
    return { ok: false, error: "Webhook must be a valid http(s) URL." };
  }

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  await db
    .update(projects)
    .set({
      name,
      description: description || null,
      translationContext: translationContext || null,
      webhookUrl,
    })
    .where(eq(projects.id, project.id));
  revalidateProject(project.slug);
  return { ok: true };
}
