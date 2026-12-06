import { parseJsonField, query } from "../db/database.js";
import { runCalculation } from "./calculatorEngine.js";
import { retrieveRelevantChunks, type StoredChunk } from "./datasheetService.js";
import { LLMProvider, tokenizeTechnicalText } from "./llmProvider.js";
import { runPcbCalculation } from "./pcbEngine.js";

function detectAndRunCalculations(queryText: string): Array<Record<string, any>> {
  const q = queryText.toLowerCase();
  const results: Array<Record<string, any>> = [];

  if (q.includes("led") && (q.includes("resistor") || q.includes("ohm") || q.includes("ma") || /\bv\b/.test(q))) {
    let vSup = 5.0;
    let vF = 2.0;
    let iMa = 20.0;
    const mv = [...q.matchAll(/(\d+(?:\.\d+)?)\s*v\b/g)].map((m) => Number(m[1]));
    if (mv.length) {
      mv.sort((a, b) => b - a);
      vSup = mv[0];
      if (mv.length > 1 && mv[1] < vSup) vF = mv[1];
    }
    const mi = q.match(/(\d+(?:\.\d+)?)\s*ma\b/);
    if (mi) iMa = Number(mi[1]);
    if (vSup > vF) {
      const res = runCalculation("led_resistor", {
        supply_voltage: vSup,
        led_forward_voltage: vF,
        led_current: iMa,
      });
      res.assumptions = [`Assumed V_supply=${vSup}V, LED V_f=${vF}V, I_f=${iMa}mA`];
      results.push(res);
    }
  }

  if (q.includes("battery") && (q.includes("backup") || q.includes("runtime") || q.includes("last") || /\bah\b/.test(q) || /\bmah\b/.test(q))) {
    let capAh = 2.5;
    let vNom = 12.0;
    let pW = 10.0;
    const mmah = q.match(/(\d+(?:\.\d+)?)\s*mah\b/);
    const mah = q.match(/(\d+(?:\.\d+)?)\s*ah\b/);
    if (mmah) capAh = Number(mmah[1]) / 1000.0;
    else if (mah) capAh = Number(mah[1]);
    const mv = q.match(/(\d+(?:\.\d+)?)\s*v\b/);
    if (mv) vNom = Number(mv[1]);
    const mw = q.match(/(\d+(?:\.\d+)?)\s*w\b/);
    if (mw) pW = Number(mw[1]);
    const chem = q.includes("lifepo4") ? "lifepo4" : q.includes("lead") || vNom >= 11.5 ? "lead-acid" : "li-ion";
    const res = runCalculation("battery_backup_time", {
      chemistry: chem,
      capacity_ah: capAh,
      nominal_voltage: vNom,
      load_power_w: pW,
    });
    res.assumptions = [`Assumed ${chem}, ${capAh}Ah, ${vNom}V, ${pW}W load`];
    results.push(res);
  }

  if (q.includes("trace width") || (q.includes("pcb") && q.includes("trace"))) {
    const ma = q.match(/(\d+(?:\.\d+)?)\s*a\b/);
    const curr = ma ? Number(ma[1]) : 2.0;
    const res = runPcbCalculation("trace_width", {
      current_a: curr,
      copper_oz: 1.0,
      temp_rise_c: 10.0,
      trace_length_mm: 50.0,
      layer: "external",
    });
    const resObj: Record<string, any> = {
      ...res,
      assumptions: [`Assumed ${curr}A, 1 oz copper, 10C rise, external layer, 50mm length`],
    };
    results.push(resObj);
  }

  if (q.includes("voltage divider") || (q.includes("divider") && /\bv\b/.test(q))) {
    const mv = q.match(/(\d+(?:\.\d+)?)\s*v\b/);
    const mr = [...q.matchAll(/(\d+(?:\.\d+)?)\s*(kohm|k\b|mohm|ohm)/g)];
    if (mv && mr.length >= 2) {
      const vin = Number(mv[1]);
      const parseU = (u: string) => (u.startsWith("k") ? "kOhm" : u.startsWith("m") ? "MOhm" : "Ohm");
      const r1V = Number(mr[0][1]);
      const r1U = parseU(mr[0][2]);
      const r2V = Number(mr[1][1]);
      const r2U = parseU(mr[1][2]);
      const res = runCalculation("voltage_divider", {
        v_in: vin, r1: r1V, r1_unit: r1U, r2: r2V, r2_unit: r2U,
      });
      res.assumptions = [`Assumed R1=${r1V}${r1U} (top), R2=${r2V}${r2U} (bottom), unloaded`];
      results.push(res);
    }
  }

  const hasOhmHint =
    q.includes("ohm") ||
    (/\bv\b/.test(q) && (/\b(kohm|ohm|ma|a)\b/.test(q) || /\b\d+(?:\.\d+)?k\b/.test(q)));
  if (hasOhmHint && !q.includes("led") && !q.includes("divider") && !q.includes("battery") && !q.includes("trace")) {
    const mv = q.match(/(\d+(?:\.\d+)?)\s*v\b/);
    const mr = q.match(/(\d+(?:\.\d+)?)\s*(kohm|k|ohm)\b/);
    const mi = q.match(/(\d+(?:\.\d+)?)\s*(ma|a)\b/);
    const inp: Record<string, any> = {};
    if (mv) {
      inp.voltage = Number(mv[1]);
      inp.voltage_unit = "V";
    }
    if (mr) {
      inp.resistance = Number(mr[1]);
      inp.resistance_unit = mr[2].startsWith("k") ? "kOhm" : "Ohm";
    }
    if (mi) {
      inp.current = Number(mi[1]);
      inp.current_unit = mi[2] === "ma" ? "mA" : "A";
    }
    if (Object.keys(inp).length >= 4) {
      const res = runCalculation("ohms_law", inp);
      res.assumptions = ["Linear DC resistive element"];
      results.push(res);
    }
  }

  return results;
}

