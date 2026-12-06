import { parseJsonField, query, queryOne } from "../db/database.js";
import { LLMProvider } from "./llmProvider.js";

function normalizePinFunc(func: string): string {
  const f = String(func).toUpperCase().trim();
  const aliases: Record<string, string> = {
    POWER_GND: "GND",
    VSS: "GND",
    "ADJ/GND": "GND",
    POWER_VCC: "VCC",
    VDD: "VCC",
    POWER_VIN: "VIN",
    OUT: "SW_OUT",
    GATE: "GATE",
    DRAIN: "DRAIN",
    SOURCE: "SOURCE",
  };
  return aliases[f] || f;
}

function normalizePackage(pkg: string): string {
  const p = String(pkg || "").toUpperCase().trim().split("(")[0].trim();
  if (p.startsWith("TO-220")) return "TO-220";
  if (p.startsWith("SOT-223")) return "SOT-223";
  if (p.startsWith("TO-263") || p === "D2PAK") return "TO-263";
  return p.replace(/[-\s]/g, "");
}

export function comparePinouts(
  origPins: Array<Record<string, any>>,
  candPins: Array<Record<string, any>>
): {
  pin_data_sufficient: boolean;
  exact_pin_match: boolean;
  pin_mapping: Array<Record<string, any>>;
  mismatches: string[];
} {
  if (!origPins.length || !candPins.length) {
    return {
      pin_data_sufficient: false,
      exact_pin_match: false,
      pin_mapping: [],
      mismatches: [
        "Pinout table missing for one or both components — pin-to-pin compatibility cannot be verified.",
      ],
    };
  }

  const origMap = new Map<number, Record<string, any>>();
  for (const p of origPins) if (p.pin !== undefined) origMap.set(Number(p.pin), p);

  const candMap = new Map<number, Record<string, any>>();
  for (const p of candPins) if (p.pin !== undefined) candMap.set(Number(p.pin), p);

  const allPins = [...new Set([...origMap.keys(), ...candMap.keys()])].sort((a, b) => a - b);
  const pinMapping: Array<Record<string, any>> = [];
  const mismatches: string[] = [];

  for (const pnum of allPins) {
    const op = origMap.get(pnum);
    const cp = candMap.get(pnum);
    const oFunc = op ? normalizePinFunc(op.func ?? op.name ?? "") : "MISSING";
    const cFunc = cp ? normalizePinFunc(cp.func ?? cp.name ?? "") : "MISSING";
    const matched = oFunc === cFunc && oFunc !== "MISSING";
    if (!matched) {
      mismatches.push(
        `Pin ${pnum}: ${op?.name ?? "N/A"} (${oFunc}) != ${cp?.name ?? "N/A"} (${cFunc})`
      );
    }
    pinMapping.push({
      pin: pnum,
      original_name: op?.name ?? "-",
      original_func: oFunc,
      candidate_name: cp?.name ?? "-",
      candidate_func: cFunc,
      match: matched,
    });
  }

  return {
    pin_data_sufficient: true,
    exact_pin_match: mismatches.length === 0,
    pin_mapping: pinMapping,
    mismatches,
  };
}

