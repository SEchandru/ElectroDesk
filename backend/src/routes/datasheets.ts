import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { ensureUploadDir, getConfig } from "../config.js";
import { batchInsert, execute, insert, parseJsonField, query, queryOne } from "../db/database.js";
import { type AuthedRequest, decryptSecret, resolveWorkspaceUser } from "../security.js";
import {
  answerDatasheetQuestion,
  chunkDatasheetPages,
  extractPdfPages,
  extractStructuredSummary,
  type PdfPageInfo,
  type StoredChunk,
} from "../services/datasheetService.js";
import { LLMProvider, tokenizeTechnicalText } from "../services/llmProvider.js";

const router = Router();
const cfg = getConfig();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: cfg.maxUploadBytes },
});

const askSchema = z.object({
  question: z.string().trim().min(2).max(1000),
});

const compareSchema = z.object({
  datasheet_ids: z.array(z.number().int()).min(2).max(5),
});

async function getLlmForUser(userId: number): Promise<LLMProvider> {
  const us = await queryOne<Record<string, any>>("SELECT * FROM user_settings WHERE user_id = ?", [userId]);
  if (us) {
    return new LLMProvider(us.llm_provider, decryptSecret(us.llm_api_key_enc || ""), us.llm_model);
  }
  return new LLMProvider();
}

function serializeDatasheet(ds: Record<string, any>, includeSummary = false) {
  const data: Record<string, any> = {
    id: ds.id,
    original_filename: ds.original_filename,
    file_size: ds.file_size,
    page_count: ds.page_count,
    extraction_method: ds.extraction_method,
    ocr_status: ds.ocr_status,
    status: ds.status,
    error_message: ds.error_message || "",
    component_name: ds.component_name,
    manufacturer: ds.manufacturer,
    part_number: ds.part_number,
    category: ds.category,
    package: ds.package,
    project_id: ds.project_id,
    created_at: ds.created_at,
  };
  if (includeSummary) {
    data.summary = parseJsonField(ds.summary_json, {});
  }
  return data;
}

const extractedUploadSchema = z.object({
  original_filename: z.string().trim().min(1).max(255),
  file_size: z.number().int().nonnegative().default(0),
  project_id: z.number().int().positive().nullable().optional(),
  pages: z
    .array(
      z.object({
        page_number: z.number().int().positive(),
        text: z.string().default(""),
        method: z.string().default("client_text"),
      })
    )
    .min(1)
    .max(500),
});

