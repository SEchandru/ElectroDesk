import { Router } from "express";
import { z } from "zod";
import { execute, insert, parseJsonField, query, queryOne } from "../db/database.js";
import { type AuthedRequest, resolveWorkspaceUser } from "../security.js";

const router = Router();

const projectCreateSchema = z.object({
  name: z.string().trim().min(2).max(200),
  description: z.string().optional().default(""),
  category: z.string().optional().default("Embedded Systems"),
  pcb_notes: z.string().optional().default(""),
});

const projectComponentSchema = z.object({
  part_number: z.string().trim().min(1).max(150),
  manufacturer: z.string().optional().default(""),
  reference_designator: z.string().optional().default(""),
  quantity: z.number().int().min(1).optional().default(1),
  package: z.string().optional().default(""),
  notes: z.string().optional().default(""),
  component_id: z.number().int().nullable().optional().default(null),
});

const savedComponentSchema = z.object({
  part_number: z.string().trim().min(1).max(150),
  manufacturer: z.string().optional().default(""),
  category: z.string().optional().default(""),
  package: z.string().optional().default(""),
  datasheet_url: z.string().optional().default(""),
  specs: z.record(z.any()).optional().default({}),
  notes: z.string().optional().default(""),
  component_id: z.number().int().nullable().optional().default(null),
});

