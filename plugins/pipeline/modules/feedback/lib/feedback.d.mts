// Types for feedback.mjs (pipeline-kit feedback module).
export type FeedbackCategoryId = "bug" | "idea" | "confusing";
export const CATEGORIES: { id: FeedbackCategoryId; label: string; labels: string[] }[];
export const BASE_LABEL: string;
export const DISCUSS_LABEL: string;
export const REVIEW_LABEL: string;
export const MAX_TEXT: number;
export const HOURLY_CAP: number;
export const MAX_IMAGES: number;
export const MAX_IMAGE_BYTES: number;
export const IMAGE_TYPES: string[];
export const SCREENSHOT_PATH: string;

export interface FeedbackContext {
  url?: string;
  viewport?: string;
  userAgent?: string;
  appVersion?: string;
  commit?: string;
}
export interface FeedbackPayload {
  text: string;
  category: FeedbackCategoryId;
  context?: FeedbackContext;
  images?: { imageData: string; mediaType: string }[];
  discuss?: boolean;
  review?: boolean;
}
export interface Queryable {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
}
type Env = Record<string, string | undefined>;

export function isEnabled(env?: Env): boolean;
export function isCategory(v: unknown): v is FeedbackCategoryId;
export function labelsFor(p: { category: string; discuss?: unknown; review?: unknown }): string[];
export function sanitizeContext(v: unknown): FeedbackContext;
export function toIssueTitle(raw: string): string;
export function toIssueMarkdown(raw: string): string;
export function parseImages(raw: unknown): { bytes: Buffer; mediaType: string }[];
export function sign(id: string, n: number, secret: string): string;
export function verify(id: string, n: number, sig: unknown, secret: string | undefined): boolean;
export function screenshotUrl(baseUrl: string, id: string, n: number, secret: string): string;

export function fileFeedback(args: {
  payload: unknown;
  userKey: string;
  reporter?: string;
  db: Queryable;
  baseUrl: string;
  env?: Env;
  fetchImpl?: typeof fetch;
}): Promise<{
  status: number;
  body:
    | { ok: true; url: string; screenshotsFailed: number }
    | { error: "not_configured" | "bad_request" | "rate_limited" | "send_failed"; id?: string };
}>;

export function serveScreenshot(args: {
  id: string;
  n: string | number;
  sig: string | null | undefined;
  db: Queryable;
  env?: Env;
}): Promise<{ status: number; headers?: Record<string, string>; body?: Buffer }>;
