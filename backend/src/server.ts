import fs from "node:fs";
import path from "node:path";
import express from "express";
import { app, initDbAndSeed } from "./app.js";
import { BACKEND_DIR, getConfig } from "./config.js";

const cfg = getConfig();
const frontendDistDir = path.resolve(BACKEND_DIR, "..", "frontend", "dist");
const frontendIndex = path.join(frontendDistDir, "index.html");

if (fs.existsSync(frontendIndex)) {
  app.use(express.static(frontendDistDir));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) {
      next();
      return;
    }
    res.sendFile(frontendIndex);
  });
}

initDbAndSeed()
  .then(() => {
    app.listen(cfg.port, () => {
      console.log(`ElectroDesk Node.js server listening on http://0.0.0.0:${cfg.port}`);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize ElectroDesk backend:", err);
    process.exit(1);
  });
