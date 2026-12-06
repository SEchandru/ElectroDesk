import { parse as parseCsv } from "csv-parse/sync";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { execute, insert, parseJsonField, queryOne } from "../db/database.js";
import { getIndiaSupplierListings } from "./componentService.js";
import { findIcReplacements } from "./replacementService.js";

const COLUMN_ALIASES: Record<string, string[]> = {
  reference_designator: ["ref", "refdes", "reference", "reference designator", "designator", "designators"],
  part_number: ["part number", "mpn", "part_number", "part#", "part no", "manufacturer part number", "mfr part"],
  manufacturer: ["manufacturer", "mfg", "mfr", "brand", "make"],
  description: ["description", "desc", "comment", "value", "specification"],
  quantity: ["qty", "quantity", "count", "q'ty"],
  package: ["package", "footprint", "case", "pkg"],
  supplier: ["supplier", "vendor", "distributor", "source"],
};

export function autoDetectColumns(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const norm = headers.filter(Boolean).map((h) => ({ raw: h, low: h.trim().toLowerCase() }));

  for (const [canonical, aliases] of Object.entries(COLUMN_ALIASES)) {
    for (const h of norm) {
      if (aliases.includes(h.low)) {
        mapping[canonical] = h.raw;
        break;
      }
    }
    if (!mapping[canonical]) {
      for (const h of norm) {
        if (aliases.some((a) => h.low.includes(a))) {
          mapping[canonical] = h.raw;
          break;
        }
      }
    }
  }
  return mapping;
}

export async function parseBomBytes(
  content: Buffer,
  filename: string
): Promise<{ headers: string[]; rows: Array<Record<string, any>> }> {
  const ext = filename.toLowerCase().split(".").pop() || "";
  if (ext === "csv") {
    let text = content.toString("utf-8");
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const records = parseCsv(text, {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
      trim: true,
    }) as Array<Record<string, any>>;
    if (!records.length) {
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length) {
        const headerRows = parseCsv(lines[0], { trim: true }) as string[][];
        return { headers: headerRows[0] || [], rows: [] };
      }
      return { headers: [], rows: [] };
    }
    const headers = Object.keys(records[0]);
    const rows = records.filter((r) =>
      Object.values(r).some((v) => String(v ?? "").trim() !== "")
    );
    return { headers, rows };
  }

  if (ext === "xlsx" || ext === "xlsm") {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(content as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) return { headers: [], rows: [] };

    const allRows: unknown[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals = (row.values as unknown[]).slice(1);
      allRows.push(vals);
    });
    if (!allRows.length) return { headers: [], rows: [] };

    let headerIdx = 0;
    for (let i = 0; i < Math.min(allRows.length, 10); i++) {
      const nonEmpty = allRows[i].filter((c) => c !== null && c !== undefined && String(c).trim() !== "").length;
      if (nonEmpty >= 2) {
        headerIdx = i;
        break;
      }
    }
    const headers = allRows[headerIdx].map((c, i) =>
      c !== null && c !== undefined && String(c).trim() ? String(c).trim() : `Col_${i}`
    );
    const rows: Array<Record<string, any>> = [];
    for (let r = headerIdx + 1; r < allRows.length; r++) {
      const row = allRows[r];
      if (!row.some((c) => c !== null && c !== undefined && String(c).trim() !== "")) continue;
      const obj: Record<string, any> = {};
      for (let i = 0; i < headers.length; i++) {
        obj[headers[i]] = row[i] ?? "";
      }
      rows.push(obj);
    }
    return { headers, rows };
  }

  throw new Error("Unsupported BOM file type. Upload .csv or .xlsx");
}

function extractMappedRow(
  row: Record<string, any>,
  mapping: Record<string, string>,
  idx: number
) {
  const getVal = (field: string, fallback = ""): string => {
    const col = mapping[field];
    if (col && row[col] !== undefined && row[col] !== null) {
      return String(row[col]).trim();
    }
    return fallback;
  };
  const qtyParsed = Number.parseFloat(getVal("quantity", "1"));
  const quantity = Number.isFinite(qtyParsed) ? Math.max(1, Math.trunc(qtyParsed)) : 1;

  return {
    row_number: idx,
    reference_designator: getVal("reference_designator"),
    part_number: getVal("part_number"),
    manufacturer: getVal("manufacturer"),
    description: getVal("description"),
    quantity,
    package: getVal("package"),
    supplier: getVal("supplier"),
  };
}

