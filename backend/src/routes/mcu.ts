import { Router } from "express";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { z } from "zod";
import { execute, insert, parseJsonField, query, queryOne } from "../db/database.js";
import { type AuthedRequest, resolveWorkspaceUser } from "../security.js";
import { validatePinAssignments } from "../services/mcuPlannerService.js";

const router = Router();

const pinItemSchema = z.object({
  pin_number: z.number().int(),
  peripheral_type: z.string().optional().default("GPIO"),
  peripheral_instance: z.string().optional().default(""),
  signal_name: z.string().optional().default(""),
  direction: z.string().optional().default("BIDIR"),
  external_voltage_v: z.number().nullable().optional().default(null),
});

const validateSchema = z.object({
  mcu_code: z.string(),
  assignments: z.array(pinItemSchema).optional().default([]),
  options: z.record(z.any()).optional().default({}),
});

const savePlanSchema = z.object({
  mcu_code: z.string(),
  name: z.string().trim().min(2).max(150),
  project_id: z.number().int().nullable().optional().default(null),
  assignments: z.array(pinItemSchema).optional().default([]),
  options: z.record(z.any()).optional().default({}),
});

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

router.get("/models", async (_req, res, next) => {
  try {
    const models = await query<Record<string, any>>("SELECT * FROM mcu_models ORDER BY id ASC");
    res.json(
      models.map((m) => ({
        id: m.id, code: m.code, name: m.name, family: m.family,
        manufacturer: m.manufacturer, architecture: m.architecture, package: m.package,
        pin_count: m.pin_count, flash_kb: m.flash_kb, sram_kb: m.sram_kb,
        core_voltage: m.core_voltage, io_voltage: m.io_voltage,
        reference_manual_url: m.reference_manual_url, notes: m.notes,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.get("/models/:code", async (req, res, next) => {
  try {
    const mcu = await queryOne<Record<string, any>>("SELECT * FROM mcu_models WHERE code = ?", [req.params.code]);
    if (!mcu) {
      res.status(404).json({ detail: "MCU model not found" });
      return;
    }
    const pins = await query<Record<string, any>>("SELECT * FROM mcu_pins WHERE mcu_id = ? ORDER BY pin_number ASC", [mcu.id]);
    const mappings = await query<Record<string, any>>("SELECT * FROM peripheral_mappings WHERE mcu_id = ?", [mcu.id]);
    const byPin = new Map<number, Array<Record<string, any>>>();
    for (const mp of mappings) {
      const pid = Number(mp.pin_id);
      if (!byPin.has(pid)) byPin.set(pid, []);
      byPin.get(pid)!.push({
        peripheral_type: mp.peripheral_type,
        peripheral_instance: mp.peripheral_instance,
        signal_name: mp.signal_name,
        alternate_function: mp.alternate_function,
        restrictions: mp.restrictions,
      });
    }

    res.json({
      mcu: {
        id: mcu.id, code: mcu.code, name: mcu.name, family: mcu.family,
        manufacturer: mcu.manufacturer, architecture: mcu.architecture, package: mcu.package,
        pin_count: mcu.pin_count, flash_kb: mcu.flash_kb, sram_kb: mcu.sram_kb,
        core_voltage: mcu.core_voltage, io_voltage: mcu.io_voltage,
        reference_manual_url: mcu.reference_manual_url, notes: mcu.notes,
      },
      pins: pins.map((p) => ({
        id: p.id, pin_number: p.pin_number, pin_name: p.pin_name, gpio_name: p.gpio_name,
        port: p.port, default_function: p.default_function,
        direction_capabilities: parseJsonField(p.direction_capabilities, []),
        voltage_tolerance: p.voltage_tolerance, max_current_ma: p.max_current_ma,
        is_strapping: Boolean(p.is_strapping), is_reserved: Boolean(p.is_reserved),
        reserved_reason: p.reserved_reason, notes: p.notes,
        peripherals: byPin.get(Number(p.id)) || [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/validate", async (req, res, next) => {
  try {
    const parsed = validateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const mcu = await queryOne<Record<string, any>>("SELECT * FROM mcu_models WHERE code = ?", [parsed.data.mcu_code]);
    if (!mcu) {
      res.status(404).json({ detail: "MCU model not found" });
      return;
    }
    const pins = await query<Record<string, any>>("SELECT * FROM mcu_pins WHERE mcu_id = ?", [mcu.id]);
    const mappings = await query<Record<string, any>>("SELECT * FROM peripheral_mappings WHERE mcu_id = ?", [mcu.id]);
    res.json(validatePinAssignments(mcu, pins, mappings, parsed.data.assignments, parsed.data.options));
  } catch (err) {
    next(err);
  }
});

router.get("/assignments", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const rows = await query<Record<string, any>>(
      "SELECT * FROM pin_assignments WHERE user_id = ? ORDER BY updated_at DESC",
      [req.user!.id]
    );
    const mcus = await query<Record<string, any>>("SELECT id, code FROM mcu_models");
    const mcuMap = new Map(mcus.map((m) => [Number(m.id), m.code]));
    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        mcu_code: mcuMap.get(Number(r.mcu_id)) || "",
        project_id: r.project_id,
        assignments: parseJsonField(r.assignments_json, []),
        conflict_summary: parseJsonField(r.conflict_summary_json, {}),
        updated_at: r.updated_at,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post("/assignments", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = savePlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const mcu = await queryOne<Record<string, any>>("SELECT * FROM mcu_models WHERE code = ?", [parsed.data.mcu_code]);
    if (!mcu) {
      res.status(404).json({ detail: "MCU model not found" });
      return;
    }
    if (parsed.data.project_id !== null) {
      const proj = await queryOne("SELECT id FROM projects WHERE id = ? AND user_id = ?", [parsed.data.project_id, req.user!.id]);
      if (!proj) {
        res.status(404).json({ detail: "Project not found" });
        return;
      }
    }
    const pins = await query<Record<string, any>>("SELECT * FROM mcu_pins WHERE mcu_id = ?", [mcu.id]);
    const mappings = await query<Record<string, any>>("SELECT * FROM peripheral_mappings WHERE mcu_id = ?", [mcu.id]);
    const validation = validatePinAssignments(mcu, pins, mappings, parsed.data.assignments, parsed.data.options);

    const now = new Date().toISOString();
    const id = await insert(
      `INSERT INTO pin_assignments (user_id, project_id, mcu_id, name, assignments_json, conflict_summary_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user!.id, parsed.data.project_id, mcu.id, parsed.data.name, JSON.stringify(validation.assignments), JSON.stringify(validation.summary), now, now]
    );
    res.status(201).json({ id, name: parsed.data.name, validation });
  } catch (err) {
    next(err);
  }
});

router.delete("/assignments/:planId", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const pid = Number(req.params.planId);
    const pa = await queryOne("SELECT id FROM pin_assignments WHERE id = ? AND user_id = ?", [pid, req.user!.id]);
    if (!pa) {
      res.status(404).json({ detail: "Pin assignment plan not found" });
      return;
    }
    await execute("DELETE FROM pin_assignments WHERE id = ?", [pid]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.post("/export/:fmt", async (req, res, next) => {
  try {
    const parsed = validateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    const mcu = await queryOne<Record<string, any>>("SELECT * FROM mcu_models WHERE code = ?", [parsed.data.mcu_code]);
    if (!mcu) {
      res.status(404).json({ detail: "MCU model not found" });
      return;
    }
    const pins = await query<Record<string, any>>("SELECT * FROM mcu_pins WHERE mcu_id = ?", [mcu.id]);
    const mappings = await query<Record<string, any>>("SELECT * FROM peripheral_mappings WHERE mcu_id = ?", [mcu.id]);
    const result = validatePinAssignments(mcu, pins, mappings, parsed.data.assignments, parsed.data.options);
    const rows = result.assignments as Array<Record<string, any>>;
    const fmt = String(req.params.fmt || "").toLowerCase();

    if (fmt === "json") {
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", `attachment; filename="${mcu.code}_pinout.json"`);
      res.send(JSON.stringify(result, null, 2));
      return;
    }
    if (fmt === "csv") {
      const lines = [
        ["Pin #", "Pin Name", "GPIO", "Peripheral", "Instance", "Signal", "Direction", "Status", "Issues"].map(csvCell).join(","),
        ...rows.map((r) =>
          [r.pin_number, r.pin_name, r.gpio_name, r.peripheral_type, r.peripheral_instance, r.signal_name, r.direction, r.status, (r.issues || []).join("; ")]
            .map(csvCell)
            .join(",")
        ),
      ];
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename="${mcu.code}_pinout.csv"`);
      res.send(Buffer.from(lines.join("\n"), "utf-8"));
      return;
    }
    if (fmt === "xlsx") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet(mcu.code);
      ws.addRow(["Pin #", "Pin Name", "GPIO", "Peripheral", "Instance", "Signal", "Direction", "Status", "Issues"]);
      for (const r of rows) {
        ws.addRow([r.pin_number, r.pin_name, r.gpio_name, r.peripheral_type, r.peripheral_instance, r.signal_name, r.direction, r.status, (r.issues || []).join("; ")]);
      }
      const buf = Buffer.from(await wb.xlsx.writeBuffer());
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${mcu.code}_pinout.xlsx"`);
      res.send(buf);
      return;
    }
    if (fmt === "pdf") {
      const pdfBuf = await new Promise<Buffer>((resolve, reject) => {
        const doc = new PDFDocument({ size: "A4", margin: 36 });
        const chunks: Buffer[] = [];
        doc.on("data", (c) => chunks.push(Buffer.from(c)));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
        doc.fontSize(15).text(`ElectroDesk MCU Pinout Plan — ${mcu.name}`);
        doc.moveDown(0.3);
        doc.fontSize(10).text(
          `Summary: Valid=${result.summary.green}, Warnings=${result.summary.yellow}, Conflicts=${result.summary.red}`
        );
        doc.moveDown(0.6);
        for (const r of rows) {
          doc.fontSize(9).text(
            `Pin #${r.pin_number} (${r.pin_name} / ${r.gpio_name || "-"}) -> ${r.peripheral_type} (${r.peripheral_instance}) ${r.signal_name} [${r.direction}] | ${r.status}${(r.issues || []).length ? " | " + r.issues.join("; ") : ""}`
          );
        }
        doc.end();
      });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${mcu.code}_pinout.pdf"`);
      res.send(pdfBuf);
      return;
    }
    res.status(400).json({ detail: "Unsupported export format. Use csv, xlsx, pdf, or json." });
  } catch (err) {
    next(err);
  }
});

export default router;
