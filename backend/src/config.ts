import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const BACKEND_DIR = path.resolve(__dirname, "..");

const envFile = path.join(BACKEND_DIR, ".env");
if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile });
}

function detectServerless(): boolean {
  if (
    process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
  ) {
    return true;
  }
  try {
    fs.accessSync(BACKEND_DIR, fs.constants.W_OK);
    return false;
  } catch {
    return true;
  }
}

export const IS_SERVERLESS = detectServerless();
const TMP_DIR = os.tmpdir();

export const DEFAULT_DB_PATH = IS_SERVERLESS
  ? path.join(TMP_DIR, "electrodesk.sqlite")
  : path.join(BACKEND_DIR, "electrodesk.sqlite");

export const DEFAULT_UPLOAD_DIR = IS_SERVERLESS
  ? path.join(TMP_DIR, "electrodesk_uploads")
  : path.join(BACKEND_DIR, "storage", "uploads");

export interface AppConfig {
  appName: string;
  appTagline: string;
  environment: string;
  port: number;
  databaseUrl: string;
  secretKey: string;
  accessTokenExpiresIn: string;
  corsOrigins: string[];
  uploadDir: string;
  maxUploadSizeMb: number;
  maxUploadBytes: number;
  rateLimitDefaultWindowMs: number;
  rateLimitDefaultMax: number;
  rateLimitAuthMax: number;
  llmProvider: string;
  openaiApiKey: string;
  openaiModel: string;
  openaiEmbeddingModel: string;
  geminiApiKey: string;
  geminiModel: string;
  anthropicApiKey: string;
  anthropicModel: string;
  mouserApiKey: string;
  digikeyClientId: string;
  digikeyClientSecret: string;
  nexarClientId: string;
  nexarClientSecret: string;
  element14ApiKey: string;
}

export function getConfig(): AppConfig {
  const maxMb = Number(process.env.MAX_UPLOAD_SIZE_MB || "25");
  const corsRaw =
    process.env.CORS_ORIGINS ||
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000";

  return {
    appName: "ElectroDesk",
    appTagline: "Your Intelligent Electronics Engineering Workspace",
    environment: process.env.ENVIRONMENT || process.env.NODE_ENV || "development",
    port: Number(process.env.PORT || "8000"),
    databaseUrl: process.env.DATABASE_URL || `sqlite://${DEFAULT_DB_PATH}`,
    secretKey:
      process.env.SECRET_KEY ||
      "electrodesk-dev-secret-change-in-production-min-32-chars",
    accessTokenExpiresIn: "7d",
    corsOrigins: corsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    uploadDir: process.env.UPLOAD_DIR || DEFAULT_UPLOAD_DIR,
    maxUploadSizeMb: maxMb,
    maxUploadBytes: maxMb * 1024 * 1024,
    rateLimitDefaultWindowMs: 60 * 1000,
    rateLimitDefaultMax: Number(process.env.RATE_LIMIT_DEFAULT_MAX || "240"),
    rateLimitAuthMax: Number(process.env.RATE_LIMIT_AUTH_MAX || "30"),
    llmProvider: process.env.LLM_PROVIDER || "auto",
    openaiApiKey: process.env.OPENAI_API_KEY || "",
    openaiModel: process.env.OPENAI_MODEL || "gpt-4o-mini",
    openaiEmbeddingModel:
      process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
    geminiApiKey: process.env.GEMINI_API_KEY || "",
    geminiModel: process.env.GEMINI_MODEL || "gemini-2.0-flash",
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || "",
    anthropicModel: process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-20241022",
    mouserApiKey: process.env.MOUSER_API_KEY || "",
    digikeyClientId: process.env.DIGIKEY_CLIENT_ID || "",
    digikeyClientSecret: process.env.DIGIKEY_CLIENT_SECRET || "",
    nexarClientId: process.env.NEXAR_CLIENT_ID || "",
    nexarClientSecret: process.env.NEXAR_CLIENT_SECRET || "",
    element14ApiKey: process.env.ELEMENT14_API_KEY || "",
  };
}

export function ensureUploadDir(subDir?: string): string {
  const cfg = getConfig();
  let baseDir = cfg.uploadDir;
  if (IS_SERVERLESS && !path.isAbsolute(baseDir)) {
    baseDir = path.join(TMP_DIR, baseDir);
  }
  const target = subDir ? path.join(baseDir, subDir) : baseDir;
  fs.mkdirSync(target, { recursive: true });
  return target;
}
