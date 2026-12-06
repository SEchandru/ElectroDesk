import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { getConfig } from "./config.js";
import { queryOne, insert } from "./db/database.js";

export interface WorkspaceUser {
  id: number;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

export interface AuthedRequest extends Request {
  user?: WorkspaceUser;
}

function normalizePasswordInput(password: string): string {
  const buf = Buffer.from(password, "utf-8");
  if (buf.length > 72) {
    return crypto.createHash("sha256").update(buf).digest("hex");
  }
  return password;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(normalizePasswordInput(password), salt);
}

export async function verifyPassword(
  plainPassword: string,
  hashedPassword: string
): Promise<boolean> {
  try {
    return await bcrypt.compare(normalizePasswordInput(plainPassword), hashedPassword);
  } catch {
    return false;
  }
}

export function createAccessToken(userId: number, email: string): string {
  const cfg = getConfig();
  return jwt.sign({ sub: String(userId), email }, cfg.secretKey, {
    expiresIn: cfg.accessTokenExpiresIn as jwt.SignOptions["expiresIn"],
  });
}

function deriveAesKey(): Buffer {
  const cfg = getConfig();
  return crypto.createHash("sha256").update(cfg.secretKey, "utf-8").digest();
}

export function encryptSecret(plaintext: string): string {
  if (!plaintext) return "";
  const key = deriveAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf-8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(ciphertext: string): string {
  if (!ciphertext) return "";
  try {
    if (!ciphertext.startsWith("v1:")) return "";
    const [, ivB64, tagB64, dataB64] = ciphertext.split(":");
    const key = deriveAesKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivB64, "base64")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf-8");
  } catch {
    return "";
  }
}

export async function ensureDefaultWorkspaceUser(): Promise<WorkspaceUser> {
  const existing = await queryOne<WorkspaceUser>(
    "SELECT id, email, full_name, role, is_active, created_at FROM users WHERE email = ?",
    ["workspace@electrodesk.local"]
  );
  if (existing) {
    return { ...existing, is_active: Boolean(existing.is_active) };
  }

  const now = new Date().toISOString();
  const pwHash = await hashPassword("electrodesk-local-workspace");
  const userId = await insert(
    "INSERT INTO users (email, full_name, password_hash, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [
      "workspace@electrodesk.local",
      "Engineering Workspace",
      pwHash,
      "engineer",
      1,
      now,
      now,
    ]
  );

  const defaultDist = JSON.stringify([
    "Mouser India",
    "DigiKey India",
    "element14 India",
    "RS India",
    "Robu.in",
    "ElectronicsComp",
  ]);
  await insert(
    `INSERT INTO user_settings (user_id, theme, unit_system, default_currency, llm_provider, llm_model, llm_api_key_enc, mouser_api_key_enc, digikey_client_id_enc, digikey_client_secret_enc, preferred_distributors, updated_at)
     VALUES (?, 'dark', 'SI', 'INR', 'auto', '', '', '', '', '', ?, ?)`,
    [userId, defaultDist, now]
  );

  return {
    id: userId,
    email: "workspace@electrodesk.local",
    full_name: "Engineering Workspace",
    role: "engineer",
    is_active: true,
    created_at: now,
  };
}

/**
 * Resolves the authenticated user if a valid Bearer JWT is supplied;
 * otherwise automatically resolves the default local/workspace user so the
 * entire application works seamlessly without login.
 */
export async function resolveWorkspaceUser(
  req: AuthedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || "";
    if (authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) {
        try {
          const cfg = getConfig();
          const payload = jwt.verify(token, cfg.secretKey) as { sub?: string };
          if (payload?.sub) {
            const uid = Number(payload.sub);
            const user = await queryOne<WorkspaceUser>(
              "SELECT id, email, full_name, role, is_active, created_at FROM users WHERE id = ? AND is_active = ?",
              [uid, 1]
            );
            if (user) {
              req.user = { ...user, is_active: Boolean(user.is_active) };
              next();
              return;
            }
          }
        } catch {
          // Invalid/expired token falls back cleanly to open workspace mode
        }
      }
    }
    req.user = await ensureDefaultWorkspaceUser();
    next();
  } catch (err) {
    next(err);
  }
}