function checkElectricalWarnings(
  queryText: string,
  matchedComponents: Array<Record<string, any>>
): string[] {
  const q = queryText.toLowerCase();
  const warnings: string[] = [];
  if (q.includes("5v") && (q.includes("esp32") || q.includes("stm32") || q.includes("rp2040") || q.includes("3.3v"))) {
    warnings.push(
      "VOLTAGE COMPATIBILITY RISK: ESP32, ESP32-S3, and RP2040 GPIOs are strictly 3.3V and NOT 5V-tolerant. " +
        "Connecting a 5V logic output directly risks permanent ESD/gate-oxide damage. Use a bidirectional BSS138/TXS0108E level shifter or resistor divider (for unidirectional signals)."
    );
  }
  if (q.includes("ams1117") && q.includes("12v")) {
    warnings.push(
      "THERMAL WARNING: Dropping 12V to 3.3V through a linear AMS1117 at >250mA dissipates >2.1W, exceeding SOT-223 thermal limits without a large copper pour. Use a buck converter (e.g., LM2596/TPS54302)."
    );
  }
  for (const c of matchedComponents) {
    if (["NRND", "Obsolete", "EOL"].includes(c.lifecycle_status)) {
      warnings.push(`LIFECYCLE WARNING: ${c.part_number} is marked ${c.lifecycle_status}. Avoid for new designs.`);
    }
  }
  return warnings;
}