router.get("/dashboard/stats", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const uid = req.user!.id;
    const [projects, datasheets, boms, savedCalcs, pinPlans, savedComps] = await Promise.all([
      query<Record<string, any>>("SELECT * FROM projects WHERE user_id = ?", [uid]),
      query<Record<string, any>>("SELECT id FROM datasheets WHERE user_id = ?", [uid]),
      query<Record<string, any>>("SELECT * FROM bom_uploads WHERE user_id = ?", [uid]),
      query<Record<string, any>>("SELECT id FROM saved_calculations WHERE user_id = ?", [uid]),
      query<Record<string, any>>("SELECT id FROM pin_assignments WHERE user_id = ?", [uid]),
      query<Record<string, any>>("SELECT id FROM saved_components WHERE user_id = ?", [uid]),
    ]);

    const bomRisk = {
      green: boms.reduce((s, b) => s + Number(b.green_count || 0), 0),
      yellow: boms.reduce((s, b) => s + Number(b.yellow_count || 0), 0),
      orange: boms.reduce((s, b) => s + Number(b.orange_count || 0), 0),
      red: boms.reduce((s, b) => s + Number(b.red_count || 0), 0),
      gray: boms.reduce((s, b) => s + Number(b.gray_count || 0), 0),
    };

    res.json({
      counts: {
        active_projects: projects.filter((p) => p.status === "active").length,
        total_projects: projects.length,
        datasheets: datasheets.length,
        bom_analyses: boms.length,
        saved_calculations: savedCalcs.length,
        pin_configurations: pinPlans.length,
        saved_components: savedComps.length,
      },
      bom_risk_summary: bomRisk,
      recent_projects: [...projects]
        .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
        .slice(0, 5)
        .map((p) => ({
          id: p.id, name: p.name, category: p.category, status: p.status, updated_at: p.updated_at,
        })),
      recent_boms: [...boms]
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .slice(0, 5)
        .map((b) => ({
          id: b.id, filename: b.filename, status: b.status,
          total_items: b.total_items, red_count: b.red_count, orange_count: b.orange_count, created_at: b.created_at,
        })),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/projects", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const uid = req.user!.id;
    const q = String(req.query.q || "").trim();
    const status = String(req.query.status || "all");
    let sql = "SELECT * FROM projects WHERE user_id = ?";
    const params: unknown[] = [uid];
    if (status === "active" || status === "archived") {
      sql += " AND status = ?";
      params.push(status);
    }
    if (q) {
      sql += " AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ?)";
      const like = `%${q.toLowerCase()}%`;
      params.push(like, like);
    }
    sql += " ORDER BY updated_at DESC";
    const projects = await query<Record<string, any>>(sql, params);
    const out = [];
    for (const p of projects) {
      const [c1, c2, c3, c4, c5] = await Promise.all([
        queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM project_components WHERE project_id = ?", [p.id]),
        queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM datasheets WHERE project_id = ?", [p.id]),
        queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM saved_calculations WHERE project_id = ?", [p.id]),
        queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM pin_assignments WHERE project_id = ?", [p.id]),
        queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM bom_uploads WHERE project_id = ?", [p.id]),
      ]);
      out.push({
        id: p.id, name: p.name, description: p.description, category: p.category,
        status: p.status, pcb_notes: p.pcb_notes,
        component_count: Number(c1?.cnt || 0),
        datasheet_count: Number(c2?.cnt || 0),
        calculation_count: Number(c3?.cnt || 0),
        pin_plan_count: Number(c4?.cnt || 0),
        bom_count: Number(c5?.cnt || 0),
        created_at: p.created_at, updated_at: p.updated_at,
      });
    }
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.post("/projects", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = projectCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const now = new Date().toISOString();
    const id = await insert(
      `INSERT INTO projects (user_id, name, description, category, status, pcb_notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`,
      [req.user!.id, parsed.data.name, parsed.data.description.trim(), parsed.data.category.trim(), parsed.data.pcb_notes.trim(), now, now]
    );
    res.status(201).json({
      id, name: parsed.data.name, description: parsed.data.description.trim(),
      category: parsed.data.category.trim(), status: "active", pcb_notes: parsed.data.pcb_notes.trim(),
      created_at: now, updated_at: now,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/projects/:projectId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const pid = Number(req.params.projectId);
    const uid = req.user!.id;
    const p = await queryOne<Record<string, any>>("SELECT * FROM projects WHERE id = ? AND user_id = ?", [pid, uid]);
    if (!p) {
      res.status(404).json({ detail: "Project not found" });
      return;
    }
    const [components, datasheets, calcs, pinPlans, boms, convos] = await Promise.all([
      query<Record<string, any>>("SELECT * FROM project_components WHERE project_id = ?", [pid]),
      query<Record<string, any>>("SELECT * FROM datasheets WHERE project_id = ?", [pid]),
      query<Record<string, any>>(
        `SELECT sc.id AS saved_id, sc.label, sc.created_at, c.title, c.calc_type, c.outputs_json, c.formula
         FROM saved_calculations sc JOIN calculations c ON sc.calculation_id = c.id
         WHERE sc.project_id = ? AND sc.user_id = ?`,
        [pid, uid]
      ),
      query<Record<string, any>>("SELECT * FROM pin_assignments WHERE project_id = ?", [pid]),
      query<Record<string, any>>("SELECT * FROM bom_uploads WHERE project_id = ?", [pid]),
      query<Record<string, any>>("SELECT * FROM ai_conversations WHERE project_id = ? AND user_id = ?", [pid, uid]),
    ]);

    res.json({
      id: p.id, name: p.name, description: p.description, category: p.category,
      status: p.status, pcb_notes: p.pcb_notes, created_at: p.created_at, updated_at: p.updated_at,
      components: components.map((c) => ({
        id: c.id, part_number: c.part_number, manufacturer: c.manufacturer,
        reference_designator: c.reference_designator, quantity: c.quantity, package: c.package, notes: c.notes,
      })),
      datasheets: datasheets.map((d) => ({
        id: d.id, original_filename: d.original_filename, part_number: d.part_number, category: d.category, status: d.status,
      })),
      calculations: calcs.map((c) => ({
        saved_id: c.saved_id, label: c.label || c.title, calc_type: c.calc_type,
        outputs: parseJsonField(c.outputs_json, {}), formula: c.formula, created_at: c.created_at,
      })),
      pin_assignments: pinPlans.map((pa) => ({
        id: pa.id, name: pa.name, mcu_id: pa.mcu_id,
        conflict_summary: parseJsonField(pa.conflict_summary_json, {}), updated_at: pa.updated_at,
      })),
      boms: boms.map((b) => ({
        id: b.id, filename: b.filename, status: b.status,
        total_items: b.total_items, red_count: b.red_count, orange_count: b.orange_count,
      })),
      ai_conversations: convos.map((cv) => ({
        id: cv.id, title: cv.title, context_module: cv.context_module, updated_at: cv.updated_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.put("/projects/:projectId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const pid = Number(req.params.projectId);
    const uid = req.user!.id;
    const p = await queryOne<Record<string, any>>("SELECT * FROM projects WHERE id = ? AND user_id = ?", [pid, uid]);
    if (!p) {
      res.status(404).json({ detail: "Project not found" });
      return;
    }
    const b = req.body || {};
    const name = b.name !== undefined ? String(b.name).trim() : p.name;
    const description = b.description !== undefined ? String(b.description).trim() : p.description;
    const category = b.category !== undefined ? String(b.category).trim() : p.category;
    const status = b.status === "active" || b.status === "archived" ? b.status : p.status;
    const pcbNotes = b.pcb_notes !== undefined ? String(b.pcb_notes) : p.pcb_notes;
    const now = new Date().toISOString();

    await execute(
      "UPDATE projects SET name = ?, description = ?, category = ?, status = ?, pcb_notes = ?, updated_at = ? WHERE id = ?",
      [name, description, category, status, pcbNotes, now, pid]
    );
    res.json({ id: pid, name, status, pcb_notes: pcbNotes });
  } catch (err) {
    next(err);
  }
});

router.delete("/projects/:projectId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const pid = Number(req.params.projectId);
    const p = await queryOne("SELECT id FROM projects WHERE id = ? AND user_id = ?", [pid, req.user!.id]);
    if (!p) {
      res.status(404).json({ detail: "Project not found" });
      return;
    }
    await execute("DELETE FROM projects WHERE id = ?", [pid]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.post("/projects/:projectId/components", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const pid = Number(req.params.projectId);
    const uid = req.user!.id;
    const p = await queryOne("SELECT id FROM projects WHERE id = ? AND user_id = ?", [pid, uid]);
    if (!p) {
      res.status(404).json({ detail: "Project not found" });
      return;
    }
    const parsed = projectComponentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const now = new Date().toISOString();
    const id = await insert(
      `INSERT INTO project_components (project_id, user_id, component_id, part_number, manufacturer, reference_designator, quantity, package, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        pid, uid, parsed.data.component_id, parsed.data.part_number,
        parsed.data.manufacturer.trim(), parsed.data.reference_designator.trim(),
        parsed.data.quantity, parsed.data.package.trim(), parsed.data.notes.trim(), now,
      ]
    );
    res.status(201).json({ id, part_number: parsed.data.part_number });
  } catch (err) {
    next(err);
  }
});

router.delete("/projects/:projectId/components/:compId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const pid = Number(req.params.projectId);
    const cid = Number(req.params.compId);
    const pc = await queryOne(
      "SELECT id FROM project_components WHERE id = ? AND project_id = ? AND user_id = ?",
      [cid, pid, req.user!.id]
    );
    if (!pc) {
      res.status(404).json({ detail: "Project component not found" });
      return;
    }
    await execute("DELETE FROM project_components WHERE id = ?", [cid]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.get("/saved-components", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const items = await query<Record<string, any>>(
      "SELECT * FROM saved_components WHERE user_id = ? ORDER BY created_at DESC",
      [req.user!.id]
    );
    res.json(
      items.map((i) => ({
        id: i.id, part_number: i.part_number, manufacturer: i.manufacturer, category: i.category,
        package: i.package, datasheet_url: i.datasheet_url,
        specs: parseJsonField(i.specs, {}), notes: i.notes, created_at: i.created_at,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post("/saved-components", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = savedComponentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const now = new Date().toISOString();
    const id = await insert(
      `INSERT INTO saved_components (user_id, component_id, part_number, manufacturer, category, package, datasheet_url, specs, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user!.id, parsed.data.component_id, parsed.data.part_number,
        parsed.data.manufacturer.trim(), parsed.data.category.trim(),
        parsed.data.package.trim(), parsed.data.datasheet_url.trim(),
        JSON.stringify(parsed.data.specs), parsed.data.notes.trim(), now,
      ]
    );
    res.status(201).json({ id, part_number: parsed.data.part_number });
  } catch (err) {
    next(err);
  }
});

router.delete("/saved-components/:savedId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const sid = Number(req.params.savedId);
    const item = await queryOne("SELECT id FROM saved_components WHERE id = ? AND user_id = ?", [sid, req.user!.id]);
    if (!item) {
      res.status(404).json({ detail: "Saved component not found" });
      return;
    }
    await execute("DELETE FROM saved_components WHERE id = ?", [sid]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
