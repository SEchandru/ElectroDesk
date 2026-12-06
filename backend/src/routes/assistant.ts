import { Router } from "express";
import { z } from "zod";
import { execute, insert, parseJsonField, query, queryOne } from "../db/database.js";
import { type AuthedRequest, decryptSecret, resolveWorkspaceUser } from "../security.js";
import { consultAssistant } from "../services/assistantService.js";
import { LLMProvider } from "../services/llmProvider.js";

const router = Router();

const askSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  conversation_id: z.number().int().nullable().optional().default(null),
  project_id: z.number().int().nullable().optional().default(null),
  datasheet_id: z.number().int().nullable().optional().default(null),
  context_module: z.string().optional().default("global"),
  fallback_datasheet: z
    .object({
      original_filename: z.string().min(1).max(255),
      chunks: z
        .array(
          z.object({
            page_number: z.number().int().positive(),
            section_title: z.string().default(""),
            content: z.string().min(1),
          })
        )
        .min(1)
        .max(120),
    })
    .nullable()
    .optional(),
});

router.post("/ask", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const uid = req.user!.id;
    const us = await queryOne<Record<string, any>>("SELECT * FROM user_settings WHERE user_id = ?", [uid]);
    const llm = new LLMProvider(
      us?.llm_provider || "auto",
      us ? decryptSecret(us.llm_api_key_enc || "") : "",
      us?.llm_model || ""
    );

    let convId = parsed.data.conversation_id;
    let convDatasheetId = parsed.data.datasheet_id;
    let safeProjectId = parsed.data.project_id;
    const now = new Date().toISOString();

    if (safeProjectId) {
      const proj = await queryOne("SELECT id FROM projects WHERE id = ? AND user_id = ?", [safeProjectId, uid]);
      if (!proj) safeProjectId = null;
    }
    if (convDatasheetId) {
      const ds = await queryOne("SELECT id FROM datasheets WHERE id = ? AND user_id = ?", [convDatasheetId, uid]);
      if (!ds) convDatasheetId = null;
    }

    if (convId) {
      const conv = await queryOne<Record<string, any>>(
        "SELECT * FROM ai_conversations WHERE id = ? AND user_id = ?",
        [convId, uid]
      );
      if (conv) {
        if (!convDatasheetId) convDatasheetId = conv.datasheet_id ?? null;
        await execute("UPDATE ai_conversations SET updated_at = ? WHERE id = ?", [now, convId]);
      } else {
        convId = null;
      }
    }

    if (!convId) {
      convId = await insert(
        `INSERT INTO ai_conversations (user_id, project_id, datasheet_id, title, context_module, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [uid, safeProjectId, convDatasheetId, parsed.data.message.slice(0, 70), parsed.data.context_module, now, now]
      );
    }

    await insert(
      "INSERT INTO ai_conversation_messages (conversation_id, role, content, citations_json, calculations_json, warnings_json, created_at) VALUES (?, 'user', ?, '[]', '[]', '[]', ?)",
      [convId, parsed.data.message, now]
    );

    const result = await consultAssistant({
      queryText: parsed.data.message,
      llm,
      datasheetId: convDatasheetId,
      userId: uid,
      contextModule: parsed.data.context_module,
      fallbackDatasheet: parsed.data.fallback_datasheet ?? null,
    });

    await insert(
      "INSERT INTO ai_conversation_messages (conversation_id, role, content, citations_json, calculations_json, warnings_json, created_at) VALUES (?, 'assistant', ?, ?, ?, ?, ?)",
      [
        convId,
        result.answer,
        JSON.stringify(result.citations || []),
        JSON.stringify(result.calculations || []),
        JSON.stringify(result.warnings || []),
        now,
      ]
    );

    res.json({ conversation_id: convId, ...result });
  } catch (err) {
    next(err);
  }
});

router.get("/conversations", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const convs = await query<Record<string, any>>(
      "SELECT * FROM ai_conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20",
      [req.user!.id]
    );
    res.json(
      convs.map((c) => ({
        id: c.id,
        title: c.title,
        project_id: c.project_id,
        datasheet_id: c.datasheet_id,
        context_module: c.context_module,
        updated_at: c.updated_at,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.get("/conversations/:convId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const convId = Number(req.params.convId);
    const conv = await queryOne<Record<string, any>>(
      "SELECT * FROM ai_conversations WHERE id = ? AND user_id = ?",
      [convId, req.user!.id]
    );
    if (!conv) {
      res.status(404).json({ detail: "Conversation not found" });
      return;
    }
    const msgs = await query<Record<string, any>>(
      "SELECT * FROM ai_conversation_messages WHERE conversation_id = ? ORDER BY created_at ASC, id ASC",
      [convId]
    );
    res.json({
      id: conv.id,
      title: conv.title,
      messages: msgs.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        citations: parseJsonField(m.citations_json, []),
        calculations: parseJsonField(m.calculations_json, []),
        warnings: parseJsonField(m.warnings_json, []),
        created_at: m.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
