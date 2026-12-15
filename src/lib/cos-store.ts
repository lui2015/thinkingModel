import COS from "cos-nodejs-sdk-v5";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";

const BUCKET = process.env.COS_BUCKET || "lyman-1258661753";
const REGION = process.env.COS_REGION || "ap-guangzhou";
const ROOT_PREFIX = "thinkingmodel";
const PREFIX = process.env.LEARN_COS_PREFIX || `${ROOT_PREFIX}/learn`;
const STATE_KEY = `${PREFIX}/people.json`;
export const LEARN_HTML_PREFIX = `${PREFIX}/htmls/`;
export const LEARN_PUBLIC_ORIGIN = `https://${BUCKET}.cos.${REGION}.myqcloud.com`;

export const COMMUNICATION_PREFIX = process.env.COMMUNICATION_COS_PREFIX || `${ROOT_PREFIX}/communication`;
const COMMUNICATION_STATE_KEY = `${COMMUNICATION_PREFIX}/documents.json`;
export const COMMUNICATION_HTML_PREFIX = `${COMMUNICATION_PREFIX}/htmls/`;

let cosClient: COS | null = null;

function client(): COS {
  const SecretId = process.env.COS_SECRET_ID;
  const SecretKey = process.env.COS_SECRET_KEY;
  if (!SecretId || !SecretKey) throw new Error("COS credentials are not configured");
  if (!cosClient) cosClient = new COS({ SecretId, SecretKey });
  return cosClient;
}

type PutParams = Parameters<COS["putObject"]>[0];
type GetParams = Parameters<COS["getObject"]>[0];
type DeleteParams = Parameters<COS["deleteObject"]>[0];

export function publicUrl(key: string) {
  return `${LEARN_PUBLIC_ORIGIN}/${key}`;
}

async function put(
  key: string,
  body: Buffer | string,
  contentType: string,
  acl: "public-read" | "private",
  contentDisposition?: string,
) {
  const c = client();
  const putObject = promisify(c.putObject.bind(c)) as (params: PutParams) => Promise<unknown>;
  await putObject({
    Bucket: BUCKET,
    Region: REGION,
    Key: key,
    Body: body,
    ContentType: contentType,
    ACL: acl,
    ...(contentDisposition ? { ContentDisposition: contentDisposition } : {}),
  });
}

async function get(key: string): Promise<Buffer | string> {
  const c = client();
  const getObject = promisify(c.getObject.bind(c)) as (params: GetParams) => Promise<{ Body?: Buffer | string }>;
  const result = await getObject({ Bucket: BUCKET, Region: REGION, Key: key });
  return result.Body || "";
}

export async function readLearnHtml(key: string): Promise<string> {
  if (!key.startsWith(LEARN_HTML_PREFIX) || key.includes("..")) {
    throw new Error("invalid html key");
  }
  return (await get(key)).toString("utf8");
}

export async function readLearnState(): Promise<unknown[]> {
  try {
    const raw = await get(STATE_KEY);
    const parsed: unknown = JSON.parse(raw.toString("utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    const cosError = error as { code?: string; statusCode?: number };
    if (cosError?.code === "NoSuchKey" || cosError?.statusCode === 404) return [];
    throw error;
  }
}

export async function writeLearnState(people: unknown[]): Promise<void> {
  await put(STATE_KEY, JSON.stringify(people), "application/json; charset=utf-8", "private");
}

export type LearnUploadKind = "avatar" | "html";

export async function uploadLearnFile(kind: LearnUploadKind, data: Buffer, contentType: string) {
  const ext = kind === "avatar" ? "webp" : "html";
  const id = randomUUID().replace(/-/g, "").slice(0, 16);
  const key = `${PREFIX}/${kind}s/${id}.${ext}`;
  await put(key, data, contentType, "public-read", "inline");
  return { key, url: publicUrl(key) };
}

export async function readCommunicationHtml(key: string): Promise<string> {
  if (!key.startsWith(COMMUNICATION_HTML_PREFIX) || key.includes("..")) {
    throw new Error("invalid html key");
  }
  return (await get(key)).toString("utf8");
}

export type CommunicationState = {
  documents: unknown[];
  categories: string[];
};

export function normalizeCategories(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const name = item.trim();
    if (!name || name === "未分类" || seen.has(name)) continue;
    seen.add(name);
  }
  return [...seen];
}

export function categoriesFromDocuments(documents: unknown[]): string[] {
  const names: unknown[] = [];
  for (const item of documents) {
    if (item && typeof item === "object") {
      names.push((item as { category?: unknown }).category);
    }
  }
  return normalizeCategories(names);
}

export async function readCommunicationState(): Promise<CommunicationState> {
  try {
    const raw = await get(COMMUNICATION_STATE_KEY);
    const parsed: unknown = JSON.parse(raw.toString("utf8"));
    if (Array.isArray(parsed)) {
      return { documents: parsed, categories: categoriesFromDocuments(parsed) };
    }
    if (parsed && typeof parsed === "object") {
      const state = parsed as { documents?: unknown; categories?: unknown };
      const documents = Array.isArray(state.documents) ? state.documents : [];
      const categories = normalizeCategories(state.categories);
      return {
        documents,
        categories: categories.length ? categories : categoriesFromDocuments(documents),
      };
    }
    return { documents: [], categories: [] };
  } catch (error) {
    const cosError = error as { code?: string; statusCode?: number };
    if (cosError?.code === "NoSuchKey" || cosError?.statusCode === 404) {
      return { documents: [], categories: [] };
    }
    throw error;
  }
}

export async function writeCommunicationState(documents: unknown[], categories: string[]): Promise<void> {
  const state: CommunicationState = { documents, categories: normalizeCategories(categories) };
  await put(COMMUNICATION_STATE_KEY, JSON.stringify(state), "application/json; charset=utf-8", "private");
}

export async function uploadCommunicationHtml(data: Buffer, contentType: string) {
  const id = randomUUID().replace(/-/g, "").slice(0, 16);
  const key = `${COMMUNICATION_HTML_PREFIX}${id}.html`;
  await put(key, data, contentType, "public-read", "inline");
  return { key, url: publicUrl(key) };
}

export async function deleteCommunicationHtml(key: string): Promise<void> {
  if (!key.startsWith(COMMUNICATION_HTML_PREFIX) || key.includes("..")) {
    throw new Error("invalid html key");
  }
  const c = client();
  const deleteObject = promisify(c.deleteObject.bind(c)) as (params: DeleteParams) => Promise<unknown>;
  await deleteObject({ Bucket: BUCKET, Region: REGION, Key: key });
}
