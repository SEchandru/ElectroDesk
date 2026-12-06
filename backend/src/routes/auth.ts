import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { getConfig } from "../config.js";
import { execute, insert, parseJsonField, queryOne } from "../db/database.js";
import {
  type AuthedRequest,
  createAccessToken,
  decryptSecret,
  encryptSecret,
  hashPassword,
  resolveWorkspaceUser,
  verifyPassword,
} from "../security.js";

const router = Router();
const cfg = getConfig();

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: cfg.rateLimitAuthMax,
  standardHeaders: true,
  legacyHeaders: false,
});

const registerSchema = z.object({
  email: z.string().trim().email(),
  full_name: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

function maskSecret(secret: string): string {
  if (!secret) return "";
  if (secret.length <= 6) return "******";
  return `${secret.slice(0, 3)}...${secret.slice(-4)}`;
}

function serializeSettings(us: Record<string, any>) {
  const appCfg = getConfig();
  const llmDec = decryptSecret(us.llm_api_key_enc || "");
  const mDec = decryptSecret(us.mouser_api_key_enc || "");
  const dkIdDec = decryptSecret(us.digikey_client_id_enc || "");
  const dkSecDec = decryptSecret(us.digikey_client_secret_enc || "");
  return {
    theme: us.theme || "dark",
    unit_system: us.unit_system || "SI",
    default_currency: us.default_currency || "INR",
    llm_provider: us.llm_provider || "auto",
    llm_model: us.llm_model || "",
    llm_api_key_configured: Boolean(
      llmDec || appCfg.openaiApiKey || appCfg.geminiApiKey || appCfg.anthropicApiKey
    ),
    llm_api_key_masked: maskSecret(llmDec),
    mouser_configured: Boolean(mDec || appCfg.mouserApiKey),
    mouser_masked: maskSecret(mDec),
    digikey_configured: Boolean(
      (dkIdDec && dkSecDec) || (appCfg.digikeyClientId && appCfg.digikeyClientSecret)
    ),
    preferred_distributors: parseJsonField<string[]>(us.preferred_distributors, []),
  };
}

router.post("/auth/register", authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const existing = await queryOne("SELECT id FROM users WHERE email = ?", [email]);
    if (existing) {
      res.status(400).json({ detail: "An account with this email already exists." });
      return;
    }
    const now = new Date().toISOString();
    const pwHash = await hashPassword(parsed.data.password);
    const userId = await insert(
      "INSERT INTO users (email, full_name, password_hash, role, is_active, created_at, updated_at) VALUES (?, ?, ?, 'engineer', 1, ?, ?)",
      [email, parsed.data.full_name, pwHash, now, now]
    );
    await insert(
      `INSERT INTO user_settings (user_id, theme, unit_system, default_currency, llm_provider, llm_model, llm_api_key_enc, mouser_api_key_enc, digikey_client_id_enc, digikey_client_secret_enc, preferred_distributors, updated_at)
       VALUES (?, 'dark', 'SI', 'INR', 'auto', '', '', '', '', '', ?, ?)`,
      [userId, JSON.stringify(["Mouser India", "DigiKey India", "element14 India", "RS India", "Robu.in", "ElectronicsComp"]), now]
    );
    const token = createAccessToken(userId, email);
    res.status(201).json({
      access_token: token,
      token_type: "bearer",
      user: { id: userId, email, full_name: parsed.data.full_name, role: "engineer" },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/auth/login", authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const user = await queryOne<Record<string, any>>("SELECT * FROM users WHERE email = ?", [email]);
    if (!user || !(await verifyPassword(parsed.data.password, user.password_hash))) {
      res.status(401).json({ detail: "Invalid email or password." });
      return;
    }
    const token = createAccessToken(user.id, user.email);
    res.json({
      access_token: token,
      token_type: "bearer",
      user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/auth/me", resolveWorkspaceUser, async (req: AuthedRequest, res) => {
  const u = req.user!;
  res.json({
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: u.role,
    created_at: u.created_at,
  });
});

router.get("/settings", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const uid = req.user!.id;
    let us = await queryOne<Record<string, any>>("SELECT * FROM user_settings WHERE user_id = ?", [uid]);
    if (!us) {
      const now = new Date().toISOString();
      await insert(
        `INSERT INTO user_settings (user_id, theme, unit_system, default_currency, llm_provider, llm_model, llm_api_key_enc, mouser_api_key_enc, digikey_client_id_enc, digikey_client_secret_enc, preferred_distributors, updated_at)
         VALUES (?, 'dark', 'SI', 'INR', 'auto', '', '', '', '', '', ?, ?)`,
        [uid, JSON.stringify(["Mouser India", "DigiKey India", "element14 India", "RS India", "Robu.in", "ElectronicsComp"]), now]
      );
      us = await queryOne<Record<string, any>>("SELECT * FROM user_settings WHERE user_id = ?", [uid]);
    }
    res.json(serializeSettings(us!));
  } catch (err) {
    next(err);
  }
});

router.put("/settings", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const uid = req.user!.id;
    let us = await queryOne<Record<string, any>>("SELECT * FROM user_settings WHERE user_id = ?", [uid]);
    const now = new Date().toISOString();
    if (!us) {
      await insert(
        `INSERT INTO user_settings (user_id, theme, unit_system, default_currency, llm_provider, llm_model, llm_api_key_enc, mouser_api_key_enc, digikey_client_id_enc, digikey_client_secret_enc, preferred_distributors, updated_at)
         VALUES (?, 'dark', 'SI', 'INR', 'auto', '', '', '', '', '', '[]', ?)`,
        [uid, now]
      );
      us = await queryOne<Record<string, any>>("SELECT * FROM user_settings WHERE user_id = ?", [uid]);
    }

    const body = req.body || {};
    const theme = body.theme === "dark" || body.theme === "light" ? body.theme : us!.theme;
    const unitSystem = body.unit_system === "SI" || body.unit_system === "Imperial" ? body.unit_system : us!.unit_system;
    const currency = ["INR", "USD", "EUR"].includes(body.default_currency) ? body.default_currency : us!.default_currency;
    const llmProvider = ["auto", "openai", "gemini", "anthropic", "none"].includes(body.llm_provider) ? body.llm_provider : us!.llm_provider;
    const llmModel = body.llm_model !== undefined ? String(body.llm_model).trim() : us!.llm_model;

    const llmApiKeyEnc = body.llm_api_key && String(body.llm_api_key).trim() ? encryptSecret(String(body.llm_api_key).trim()) : us!.llm_api_key_enc;
    const mouserEnc = body.mouser_api_key && String(body.mouser_api_key).trim() ? encryptSecret(String(body.mouser_api_key).trim()) : us!.mouser_api_key_enc;
    const dkIdEnc = body.digikey_client_id && String(body.digikey_client_id).trim() ? encryptSecret(String(body.digikey_client_id).trim()) : us!.digikey_client_id_enc;
    const dkSecEnc = body.digikey_client_secret && String(body.digikey_client_secret).trim() ? encryptSecret(String(body.digikey_client_secret).trim()) : us!.digikey_client_secret_enc;
    const prefDist = Array.isArray(body.preferred_distributors) ? JSON.stringify(body.preferred_distributors) : us!.preferred_distributors;

    await execute(
      `UPDATE user_settings SET theme = ?, unit_system = ?, default_currency = ?, llm_provider = ?, llm_model = ?, llm_api_key_enc = ?, mouser_api_key_enc = ?, digikey_client_id_enc = ?, digikey_client_secret_enc = ?, preferred_distributors = ?, updated_at = ? WHERE user_id = ?`,
      [theme, unitSystem, currency, llmProvider, llmModel, llmApiKeyEnc, mouserEnc, dkIdEnc, dkSecEnc, prefDist, now, uid]
    );
    const updated = await queryOne<Record<string, any>>("SELECT * FROM user_settings WHERE user_id = ?", [uid]);
    res.json(serializeSettings(updated!));
  } catch (err) {
    next(err);
  }
});

export default router;