export function evaluateReplacementCandidate(
  orig: Record<string, any>,
  cand: Record<string, any>,
  requiredSpecs: Record<string, any> = {}
): Record<string, any> {
  const oSpecs = orig.specs || {};
  const cSpecs = parseJsonField<Record<string, any>>(cand.specs, {});
  const cPinout = parseJsonField<Array<Record<string, any>>>(cand.pinout, []);

  const oPkg = String(orig.package || "").toUpperCase().trim();
  const cPkg = String(cand.package || "").toUpperCase().trim();
  const oPkgNorm = normalizePackage(oPkg);
  const cPkgNorm = normalizePackage(cPkg);
  const samePackage = Boolean(oPkgNorm && cPkgNorm && oPkgNorm === cPkgNorm);

  const pinCmp = comparePinouts(orig.pinout || [], cPinout);

  const differences: string[] = [];
  let electricalDiffs = false;
  let criticalIncompatible = false;
  const comparisonRows: Array<Record<string, any>> = [];

  const specKeys: Array<[string, string, string]> = [
    ["vin_min_v", "Min Input Voltage (V)", "min"],
    ["vin_max_v", "Max Input Voltage (V)", "max"],
    ["vout_v", "Output Voltage (V)", "exact"],
    ["max_current_ma", "Max Output Current (mA)", "max"],
    ["dropout_v", "Dropout Voltage (V)", "lower_better"],
    ["vds_max_v", "Max Drain-Source Vds (V)", "max"],
    ["id_max_a", "Max Drain Current Id (A)", "max"],
    ["rds_on_mohm", "RDS(on) (mOhm)", "lower_better"],
    ["clock_mhz", "Max Clock (MHz)", "max"],
    ["temp_min_c", "Min Temp (C)", "min"],
    ["temp_max_c", "Max Temp (C)", "max"],
  ];

  for (const [key, label, rule] of specKeys) {
    const ov = oSpecs[key];
    const cv = cSpecs[key];
    if (ov !== undefined && ov !== null || cv !== undefined && cv !== null) {
      let status = "match";
      if (ov !== undefined && ov !== null && cv !== undefined && cv !== null && ov !== cv) {
        electricalDiffs = true;
        status = "different";
        if (rule === "exact" && Math.abs(Number(ov) - Number(cv)) > 0.05) {
          criticalIncompatible = true;
        }
        if (rule === "max" && Number(cv) < Number(ov) * 0.8) {
          differences.push(`${label}: candidate (${cv}) is lower than original (${ov})`);
        } else if (rule === "min" && Number(cv) > Number(ov)) {
          differences.push(`${label}: candidate min (${cv}) is higher/narrower than original (${ov})`);
        } else if (rule === "lower_better" && Number(cv) > Number(ov) * 1.5) {
          differences.push(`${label}: candidate (${cv}) has significantly higher impedance/drop than original (${ov})`);
        } else {
          differences.push(`${label}: original=${ov} vs candidate=${cv}`);
        }
      }
      comparisonRows.push({ parameter: label, original: ov ?? null, candidate: cv ?? null, status });
    }
  }

  if (!samePackage && oPkg && cPkg) {
    differences.push(`Package differs: ${oPkg} vs ${cPkg}`);
  }

  const reqV = requiredSpecs.min_voltage_v;
  if (reqV !== undefined && reqV !== null && reqV !== "") {
    const candV = cSpecs.vds_max_v ?? cSpecs.vin_max_v;
    if (candV !== undefined && candV !== null && Number(candV) < Number(reqV)) {
      criticalIncompatible = true;
      differences.push(`Does not meet required voltage rating (${reqV}V; candidate max=${candV}V)`);
    }
  }

  const reqIMa = requiredSpecs.min_current_ma;
  if (reqIMa !== undefined && reqIMa !== null && reqIMa !== "") {
    const candIMa = cSpecs.max_current_ma ?? (cSpecs.id_max_a ? Number(cSpecs.id_max_a) * 1000.0 : null);
    if (candIMa !== null && candIMa !== undefined && Number(candIMa) < Number(reqIMa)) {
      criticalIncompatible = true;
      differences.push(`Does not meet required current (${reqIMa} mA; candidate max=${candIMa} mA)`);
    }
  }

  const reqPkg = String(requiredSpecs.preferred_package || "").trim();
  if (reqPkg && normalizePackage(reqPkg) !== cPkgNorm) {
    differences.push(`Package (${cPkg}) differs from preferred package (${reqPkg})`);
  }

  const reqTemp = requiredSpecs.min_temp_max_c;
  if (reqTemp !== undefined && reqTemp !== null && reqTemp !== "" && cSpecs.temp_max_c !== undefined) {
    if (Number(cSpecs.temp_max_c) < Number(reqTemp)) {
      criticalIncompatible = true;
      differences.push(`Max operating temperature (${cSpecs.temp_max_c}°C) is below required ${reqTemp}°C`);
    }
  }

  let classification = "";
  let confidence = "Medium";

  if (!pinCmp.pin_data_sufficient) {
    confidence = "Low";
    if (samePackage && !criticalIncompatible) {
      classification = "Functionally equivalent alternative";
      differences.push("Pin-to-pin compatibility NOT verified due to incomplete pinout data.");
    } else if (!criticalIncompatible) {
      classification = "Alternative requiring PCB modifications";
    } else {
      classification = "Alternative requiring circuit redesign";
    }
  } else if (pinCmp.exact_pin_match && samePackage && !electricalDiffs && !criticalIncompatible) {
    classification = "Exact pin-to-pin replacement";
    confidence = "High";
  } else if (pinCmp.exact_pin_match && samePackage && !criticalIncompatible) {
    classification = "Pin-compatible replacement with electrical differences";
    confidence = "High";
  } else if (!criticalIncompatible) {
    classification = "Alternative requiring PCB modifications";
    confidence = "Medium";
  } else {
    classification = "Alternative requiring circuit redesign";
    confidence = "Medium";
  }

  if (["NRND", "Obsolete", "EOL"].includes(cand.lifecycle_status)) {
    differences.push(`Warning: candidate lifecycle is ${cand.lifecycle_status}`);
  }

  let considerations = "";
  if (classification === "Exact pin-to-pin replacement") {
    considerations = "Verified pinout and package match; still verify bypass capacitor ESR and thermal dissipation in target PCB.";
  } else if (classification === "Pin-compatible replacement with electrical differences") {
    considerations = "Pinout matches, but review voltage/current/dropout/timing deltas before drop-in substitution.";
  } else if (classification === "Functionally equivalent alternative") {
    considerations = "Verify pinout and footprint directly from manufacturer datasheet before PCB assembly.";
  } else if (classification === "Alternative requiring PCB modifications") {
    considerations = "Requires footprint or pin-routing changes on PCB; check external passives (feedback divider, decoupling).";
  } else {
    considerations = "Electrical architecture or voltage/pinout differs substantially; circuit redesign required.";
  }

  return {
    original_part: orig.part_number,
    suggested_replacement: cand.part_number,
    manufacturer: cand.manufacturer_name,
    package: cand.package,
    lifecycle_status: cand.lifecycle_status,
    classification,
    confidence_level: confidence,
    datasheet_url: cand.datasheet_url,
    comparison_table: comparisonRows,
    pin_mapping: pinCmp.pin_mapping,
    pin_mismatches: pinCmp.mismatches,
    differences,
    design_considerations: considerations,
    source_references: [
      { source: cand.source_name, url: cand.datasheet_url, verified_at: cand.last_verified_at || "" },
    ],
  };
}