async function storeExtractedDatasheet(params: {
  userId: number;
  projectId: number | null;
  safeName: string;
  originalFilename: string;
  filePath: string;
  fileSize: number;
  sha256: string;
  pages: PdfPageInfo[];
  method: string;
  ocrStatus: string;
  errorMessage?: string;
}) {
  const {
    userId,
    projectId,
    safeName,
    originalFilename,
    filePath,
    fileSize,
    sha256,
    pages,
    method,
    ocrStatus,
    errorMessage = "",
  } = params;
  const summary = extractStructuredSummary(pages, originalFilename);
  const chunks = chunkDatasheetPages(pages);
  const now = new Date().toISOString();

  const dsId = await insert(
    `INSERT INTO datasheets (user_id, project_id, filename, original_filename, file_path, file_size, sha256, page_count, extraction_method, ocr_status, status, error_message, component_name, manufacturer, part_number, category, package, summary_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      projectId,
      safeName.slice(0, 255),
      path.basename(originalFilename).slice(0, 255),
      filePath.slice(0, 500),
      fileSize,
      sha256,
      pages.length,
      method.slice(0, 50),
      ocrStatus.slice(0, 50),
      chunks.length ? "ready" : "needs_ocr",
      errorMessage,
      String(summary.component_name || "").slice(0, 255),
      String(summary.manufacturer || "").slice(0, 255),
      String(summary.part_number || "").slice(0, 150),
      String(summary.category || "General IC").slice(0, 100),
      String(summary.package || "").slice(0, 100),
      JSON.stringify(summary),
      now,
    ]
  );

  const llm = await getLlmForUser(userId);
  let embeddings: number[][] | null = null;
  if (chunks.length && llm.isLlmConfigured) {
    embeddings = await llm.embedTexts(chunks.slice(0, 32).map((c) => c.content.slice(0, 3000)));
  }

  const chunkRows = chunks.map((ch, i) => [
    dsId,
    ch.page_number,
    ch.chunk_index,
    String(ch.section_title || "").slice(0, 255),
    ch.content,
    JSON.stringify(ch.tokens),
    embeddings && i < embeddings.length ? JSON.stringify(embeddings[i]) : null,
    now,
  ]);
  await batchInsert(
    `INSERT INTO datasheet_extracts (datasheet_id, page_number, chunk_index, section_title, content, tokens_json, embedding_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    chunkRows
  );

  const ds = await queryOne<Record<string, any>>("SELECT * FROM datasheets WHERE id = ?", [dsId]);
  const serialized = serializeDatasheet(ds!, true);
  serialized.rag_chunks = chunks.slice(0, 120).map((c) => ({
    page_number: c.page_number,
    section_title: c.section_title,
    content: c.content.slice(0, 1500),
  }));
  return serialized;
}

router.post("/upload", resolveWorkspaceUser, upload.single("file"), async (req: AuthedRequest, res, next) => {
  try {
    const file = req.file;
    const isPdfName = Boolean(file?.originalname && file.originalname.toLowerCase().endsWith(".pdf"));
    const isPdfMime = file?.mimetype === "application/pdf";
    if (!file || (!isPdfName && !isPdfMime)) {
      res.status(400).json({ detail: "Only PDF files (.pdf) are supported for datasheet analysis." });
      return;
    }
    if (!file.buffer || file.buffer.length === 0) {
      res.status(400).json({ detail: "Uploaded PDF file is empty." });
      return;
    }
    if (!file.buffer.subarray(0, 1024).includes(Buffer.from("%PDF"))) {
      res.status(400).json({ detail: "Invalid PDF signature. Upload a valid PDF datasheet." });
      return;
    }

    const rawProjectId = req.body?.project_id;
    const parsedPid = rawProjectId !== undefined && rawProjectId !== "" ? Number(rawProjectId) : null;
    if (parsedPid !== null && !Number.isFinite(parsedPid)) {
      res.status(400).json({ detail: "Invalid project_id." });
      return;
    }
    const projectId = parsedPid;
    if (projectId !== null) {
      const proj = await queryOne("SELECT id FROM projects WHERE id = ? AND user_id = ?", [projectId, req.user!.id]);
      if (!proj) {
        res.status(404).json({ detail: "Target project not found." });
        return;
      }
    }

    const sha256 = crypto.createHash("sha256").update(file.buffer).digest("hex");
    const safeName = `${req.user!.id}_${crypto.randomUUID().replace(/-/g, "")}.pdf`;
    let filePath = "";
    try {
      const userDir = ensureUploadDir(`user_${req.user!.id}`);
      filePath = path.join(userDir, safeName);
      fs.writeFileSync(filePath, file.buffer);
    } catch (diskErr: any) {
      console.warn("[ElectroDesk Upload Disk Skip]", diskErr?.message || diskErr);
    }

    const { pages, method, ocrStatus, error } = await extractPdfPages(file.buffer);
    const serialized = await storeExtractedDatasheet({
      userId: req.user!.id,
      projectId,
      safeName,
      originalFilename: file.originalname || "datasheet.pdf",
      filePath,
      fileSize: file.buffer.length,
      sha256,
      pages,
      method,
      ocrStatus,
      errorMessage: error || "",
    });
    res.status(201).json(serialized);
  } catch (err) {
    next(err);
  }
});

router.post("/upload-extracted", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = extractedUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const projectId = parsed.data.project_id ?? null;
    if (projectId !== null) {
      const proj = await queryOne("SELECT id FROM projects WHERE id = ? AND user_id = ?", [projectId, req.user!.id]);
      if (!proj) {
        res.status(404).json({ detail: "Target project not found." });
        return;
      }
    }

    const pages: PdfPageInfo[] = parsed.data.pages;
    const totalChars = pages.reduce((acc, p) => acc + p.text.trim().length, 0);
    const stillEmpty = pages.filter((p) => p.text.trim().length < 30);
    const method =
      totalChars === 0
        ? "scanned_needs_ocr"
        : stillEmpty.length === 0
        ? "text"
        : "partial_text";
    const ocrStatus = totalChars === 0 ? "ocr_not_configured" : "not_needed";
    const textDigest = crypto
      .createHash("sha256")
      .update(pages.map((p) => p.text).join("\n"))
      .digest("hex");

    const serialized = await storeExtractedDatasheet({
      userId: req.user!.id,
      projectId,
      safeName: `${req.user!.id}_${crypto.randomUUID().replace(/-/g, "")}.pdf`,
      originalFilename: parsed.data.original_filename,
      filePath: "",
      fileSize: parsed.data.file_size,
      sha256: textDigest,
      pages,
      method,
      ocrStatus,
    });
    res.status(201).json(serialized);
  } catch (err) {
    next(err);
  }
});

