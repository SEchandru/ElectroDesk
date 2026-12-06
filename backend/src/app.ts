import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { getConfig } from "./config.js";
import { createSchema, getDbDriver } from "./db/database.js";
import { ensureDefaultWorkspaceUser } from "./security.js";
import { seedComponentsCatalog } from "./services/componentService.js";
import { seedMcuDatabase } from "./services/mcuPlannerService.js";

import assistantRouter from "./routes/assistant.js";
import authRouter from "./routes/auth.js";
import bomRouter from "./routes/bom.js";
import calculatorsRouter from "./routes/calculators.js";
import componentsRouter from "./routes/components.js";
import datasheetsRouter from "./routes/datasheets.js";
import mcuRouter from "./routes/mcu.js";
import projectsRouter from "./routes/projects.js";

let initPromise: Promise<void> | null = null;

export async function initDbAndSeed(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await createSchema();
      await ensureDefaultWorkspaceUser();
      await seedMcuDatabase();
      await seedComponentsCatalog();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

export function resetInitState(): void {
  initPromise = null;
}

export function createApp() {
  const cfg = getConfig();
  const app = express();

  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: false,
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (cfg.corsOrigins.includes(origin) || /^https:\/\/.*\.vercel\.app$/.test(origin)) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "4mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use(
    rateLimit({
      windowMs: cfg.rateLimitDefaultWindowMs,
      max: cfg.rateLimitDefaultMax,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  app.use(async (_req, _res, next) => {
    try {
      await initDbAndSeed();
      next();
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/health", (_req, res) => {
    const currentCfg = getConfig();
    res.json({
      status: "ok",
      app: currentCfg.appName,
      tagline: currentCfg.appTagline,
      runtime: "nodejs",
      auth_mode: "open_workspace",
      database_driver: getDbDriver(),
    });
  });

  app.use("/api", authRouter);
  app.use("/api", projectsRouter);
  app.use("/api/calculators", calculatorsRouter);
  app.use("/api/datasheets", datasheetsRouter);
  app.use("/api/components", componentsRouter);
  app.use("/api/mcu", mcuRouter);
  app.use("/api/bom", bomRouter);
  app.use("/api/assistant", assistantRouter);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err?.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ detail: `File exceeds ${cfg.maxUploadSizeMb} MB limit.` });
      return;
    }
    const status = err?.status || err?.statusCode || 500;
    const detail = err?.message || "Internal server error.";
    if (status >= 500) {
      console.error("[ElectroDesk API Error]", err);
    }
    res.status(status).json({ detail });
  });

  return app;
}

export const app = createApp();
export default app;
