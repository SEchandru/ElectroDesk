import { Router } from "express";
import multer from "multer";
import { getConfig } from "../config.js";
import { execute, insert, parseJsonField, query, queryOne } from "../db/database.js";
import { type AuthedRequest, decryptSecret, resolveWorkspaceUser } from "../security.js";
import {
  autoDetectColumns,
  exportBomCsv,
  exportBomPdf,
  exportBomXlsx,
  parseBomBytes,
  processBomBackground,
} from "../services/bomService.js";

const router = Router();
const cfg = getConfig();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: cfg.maxUploadBytes },
});

function serializeBom(b: Record<string, any>) {
  return {
    id: b.id,
    filename: b.filename,
    file_type: b.file_type,
    status: b.status,
    progress_pct: b.progress_pct,
    total_items: b.total_items,
    green_count: b.green_count,
    yellow_count: b.yellow_count,
    orange_count: b.orange_count,
    red_count: b.red_count,
    gray_count: b.gray_count,
    column_mapping: parseJsonField(b.column_mapping_json, {}),
    error_message: b.error_message,
    project_id: b.project_id,
    created_at: b.created_at,
    completed_at: b.completed_at ?? null,
  };
}

router.post("/preview", resolveWorkspaceUser, upload.single("file"), async (req, res, next) => {
  try {
    const file = req.file;
    if (!file || !file.originalname || !/\.(csv|xlsx|xlsm)$/i.test(file.originalname)) {
      res.status(400).json({ detail: "Upload a .csv or .xlsx BOM file." });
      return;
    }
    if (!file.buffer || !file.buffer.length) {
      res.status(400).json({ detail: "Uploaded BOM file is empty." });
      return;
    }
    let parsed;
    try {
      parsed = await parseBomBytes(file.buffer, file.originalname);
    } catch (err: any) {
      res.status(400).json({ detail: `Could not parse BOM file: ${err?.message || err}` });
      return;
    }
    res.json({
      filename: file.originalname,
      headers: parsed.headers,
      auto_mapping: autoDetectColumns(parsed.headers),
      sample_rows: parsed.rows.slice(0, 5),
      total_rows: parsed.rows.length,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/upload", resolveWorkspaceUser, upload.single("file"), async (req: AuthedRequest, res, next) => {
  try {
    const file = req.file;
    if (!file || !file.originalname || !/\.(csv|xlsx|xlsm)$/i.test(file.originalname)) {
      res.status(400).json({ detail: "Upload a .csv or .xlsx BOM file." });
      return;
    }
    if (!file.buffer || !file.buffer.length) {
      res.status(400).json({ detail: "Uploaded BOM file is empty." });
      return;
    }

    const projectId = req.body?.project_id ? Number(req.body.project_id) : null;
    if (projectId !== null) {
      const proj = await queryOne("SELECT id FROM projects WHERE id = ? AND user_id = ?", [projectId, req.user!.id]);
      if (!proj) {
        res.status(404).json({ detail: "Target project not found." });
        return;
      }
    }

    let parsed;
    try {
      parsed = await parseBomBytes(file.buffer, file.originalname);
    } catch (err: any) {
      res.status(400).json({ detail: `Invalid BOM file: ${err?.message || err}` });
      return;
    }
    if (!parsed.rows.length) {
      res.status(400).json({ detail: "No data rows found in BOM file." });
      return;
    }

    const mapping = autoDetectColumns(parsed.headers);
    if (req.body?.column_mapping_json) {
      try {
        const userMap = JSON.parse(String(req.body.column_mapping_json));
        if (userMap && typeof userMap === "object") {
          for (const [k, v] of Object.entries(userMap)) {
            if (v) mapping[k] = String(v);
          }
        }
      } catch {
        res.status(400).json({ detail: "Invalid column_mapping_json format." });
        return;
      }
    }

    const us = await queryOne<Record<string, any>>("SELECT * FROM user_settings WHERE user_id = ?", [req.user!.id]);
    const mKey = us ? decryptSecret(us.mouser_api_key_enc || "") : "";
    const dkId = us ? decryptSecret(us.digikey_client_id_enc || "") : "";
    const dkSec = us ? decryptSecret(us.digikey_client_secret_enc || "") : "";

    const ext = file.originalname.split(".").pop()?.toLowerCase() || "csv";
    const now = new Date().toISOString();
    const bomId = await insert(
      `INSERT INTO bom_uploads (user_id, project_id, filename, file_type, status, progress_pct, total_items, green_count, yellow_count, orange_count, red_count, gray_count, column_mapping_json, error_message, created_at)
       VALUES (?, ?, ?, ?, 'queued', 0, ?, 0, 0, 0, 0, 0, ?, '', ?)`,
      [req.user!.id, projectId, file.originalname, ext, parsed.rows.length, JSON.stringify(mapping), now]
    );

    const bom = await queryOne<Record<string, any>>("SELECT * FROM bom_uploads WHERE id = ?", [bomId]);

    setImmediate(() => {
      void processBomBackground(bomId, parsed.rows, mapping, mKey, dkId, dkSec);
    });

    res.status(202).json(serializeBom(bom!));
  } catch (err) {
    next(err);
  }
});

router.get("/", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const rows = await query<Record<string, any>>(
      "SELECT * FROM bom_uploads WHERE user_id = ? ORDER BY created_at DESC",
      [req.user!.id]
    );
    res.json(rows.map(serializeBom));
  } catch (err) {
    next(err);
  }
});

router.get("/:bomId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const bomId = Number(req.params.bomId);
    const bom = await queryOne<Record<string, any>>("SELECT * FROM bom_uploads WHERE id = ? AND user_id = ?", [bomId, req.user!.id]);
    if (!bom) {
      res.status(404).json({ detail: "BOM analysis not found" });
      return;
    }
    const items = await query<Record<string, any>>(
      "SELECT * FROM bom_items WHERE bom_id = ? ORDER BY row_number ASC",
      [bomId]
    );
    res.json({
      ...serializeBom(bom),
      items: items.map((it) => ({
        id: it.id,
        row_number: it.row_number,
        reference_designator: it.reference_designator,
        part_number: it.part_number,
        manufacturer: it.manufacturer,
        description: it.description,
        quantity: it.quantity,
        package: it.package,
        supplier: it.supplier,
        lifecycle_status: it.lifecycle_status,
        risk_level: it.risk_level,
        available_suppliers: parseJsonField(it.available_suppliers_json, []),
        estimated_lead_time: it.estimated_lead_time,
        single_source_risk: Boolean(it.single_source_risk),
        alternatives: parseJsonField(it.alternatives_json, []),
        datasheet_url: it.datasheet_url,
        source_links: parseJsonField(it.source_links_json, []),
        analysis_explanation: it.analysis_explanation,
        data_source: it.data_source,
        last_checked_at: it.last_checked_at || "",
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:bomId/export/:fmt", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const bomId = Number(req.params.bomId);
    const bom = await queryOne<Record<string, any>>("SELECT * FROM bom_uploads WHERE id = ? AND user_id = ?", [bomId, req.user!.id]);
    if (!bom) {
      res.status(404).json({ detail: "BOM analysis not found" });
      return;
    }
    const items = await query<Record<string, any>>(
      "SELECT * FROM bom_items WHERE bom_id = ? ORDER BY row_number ASC",
      [bomId]
    );
    const fmt = String(req.params.fmt || "").toLowerCase();
    const base = String(bom.filename).replace(/\.[^.]+$/, "");

    if (fmt === "csv") {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename="${base}_health_report.csv"`);
      res.send(exportBomCsv(items));
      return;
    }
    if (fmt === "xlsx") {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${base}_health_report.xlsx"`);
      res.send(await exportBomXlsx(bom, items));
      return;
    }
    if (fmt === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${base}_health_report.pdf"`);
      res.send(await exportBomPdf(bom, items));
      return;
    }
    res.status(400).json({ detail: "Unsupported format. Use csv, xlsx, or pdf." });
  } catch (err) {
    next(err);
  }
});

router.delete("/:bomId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const bomId = Number(req.params.bomId);
    const bom = await queryOne("SELECT id FROM bom_uploads WHERE id = ? AND user_id = ?", [bomId, req.user!.id]);
    if (!bom) {
      res.status(404).json({ detail: "BOM analysis not found" });
      return;
    }
    await execute("DELETE FROM bom_uploads WHERE id = ?", [bomId]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