export async function processBomBackground(
  bomId: number,
  rows: Array<Record<string, any>>,
  mapping: Record<string, string>,
  mouserKey = "",
  digikeyId = "",
  digikeySecret = ""
): Promise<void> {
  try {
    const bom = await queryOne<Record<string, any>>("SELECT * FROM bom_uploads WHERE id = ?", [bomId]);
    if (!bom) return;

    await execute("UPDATE bom_uploads SET status = 'processing', total_items = ? WHERE id = ?", [rows.length, bomId]);

    const counts: Record<string, number> = { GREEN: 0, YELLOW: 0, ORANGE: 0, RED: 0, GRAY: 0 };
    const total = Math.max(rows.length, 1);
    const now = new Date().toISOString();
    const listingsCache = new Map<string, Array<Record<string, any>>>();
    const altCache = new Map<string, Array<Record<string, any>>>();

    for (let i = 0; i < rows.length; i++) {
      const idx = i + 1;
      const mapped = extractMappedRow(rows[i], mapping, idx);
      const pn = mapped.part_number;

      if (!pn) {
        await insert(
          `INSERT INTO bom_items (bom_id, row_number, reference_designator, part_number, manufacturer, description, quantity, package, supplier, lifecycle_status, risk_level, available_suppliers_json, estimated_lead_time, single_source_risk, alternatives_json, datasheet_url, source_links_json, analysis_explanation, data_source, last_checked_at)
           VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, 'Unknown', 'GRAY', '[]', 'Unknown', 0, '[]', '', '[]', 'Missing Part Number in mapped BOM row.', 'BOM Parser', ?)`,
          [bomId, mapped.row_number, mapped.reference_designator, mapped.manufacturer, mapped.description, mapped.quantity, mapped.package, mapped.supplier, now]
        );
        counts.GRAY++;
        await execute("UPDATE bom_uploads SET progress_pct = ? WHERE id = ?", [Math.trunc((idx / total) * 100), bomId]);
        continue;
      }

      const comp = await queryOne<Record<string, any>>(
        "SELECT * FROM components WHERE UPPER(part_number) = UPPER(?) LIMIT 1",
        [pn]
      );
      const lcRec = await queryOne<Record<string, any>>(
        "SELECT * FROM lifecycle_records WHERE UPPER(part_number) = UPPER(?) LIMIT 1",
        [pn]
      );

      const pnKey = pn.toUpperCase();
      if (!listingsCache.has(pnKey)) {
        listingsCache.set(
          pnKey,
          await getIndiaSupplierListings(pn, mouserKey, digikeyId, digikeySecret)
        );
      }
      const listings = listingsCache.get(pnKey)!;
      const verifiedInStock = listings.filter((l) => l.is_verified_api && l.stock_status === "In stock");
      const apiLifecycles = listings.map((l) => l.lifecycle_status).filter(Boolean);

      let lifecycleStatus = "Unknown";
      let dataSource = "Unverified (No API key / not in reference catalog)";
      let datasheetUrl = comp?.datasheet_url || "";
      const mfg = mapped.manufacturer || comp?.manufacturer_name || "";

      if (apiLifecycles.length) {
        lifecycleStatus = apiLifecycles[0];
        dataSource = "Authorized Distributor API";
      } else if (comp) {
        lifecycleStatus = comp.lifecycle_status;
        dataSource = comp.source_name;
      } else if (lcRec) {
        lifecycleStatus = lcRec.lifecycle_status;
        dataSource = lcRec.source_name;
      }

      if (!datasheetUrl) {
        for (const l of listings) {
          if (l.datasheet_url) {
            datasheetUrl = l.datasheet_url;
            break;
          }
        }
      }

      const lcNorm = lifecycleStatus.toLowerCase();
      let singleSource = verifiedInStock.length === 1;
      let risk = "GRAY";
      let explanation = "";

      if (["obsolete", "eol", "discontinued", "end of life"].some((k) => lcNorm.includes(k))) {
        risk = "RED";
        explanation = `Part is ${lifecycleStatus} per ${dataSource}. Immediate replacement required before manufacturing.`;
      } else if (lcNorm.includes("nrnd") || lcNorm.includes("not recommended")) {
        risk = "ORANGE";
        explanation = `Part is NRND (Not Recommended for New Designs) per ${dataSource}. Plan migration to an active replacement.`;
      } else if (lcNorm.includes("active")) {
        if (verifiedInStock.length >= 2) {
          risk = "GREEN";
          explanation = `Active lifecycle and verified in stock across ${verifiedInStock.length} authorized distributors.`;
        } else if (verifiedInStock.length === 1) {
          risk = "YELLOW";
          singleSource = true;
          explanation = `Active lifecycle, but verified stock found at only 1 distributor (${verifiedInStock[0].supplier_name}) — single-source risk.`;
        } else {
          risk = "YELLOW";
          explanation = `Lifecycle is Active per ${dataSource}, but real-time distributor inventory/lead time could not be verified (configure Mouser/DigiKey API keys or verify via external distributor links).`;
        }
      } else {
        risk = "GRAY";
        explanation = "Insufficient lifecycle and inventory data to verify. Check manufacturer PCN/EOL portal and distributor links.";
      }

      let alternatives: Array<Record<string, any>> = [];
      if (["RED", "ORANGE", "YELLOW"].includes(risk) && comp) {
        if (!altCache.has(comp.part_number)) {
          const repRes = await findIcReplacements({ partNumber: comp.part_number });
          altCache.set(
            comp.part_number,
            (repRes.recommendations || []).slice(0, 3).map((r: any) => ({
              part_number: r.suggested_replacement,
              manufacturer: r.manufacturer,
              classification: r.classification,
              lifecycle_status: r.lifecycle_status,
              confidence: r.confidence_level,
            }))
          );
        }
        alternatives = altCache.get(comp.part_number)!;
      }

      const sourceLinks = listings.map((l) => ({
        supplier: l.supplier_name,
        url: l.product_url,
        status: l.stock_status,
      }));

      await insert(
        `INSERT INTO bom_items (bom_id, row_number, reference_designator, part_number, manufacturer, description, quantity, package, supplier, lifecycle_status, risk_level, available_suppliers_json, estimated_lead_time, single_source_risk, alternatives_json, datasheet_url, source_links_json, analysis_explanation, data_source, last_checked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Unknown', ?, ?, ?, ?, ?, ?, ?)`,
        [
          bomId, mapped.row_number, mapped.reference_designator, pn, mfg,
          mapped.description || comp?.description || "",
          mapped.quantity, mapped.package || comp?.package || "", mapped.supplier,
          lifecycleStatus, risk, JSON.stringify(listings), singleSource ? 1 : 0,
          JSON.stringify(alternatives), datasheetUrl, JSON.stringify(sourceLinks),
          explanation, dataSource, now,
        ]
      );
      counts[risk]++;
      await execute("UPDATE bom_uploads SET progress_pct = ? WHERE id = ?", [Math.trunc((idx / total) * 100), bomId]);
    }

    await execute(
      `UPDATE bom_uploads SET status = 'completed', progress_pct = 100, green_count = ?, yellow_count = ?, orange_count = ?, red_count = ?, gray_count = ?, completed_at = ? WHERE id = ?`,
      [counts.GREEN, counts.YELLOW, counts.ORANGE, counts.RED, counts.GRAY, new Date().toISOString(), bomId]
    );
  } catch (err: any) {
    await execute("UPDATE bom_uploads SET status = 'failed', error_message = ? WHERE id = ?", [String(err?.message || err), bomId]);
  }
}

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportBomCsv(items: Array<Record<string, any>>): Buffer {
  const lines = [
    [
      "Row", "Reference Designator", "Part Number", "Manufacturer", "Qty", "Package",
      "Lifecycle Status", "Risk Level", "Single Source", "Estimated Lead Time",
      "Suggested Alternatives", "Data Source", "Last Checked", "Analysis Explanation",
    ].map(csvCell).join(","),
  ];
  for (const it of items) {
    const alts = parseJsonField<Array<Record<string, any>>>(it.alternatives_json, [])
      .map((a) => `${a.part_number} (${a.classification})`)
      .join("; ");
    lines.push(
      [
        it.row_number, it.reference_designator, it.part_number, it.manufacturer, it.quantity,
        it.package, it.lifecycle_status, it.risk_level, it.single_source_risk ? "Yes" : "No",
        it.estimated_lead_time, alts, it.data_source, it.last_checked_at || "", it.analysis_explanation,
      ].map(csvCell).join(",")
    );
  }
  return Buffer.from(lines.join("\n"), "utf-8");
}

