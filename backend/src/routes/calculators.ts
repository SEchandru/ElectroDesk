import { Router } from "express";
import { z } from "zod";
import { insert, parseJsonField, query, queryOne } from "../db/database.js";
import { type AuthedRequest, resolveWorkspaceUser } from "../security.js";
import { runCalculation } from "../services/calculatorEngine.js";
import { runPcbCalculation } from "../services/pcbEngine.js";

const router = Router();

const calcRunSchema = z.object({
  calc_type: z.string(),
  inputs: z.record(z.any()).optional().default({}),
});

const calcSaveSchema = z.object({
  calculation_id: z.number().int(),
  project_id: z.number().int().nullable().optional().default(null),
  label: z.string().optional().default(""),
  notes: z.string().optional().default(""),
});

router.post("/run", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = calcRunSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    let result;
    try {
      result = runCalculation(parsed.data.calc_type, parsed.data.inputs);
    } catch (err: any) {
      res.status(400).json({ detail: err?.message || "Invalid calculation inputs" });
      return;
    }
    const now = new Date().toISOString();
    const id = await insert(
      `INSERT INTO calculations (user_id, calc_type, category, title, inputs_json, outputs_json, formula, steps_json, explanation, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user!.id,
        result.calc_type,
        result.category,
        result.title,
        JSON.stringify(parsed.data.inputs),
        JSON.stringify(result.outputs),
        result.formula,
        JSON.stringify(result.steps),
        result.explanation,
        now,
      ]
    );
    res.json({ ...result, calculation_id: id });
  } catch (err) {
    next(err);
  }
});

router.post("/pcb/run", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = calcRunSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    let result;
    try {
      result = runPcbCalculation(parsed.data.calc_type, parsed.data.inputs);
    } catch (err: any) {
      res.status(400).json({ detail: err?.message || "Invalid PCB calculation inputs" });
      return;
    }
    const now = new Date().toISOString();
    const id = await insert(
      `INSERT INTO calculations (user_id, calc_type, category, title, inputs_json, outputs_json, formula, steps_json, explanation, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user!.id,
        result.calc_type,
        result.category,
        result.title,
        JSON.stringify(parsed.data.inputs),
        JSON.stringify(result.outputs),
        result.formula,
        JSON.stringify(result.steps),
        result.explanation,
        now,
      ]
    );
    res.json({ ...result, calculation_id: id });
  } catch (err) {
    next(err);
  }
});

router.get("/history", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const rows = await query<Record<string, any>>(
      "SELECT * FROM calculations WHERE user_id = ? ORDER BY created_at DESC LIMIT 40",
      [req.user!.id]
    );
    res.json(
      rows.map((r) => ({
        id: r.id,
        calc_type: r.calc_type,
        category: r.category,
        title: r.title,
        inputs: parseJsonField(r.inputs_json, {}),
        outputs: parseJsonField(r.outputs_json, {}),
        formula: r.formula,
        steps: parseJsonField(r.steps_json, []),
        explanation: r.explanation,
        created_at: r.created_at,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post("/save", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = calcSaveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const calc = await queryOne<Record<string, any>>("SELECT * FROM calculations WHERE id = ?", [parsed.data.calculation_id]);
    if (!calc) {
      res.status(404).json({ detail: "Calculation not found" });
      return;
    }
    if (parsed.data.project_id !== null) {
      const proj = await queryOne("SELECT id FROM projects WHERE id = ? AND user_id = ?", [parsed.data.project_id, req.user!.id]);
      if (!proj) {
        res.status(404).json({ detail: "Project not found" });
        return;
      }
    }
    const label = parsed.data.label.trim() || calc.title;
    const id = await insert(
      `INSERT INTO saved_calculations (user_id, project_id, calculation_id, label, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user!.id, parsed.data.project_id, calc.id, label, parsed.data.notes.trim(), new Date().toISOString()]
    );
    res.status(201).json({ id, label, project_id: parsed.data.project_id });
  } catch (err) {
    next(err);
  }
});

export default router;
