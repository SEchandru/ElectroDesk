import { Router } from "express";
import { z } from "zod";
import { parseJsonField, query, queryOne } from "../db/database.js";
import { type AuthedRequest, decryptSecret, resolveWorkspaceUser } from "../security.js";
import { getIndiaSupplierListings } from "../services/componentService.js";
import { LLMProvider } from "../services/llmProvider.js";
import { findIcReplacements } from "../services/replacementService.js";

const router = Router();

const replacementSchema = z.object({
  part_number: z.string().trim().min(2).max(150),
  manufacturer: z.string().optional().default(""),
  datasheet_id: z.number().int().nullable().optional().default(null),
  application: z.string().optional().default(""),
  required_specs: z.record(z.any()).optional().default({}),
});

async function getSupplierKeys(userId?: number): Promise<[string, string, string]> {
  if (!userId) return ["", "", ""];
  const us = await queryOne<Record<string, any>>("SELECT * FROM user_settings WHERE user_id = ?", [userId]);
  if (!us) return ["", "", ""];
  return [
    decryptSecret(us.mouser_api_key_enc || ""),
    decryptSecret(us.digikey_client_id_enc || ""),
    decryptSecret(us.digikey_client_secret_enc || ""),
  ];
}

router.get("/search", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const term = String(req.query.q || "").trim();
    const category = String(req.query.category || "").trim();
    const pkg = String(req.query.package || "").trim();
    const lifecycleStatus = String(req.query.lifecycle_status || "").trim();
    const minVoltageV = req.query.min_voltage_v !== undefined && req.query.min_voltage_v !== "" ? Number(req.query.min_voltage_v) : null;
    const minCurrentMa = req.query.min_current_ma !== undefined && req.query.min_current_ma !== "" ? Number(req.query.min_current_ma) : null;

    let sql = "SELECT * FROM components WHERE 1=1";
    const params: unknown[] = [];
    if (term) {
      const like = `%${term.toLowerCase()}%`;
      sql += " AND (LOWER(part_number) LIKE ? OR LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(manufacturer_name) LIKE ?)";
      params.push(like, like, like, like);
    }
    if (category) {
      sql += " AND LOWER(category) LIKE ?";
      params.push(`%${category.toLowerCase()}%`);
    }
    if (pkg) {
      sql += " AND LOWER(package) LIKE ?";
      params.push(`%${pkg.toLowerCase()}%`);
    }
    if (lifecycleStatus) {
      sql += " AND LOWER(lifecycle_status) = ?";
      params.push(lifecycleStatus.toLowerCase());
    }
    sql += " LIMIT 50";

    const candidates = await query<Record<string, any>>(sql, params);
    const matches: Array<Record<string, any>> = [];
    for (const c of candidates) {
      const sp = parseJsonField<Record<string, any>>(c.specs, {});
      if (minVoltageV !== null && Number.isFinite(minVoltageV)) {
        const vmax = sp.vin_max_v ?? sp.vds_max_v ?? sp.vout_v;
        if (vmax !== undefined && vmax !== null && Number(vmax) < minVoltageV) continue;
      }
      if (minCurrentMa !== null && Number.isFinite(minCurrentMa)) {
        const imax = sp.max_current_ma ?? (sp.id_max_a ? Number(sp.id_max_a) * 1000.0 : null);
        if (imax !== null && imax !== undefined && Number(imax) < minCurrentMa) continue;
      }
      matches.push(c);
      if (matches.length >= 20) break;
    }

    const [mKey, dkId, dkSec] = await getSupplierKeys(req.user?.id);
    const primaryPn = matches[0]?.part_number || term || "ESP32-WROOM-32";
    const listings = await getIndiaSupplierListings(primaryPn, mKey, dkId, dkSec);

    let alternatives: Array<Record<string, any>> = [];
    if (matches.length) {
      const rep = await findIcReplacements({ partNumber: matches[0].part_number });
      alternatives = (rep.recommendations || []).slice(0, 5);
    }

    res.json({
      query: term,
      matches: matches.map((c) => ({
        id: c.id,
        part_number: c.part_number,
        manufacturer: c.manufacturer_name,
        name: c.name,
        category: c.category,
        package: c.package,
        description: c.description,
        datasheet_url: c.datasheet_url,
        lifecycle_status: c.lifecycle_status,
        specs: parseJsonField(c.specs, {}),
        pinout: parseJsonField(c.pinout, []),
        source_name: c.source_name,
        last_verified_at: c.last_verified_at || "",
      })),
      supplier_listings: listings,
      alternatives,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/replace", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = replacementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues });
      return;
    }
    let llm = new LLMProvider();
    if (req.user) {
      const us = await queryOne<Record<string, any>>("SELECT * FROM user_settings WHERE user_id = ?", [req.user.id]);
      if (us) {
        llm = new LLMProvider(us.llm_provider, decryptSecret(us.llm_api_key_enc || ""), us.llm_model);
      }
    }
    const result = await findIcReplacements({
      partNumber: parsed.data.part_number,
      manufacturer: parsed.data.manufacturer,
      datasheetId: parsed.data.datasheet_id,
      requiredSpecs: parsed.data.required_specs,
      application: parsed.data.application,
      llm,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get("/:partNumber", resolveWorkspaceUser, async (req: AuthedRequest, res, next) => {
  try {
    const pn = String(req.params.partNumber).trim();
    const comp = await queryOne<Record<string, any>>(
      "SELECT * FROM components WHERE UPPER(part_number) = UPPER(?) LIMIT 1",
      [pn]
    );
    if (!comp) {
      res.status(404).json({ detail: `Component '${pn}' not found in reference catalog.` });
      return;
    }
    const [mKey, dkId, dkSec] = await getSupplierKeys(req.user?.id);
    const listings = await getIndiaSupplierListings(comp.part_number, mKey, dkId, dkSec);
    const rep = await findIcReplacements({ partNumber: comp.part_number });
    res.json({
      component: {
        id: comp.id,
        part_number: comp.part_number,
        manufacturer: comp.manufacturer_name,
        name: comp.name,
        category: comp.category,
        package: comp.package,
        description: comp.description,
        datasheet_url: comp.datasheet_url,
        lifecycle_status: comp.lifecycle_status,
        specs: parseJsonField(comp.specs, {}),
        pinout: parseJsonField(comp.pinout, []),
        source_name: comp.source_name,
      },
      supplier_listings: listings,
      alternatives: rep.recommendations || [],
    });
  } catch (err) {
    next(err);
  }
});

export default router;