export async function consultAssistant(params: {
  queryText: string;
  llm: LLMProvider;
  datasheetId?: number | null;
  userId?: number | null;
  contextModule?: string;
  fallbackDatasheet?: {
    original_filename: string;
    chunks: Array<{ page_number: number; section_title: string; content: string }>;
  } | null;
}): Promise<Record<string, any>> {
  const calcs = detectAndRunCalculations(params.queryText);
  const allComps = await query<Record<string, any>>("SELECT * FROM components");
  const qUp = params.queryText.toUpperCase();
  const matchedComps = allComps
    .filter(
      (c) =>
        qUp.includes(String(c.part_number).toUpperCase()) ||
        qUp.includes(String(c.part_number).split("-")[0].toUpperCase())
    )
    .slice(0, 4);

  const citations: Array<Record<string, any>> = [];
  let dsContext = "";

  const targetDsIds: number[] = [];
  if (params.datasheetId) {
    targetDsIds.push(params.datasheetId);
  } else if (params.userId !== null && params.userId !== undefined) {
    const userSheets = await query<Record<string, any>>(
      "SELECT id, part_number, original_filename FROM datasheets WHERE user_id = ? ORDER BY created_at DESC LIMIT 5",
      [params.userId]
    );
    const matchedSheets = userSheets.filter((s) => {
      const pn = String(s.part_number || "").toUpperCase();
      const fn = String(s.original_filename || "").toUpperCase();
      return (pn && qUp.includes(pn)) || (fn && qUp.includes(fn.replace(/\.PDF$/i, "")));
    });
    if (matchedSheets.length > 0) {
      targetDsIds.push(Number(matchedSheets[0].id));
    } else if (userSheets.length > 0 && !calcs.length && !matchedComps.length) {
      targetDsIds.push(Number(userSheets[0].id));
    }
  }

  for (const dsId of targetDsIds) {
    const dsRows = await query<Record<string, any>>("SELECT * FROM datasheets WHERE id = ?", [dsId]);
    const ds = dsRows[0];
    if (ds && (params.userId === null || params.userId === undefined || Number(ds.user_id) === params.userId)) {
      const rawChunks = await query<Record<string, any>>(
        "SELECT page_number, section_title, content, tokens_json, embedding_json FROM datasheet_extracts WHERE datasheet_id = ?",
        [ds.id]
      );
      const chunks: StoredChunk[] = rawChunks.map((r) => ({
        page_number: Number(r.page_number),
        section_title: r.section_title,
        content: r.content,
        tokens: parseJsonField<Record<string, number>>(r.tokens_json, {}),
        embedding: parseJsonField<number[] | null>(r.embedding_json, null),
      }));
      const top = await retrieveRelevantChunks(params.queryText, chunks, params.llm, 4);
      for (const { chunk } of top) {
        citations.push({
          source: `${ds.original_filename} [Page ${chunk.page_number}]`,
          page_number: chunk.page_number,
          excerpt: chunk.content.slice(0, 240),
        });
        dsContext += `\n[Datasheet ${ds.original_filename} Page ${chunk.page_number}]\n${chunk.content.slice(0, 700)}\n`;
      }
    }
  }

  if (!dsContext && params.fallbackDatasheet?.chunks?.length) {
    const fbChunks: StoredChunk[] = params.fallbackDatasheet.chunks.map((c) => ({
      page_number: c.page_number,
      section_title: c.section_title || `Page ${c.page_number}`,
      content: c.content,
      tokens: tokenizeTechnicalText(c.content),
      embedding: null,
    }));
    const top = await retrieveRelevantChunks(params.queryText, fbChunks, params.llm, 4);
    for (const { chunk } of top) {
      citations.push({
        source: `${params.fallbackDatasheet.original_filename} [Page ${chunk.page_number}]`,
        page_number: chunk.page_number,
        excerpt: chunk.content.slice(0, 240),
      });
      dsContext += `\n[Datasheet ${params.fallbackDatasheet.original_filename} Page ${chunk.page_number}]\n${chunk.content.slice(0, 700)}\n`;
    }
  }

  const warnings = checkElectricalWarnings(params.queryText, matchedComps);

  let compContext = "";
  for (const c of matchedComps) {
    citations.push({
      source: `Verified Component Catalog: ${c.part_number} (${c.manufacturer_name})`,
      url: c.datasheet_url,
      lifecycle: c.lifecycle_status,
    });
    compContext += `\n- ${c.part_number} (${c.manufacturer_name}), Package: ${c.package}, Lifecycle: ${c.lifecycle_status}, Specs: ${c.specs}\n`;
  }

  let calcContext = "";
  for (const calc of calcs) {
    calcContext += `\n- ${calc.title}: Formula \`${calc.formula}\` -> Outputs: ${JSON.stringify(calc.outputs)} (Assumptions: ${JSON.stringify(calc.assumptions || [])})\n`;
  }

  if (params.llm.isLlmConfigured) {
    const systemPrompt =
      "You are ElectroDesk AI Engineering Assistant. Provide concise, accurate electronics engineering guidance. " +
      "RULES: 1) Use ONLY the verified component specs, datasheet excerpts, and deterministic calculation outputs provided below for numbers and specifications. " +
      "2) Show formulas and explicitly state assumptions. 3) Highlight electrical compatibility, thermal, and lifecycle risks. " +
      "4) Never invent component pinouts or ratings not provided or known with high certainty; say when data is insufficient.";
    const userPrompt =
      `Module context: ${params.contextModule || "global"}\nUser Question: ${params.queryText}\n\n` +
      `Deterministic Calculations:${calcContext || " None"}\n` +
      `Verified Catalog Data:${compContext || " None"}\n` +
      `Uploaded Datasheet Excerpts:${dsContext || " None"}\n` +
      `Safety Warnings:${warnings.length ? JSON.stringify(warnings) : " None"}`;
    const llmReply = await params.llm.complete(systemPrompt, userPrompt, 0.1);
    if (llmReply) {
      return {
        answer: llmReply,
        citations,
        calculations: calcs,
        warnings,
        mode: "llm_grounded",
      };
    }
  }

  const sections: string[] = [];
  if (warnings.length) {
    sections.push("**Electrical & Lifecycle Warnings:**\n" + warnings.map((w) => `- ${w}`).join("\n"));
  }
  if (calcs.length) {
    for (const calc of calcs) {
      const stepsTxt = (calc.steps || []).map((s: string) => `  - ${s}`).join("\n");
      sections.push(
        `**${calc.title}** (Deterministic Formula Engine)\n- Formula: \`${calc.formula}\`\n- Assumptions: ${(calc.assumptions || []).join(", ")}\n${stepsTxt}`
      );
    }
  }
  if (matchedComps.length) {
    const compLines = matchedComps.map(
      (c) => `- **${c.part_number}** (${c.manufacturer_name}, ${c.package}, Lifecycle: \`${c.lifecycle_status}\`): ${c.description}`
    );
    sections.push("**Verified Component Reference Data:**\n" + compLines.join("\n"));
  }
  if (citations.length && dsContext) {
    const dsLines = citations
      .filter((c) => String(c.source || "").includes("Page"))
      .map((c) => `- **${c.source}**: ${c.excerpt}`);
    if (dsLines.length) {
      sections.push("**Relevant Datasheet Excerpts:**\n" + dsLines.join("\n"));
    }
  }

  if (!sections.length) {
    const isGreeting = /^(hi|hello|hey|help|yo|greetings)\b/i.test(params.queryText.trim());
    if (isGreeting) {
      sections.push(
        "Hello! I'm **ElectroDesk AI Assistant** (grounded in deterministic engineering formulas, component catalog records, and your uploaded datasheets).\n\n" +
          "You can ask me:\n" +
          "- **Calculations:** `LED resistor for 5V 20mA`, `battery backup 12V 7Ah 15W`, `PCB trace width 3A`, `voltage divider 5V 10k 10k`\n" +
          "- **Datasheet Q&A:** Upload or select a datasheet (e.g., `LM340`, `LM7805`, `STM32`) and ask about ratings, dropout voltage, or pinout\n" +
          "- **Compatibility & Parts:** `Can I connect 5V sensor to ESP32?` or ask about parts like `AMS1117-3.3`, `ESP32-WROOM-32`, `IRLZ44N`"
      );
    } else {
      sections.push(
        "No matching component, uploaded datasheet excerpt, or deterministic formula trigger was detected for this query in offline mode. " +
          "Try including a part number (e.g., `ESP32-WROOM-32`, `AMS1117-3.3`, `IRLZ44N`), selecting an uploaded datasheet, asking a calculation " +
          "(e.g., `LED resistor 5V 20mA` or `battery backup 12V 7Ah 10W`), or configuring an LLM API key in **Settings** for full conversational synthesis."
      );
    }
  }

  return {
    answer: sections.join("\n\n"),
    citations,
    calculations: calcs,
    warnings,
    mode: "deterministic_grounded",
  };
}