export async function exportBomXlsx(
  bom: Record<string, any>,
  items: Array<Record<string, any>>
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const wsSum = wb.addWorksheet("Risk Summary");
  wsSum.addRow(["ElectroDesk BOM Health Report", bom.filename]);
  wsSum.addRow(["Generated At (UTC)", new Date().toISOString()]);
  wsSum.addRow(["Total Components", bom.total_items]);
  wsSum.addRow(["GREEN (Active Multi-Source)", bom.green_count]);
  wsSum.addRow(["YELLOW (Limited / Unverified Stock)", bom.yellow_count]);
  wsSum.addRow(["ORANGE (NRND / Supply Risk)", bom.orange_count]);
  wsSum.addRow(["RED (Obsolete / EOL)", bom.red_count]);
  wsSum.addRow(["GRAY (Insufficient Data)", bom.gray_count]);

  const ws = wb.addWorksheet("Component Details");
  const headerRow = ws.addRow([
    "Row", "RefDes", "Part Number", "Manufacturer", "Qty", "Package",
    "Lifecycle", "Risk Level", "Lead Time", "Alternatives", "Data Source", "Explanation",
  ]);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
  });

  const fills: Record<string, string> = {
    GREEN: "FFDCFCE7",
    YELLOW: "FFFEF9C3",
    ORANGE: "FFFFEDD5",
    RED: "FFFEE2E2",
    GRAY: "FFF1F5F9",
  };
  for (const it of items) {
    const alts = parseJsonField<Array<Record<string, any>>>(it.alternatives_json, [])
      .map((a) => `${a.part_number} (${a.classification})`)
      .join("; ");
    const row = ws.addRow([
      it.row_number, it.reference_designator, it.part_number, it.manufacturer, it.quantity,
      it.package, it.lifecycle_status, it.risk_level, it.estimated_lead_time, alts,
      it.data_source, it.analysis_explanation,
    ]);
    row.getCell(8).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: fills[it.risk_level] || fills.GRAY },
    };
  }
  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}