export async function findIcReplacements(params: {
  partNumber: string;
  manufacturer?: string;
  datasheetId?: number | null;
  requiredSpecs?: Record<string, any>;
  application?: string;
  llm?: LLMProvider;
}): Promise<Record<string, any>> {
  const q = params.partNumber.trim().toUpperCase();
  const origComp = await queryOne<Record<string, any>>(
    "SELECT * FROM components WHERE UPPER(part_number) LIKE ? LIMIT 1",
    [`%${q}%`]
  );

  let origData: Record<string, any> | null = null;
  if (origComp) {
    origData = {
      part_number: origComp.part_number,
      manufacturer: origComp.manufacturer_name,
      category: origComp.category,
      package: origComp.package,
      specs: parseJsonField<Record<string, any>>(origComp.specs, {}),
      pinout: parseJsonField<Array<Record<string, any>>>(origComp.pinout, []),
      lifecycle_status: origComp.lifecycle_status,
      source: origComp.source_name,
    };
  } else if (params.datasheetId) {
    const ds = await queryOne<Record<string, any>>("SELECT * FROM datasheets WHERE id = ?", [
      params.datasheetId,
    ]);
    if (ds) {
      const summary = parseJsonField<Record<string, any>>(ds.summary_json, {});
      origData = {
        part_number: ds.part_number || params.partNumber,
        manufacturer: ds.manufacturer || params.manufacturer || "",
        category: ds.category,
        package: ds.package,
        specs: summary.category_specs || {},
        pinout: [],
        lifecycle_status: "Unknown",
        source: `Uploaded Datasheet: ${ds.original_filename}`,
      };
    }
  }

  if (!origData) {
    return {
      original_part: params.partNumber,
      verified: false,
      message: `Component '${params.partNumber}' was not found in the verified catalog and no datasheet was provided. Compatibility cannot be verified without verified pinout and electrical specifications.`,
      recommendations: [],
    };
  }

  const candidates = await query<Record<string, any>>(
    "SELECT * FROM components WHERE category = ? AND part_number != ?",
    [origData.category, origData.part_number]
  );

  const evaluated = candidates.map((cand) =>
    evaluateReplacementCandidate(origData!, cand, params.requiredSpecs || {})
  );

  const tierOrder: Record<string, number> = {
    "Exact pin-to-pin replacement": 0,
    "Pin-compatible replacement with electrical differences": 1,
    "Functionally equivalent alternative": 2,
    "Alternative requiring PCB modifications": 3,
    "Alternative requiring circuit redesign": 4,
  };

  evaluated.sort((a, b) => {
    const ta = tierOrder[a.classification] ?? 5;
    const tb = tierOrder[b.classification] ?? 5;
    if (ta !== tb) return ta - tb;
    return (a.lifecycle_status !== "Active" ? 1 : 0) - (b.lifecycle_status !== "Active" ? 1 : 0);
  });

  let aiNotes: string | null = null;
  if (params.llm && params.llm.isLlmConfigured && evaluated.length) {
    const topSummary = evaluated
      .slice(0, 4)
      .map((r) => `- ${r.suggested_replacement} (${r.classification}): diffs=${JSON.stringify(r.differences)}`)
      .join("\n");
    aiNotes = await params.llm.complete(
      "You are a senior hardware engineer reviewing IC replacements. Summarize application risks strictly from the verified comparison data provided. Do not invent pinouts or specs.",
      `Original: ${origData.part_number} (${origData.category}, ${origData.package})\nApplication: ${params.application || "General"}\nCandidates:\n${topSummary}`,
      0.1,
      450
    );
  }

  return {
    original_part: origData.part_number,
    original_details: origData,
    verified: true,
    ai_engineering_notes: aiNotes,
    recommendations: evaluated,
  };
}