router.get("/", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const rows = await query<Record<string, any>>(
      "SELECT * FROM datasheets WHERE user_id = ? ORDER BY created_at DESC",
      [req.user!.id]
    );
    res.json(rows.map((d) => serializeDatasheet(d, true)));
  } catch (err) {
    next(err);
  }
});

router.post("/compare", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = compareSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const placeholders = parsed.data.datasheet_ids.map(() => "?").join(", ");
    const sheets = await query<Record<string, any>>(
      `SELECT * FROM datasheets WHERE id IN (${placeholders}) AND user_id = ?`,
      [...parsed.data.datasheet_ids, req.user!.id]
    );
    if (sheets.length < 2) {
      res.status(404).json({ detail: "Select at least 2 uploaded datasheets owned by your account." });
      return;
    }

    const parsedSummaries = sheets.map((s) => parseJsonField<Record<string, any>>(s.summary_json, {}));
    const rows: Array<Record<string, any>> = [
      {
        parameter: "Manufacturer",
        differs: new Set(sheets.map((d) => d.manufacturer || "Unknown")).size > 1,
        values: sheets.map((d) => ({ datasheet_id: d.id, value: d.manufacturer || "Unknown", page: 1 })),
      },
      {
        parameter: "Category",
        differs: new Set(sheets.map((d) => d.category)).size > 1,
        values: sheets.map((d) => ({ datasheet_id: d.id, value: d.category, page: 1 })),
      },
      {
        parameter: "Package",
        differs: new Set(sheets.map((d) => d.package || "Not specified")).size > 1,
        values: sheets.map((d) => ({ datasheet_id: d.id, value: d.package || "Not specified", page: 1 })),
      },
    ];

    const specKeys = [
      "operating_voltage", "maximum_voltage", "operating_current", "maximum_current",
      "power_rating", "operating_temperature", "pin_count", "package_type",
    ];
    for (const key of specKeys) {
      const vals = sheets.map((ds, idx) => {
        const gen = parsedSummaries[idx].general_specs || {};
        const entry = gen[key] || {};
        return { datasheet_id: ds.id, value: entry.value || "Not specified", page: entry.page ?? null };
      });
      rows.push({
        parameter: key.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
        differs: new Set(vals.map((v) => v.value)).size > 1,
        values: vals,
      });
    }

    const catKeys: string[] = [];
    for (const sum of parsedSummaries) {
      for (const k of Object.keys(sum.category_specs || {})) {
        if (!specKeys.includes(k) && !catKeys.includes(k)) catKeys.push(k);
      }
    }
    for (const key of catKeys) {
      const vals = sheets.map((ds, idx) => {
        const cs = parsedSummaries[idx].category_specs || {};
        const entry = cs[key];
        const val = typeof entry === "object" && entry !== null ? entry.value ?? "—" : String(entry ?? "—");
        const pg = typeof entry === "object" && entry !== null ? entry.page ?? null : null;
        return { datasheet_id: ds.id, value: val, page: pg };
      });
      rows.push({
        parameter: key.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
        differs: new Set(vals.map((v) => v.value)).size > 1,
        values: vals,
      });
    }

    const ifaceVals = parsedSummaries.map((s) => (s.interfaces || []).join(", ") || "None detected");
    rows.push({
      parameter: "Communication Interfaces",
      differs: new Set(ifaceVals).size > 1,
      values: sheets.map((d, i) => ({ datasheet_id: d.id, value: ifaceVals[i], page: 1 })),
    });

    res.json({
      datasheets: sheets.map((d) => serializeDatasheet(d)),
      comparison_rows: rows,
      interfaces: sheets.map((d, i) => ({
        datasheet_id: d.id,
        part_number: d.part_number,
        interfaces: parsedSummaries[i].interfaces || [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

const statelessAskSchema = z.object({
  original_filename: z.string().trim().min(1).max(255),
  question: z.string().trim().min(2).max(1000),
  chunks: z
    .array(
      z.object({
        page_number: z.number().int().positive(),
        section_title: z.string().default(""),
        content: z.string().min(1),
      })
    )
    .min(1)
    .max(200),
});

router.post("/ask-stateless", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = statelessAskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const chunks: StoredChunk[] = parsed.data.chunks.map((c) => ({
      page_number: c.page_number,
      section_title: c.section_title || `Page ${c.page_number}`,
      content: c.content,
      tokens: tokenizeTechnicalText(c.content),
      embedding: null,
    }));
    const llm = await getLlmForUser(req.user!.id);
    const result = await answerDatasheetQuestion(
      parsed.data.question,
      parsed.data.original_filename,
      chunks,
      llm
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get("/:datasheetId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const ds = await queryOne<Record<string, any>>("SELECT * FROM datasheets WHERE id = ? AND user_id = ?", [
      Number(req.params.datasheetId),
      req.user!.id,
    ]);
    if (!ds) {
      res.status(404).json({ detail: "Datasheet not found" });
      return;
    }
    res.json(serializeDatasheet(ds, true));
  } catch (err) {
    next(err);
  }
});

router.get("/:datasheetId/history", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const dsId = Number(req.params.datasheetId);
    const ds = await queryOne("SELECT id FROM datasheets WHERE id = ? AND user_id = ?", [dsId, req.user!.id]);
    if (!ds) {
      res.status(404).json({ detail: "Datasheet not found" });
      return;
    }
    const conv = await queryOne<Record<string, any>>(
      `SELECT id FROM ai_conversations WHERE datasheet_id = ? AND user_id = ? AND context_module = 'datasheet_reader' ORDER BY id DESC LIMIT 1`,
      [dsId, req.user!.id]
    );
    if (!conv) {
      res.json([]);
      return;
    }
    const msgs = await query<Record<string, any>>(
      "SELECT * FROM ai_conversation_messages WHERE conversation_id = ? ORDER BY id ASC",
      [conv.id]
    );
    const history: Array<Record<string, any>> = [];
    let pendingQ: string | null = null;
    for (const m of msgs) {
      if (m.role === "user") {
        pendingQ = m.content;
      } else if (m.role === "assistant" && pendingQ !== null) {
        history.push({
          question: pendingQ,
          answer: m.content,
          citations: parseJsonField(m.citations_json, []),
          found: !String(m.content).toLowerCase().includes("not found in the uploaded datasheet"),
        });
        pendingQ = null;
      }
    }
    res.json(history);
  } catch (err) {
    next(err);
  }
});

router.post("/:datasheetId/ask", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const dsId = Number(req.params.datasheetId);
    const ds = await queryOne<Record<string, any>>("SELECT * FROM datasheets WHERE id = ? AND user_id = ?", [dsId, req.user!.id]);
    if (!ds) {
      res.status(404).json({ detail: "Datasheet not found" });
      return;
    }
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }

    const rawChunks = await query<Record<string, any>>(
      "SELECT page_number, section_title, content, tokens_json, embedding_json FROM datasheet_extracts WHERE datasheet_id = ?",
      [dsId]
    );
    const chunks: StoredChunk[] = rawChunks.map((r) => ({
      page_number: Number(r.page_number),
      section_title: r.section_title,
      content: r.content,
      tokens: parseJsonField<Record<string, number>>(r.tokens_json, {}),
      embedding: parseJsonField<number[] | null>(r.embedding_json, null),
    }));

    const llm = await getLlmForUser(req.user!.id);
    const result = await answerDatasheetQuestion(parsed.data.question, ds.original_filename, chunks, llm);

    let conv = await queryOne<Record<string, any>>(
      `SELECT id FROM ai_conversations WHERE datasheet_id = ? AND user_id = ? AND context_module = 'datasheet_reader' LIMIT 1`,
      [dsId, req.user!.id]
    );
    const now = new Date().toISOString();
    if (!conv) {
      const convId = await insert(
        `INSERT INTO ai_conversations (user_id, project_id, datasheet_id, title, context_module, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'datasheet_reader', ?, ?)`,
        [req.user!.id, ds.project_id ?? null, dsId, `Datasheet Q&A: ${ds.part_number || ds.original_filename}`, now, now]
      );
      conv = { id: convId };
    }

    await insert(
      "INSERT INTO ai_conversation_messages (conversation_id, role, content, citations_json, calculations_json, warnings_json, created_at) VALUES (?, 'user', ?, '[]', '[]', '[]', ?)",
      [conv.id, parsed.data.question, now]
    );
    await insert(
      "INSERT INTO ai_conversation_messages (conversation_id, role, content, citations_json, calculations_json, warnings_json, created_at) VALUES (?, 'assistant', ?, ?, '[]', '[]', ?)",
      [conv.id, result.answer, JSON.stringify(result.citations || []), now]
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.delete("/:datasheetId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const dsId = Number(req.params.datasheetId);
    const ds = await queryOne<Record<string, any>>("SELECT * FROM datasheets WHERE id = ? AND user_id = ?", [dsId, req.user!.id]);
    if (!ds) {
      res.status(404).json({ detail: "Datasheet not found" });
      return;
    }
    try {
      if (ds.file_path && fs.existsSync(ds.file_path)) {
        fs.unlinkSync(ds.file_path);
      }
    } catch {
      // ignore file cleanup failure
    }
    await execute("DELETE FROM datasheets WHERE id = ?", [dsId]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