export async function exportBomPdf(
  bom: Record<string, any>,
  items: Array<Record<string, any>>
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 36 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(Buffer.from(c)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(16).text(`ElectroDesk BOM Engineering Risk Report — ${bom.filename}`);
    doc.moveDown(0.4);
    doc.fontSize(10).text(
      `Total: ${bom.total_items} | GREEN: ${bom.green_count} | YELLOW: ${bom.yellow_count} | ORANGE (NRND): ${bom.orange_count} | RED (Obsolete): ${bom.red_count} | GRAY (Unknown): ${bom.gray_count}`
    );
    doc.moveDown(0.8);

    const highRisk = items.filter((it) => it.risk_level === "RED" || it.risk_level === "ORANGE");
    if (highRisk.length) {
      doc.fontSize(12).text(`High-Risk Components Requiring Immediate Action (${highRisk.length})`);
      doc.moveDown(0.3);
      for (const it of highRisk.slice(0, 20)) {
        const alts = parseJsonField<Array<Record<string, any>>>(it.alternatives_json, [])
          .map((a) => a.part_number)
          .join(", ") || "Verify datasheet alternatives";
        doc.fontSize(9).text(
          `[${it.risk_level}] ${it.part_number} (${it.manufacturer || "Unknown Mfg"}) — ${it.lifecycle_status}. Suggested replacements: ${alts}.`
        );
      }
      doc.moveDown(0.8);
    }

    doc.fontSize(11).text("Component Risk Summary");
    doc.moveDown(0.3);
    for (const it of items.slice(0, 150)) {
      doc.fontSize(8.5).text(
        `#${it.row_number} | ${it.reference_designator || "-"} | ${it.part_number} | ${it.manufacturer || "-"} | Qty:${it.quantity} | ${it.lifecycle_status} | ${it.risk_level} | Lead:${it.estimated_lead_time} | ${it.data_source}`
      );
    }
    doc.end();
  });
}
