from __future__ import annotations

import asyncio
import csv
import io
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import openpyxl
from openpyxl.styles import Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from ..database import SessionLocal
from ..models import BOMItem, BOMUpload, Component, LifecycleRecord
from .component_service import get_india_supplier_listings
from .replacement_service import find_ic_replacements


COLUMN_ALIASES = {
    "reference_designator": ["ref", "refdes", "reference", "reference designator", "designator", "designators"],
    "part_number": ["part number", "mpn", "part_number", "part#", "part no", "manufacturer part number", "mfr part"],
    "manufacturer": ["manufacturer", "mfg", "mfr", "brand", "make"],
    "description": ["description", "desc", "comment", "value", "specification"],
    "quantity": ["qty", "quantity", "count", "q'ty"],
    "package": ["package", "footprint", "case", "pkg"],
    "supplier": ["supplier", "vendor", "distributor", "source"],
}


def auto_detect_columns(headers: List[str]) -> Dict[str, str]:
    mapping: Dict[str, str] = {}
    norm_headers = {h: h.strip().lower() for h in headers if h}
    for canonical, aliases in COLUMN_ALIASES.items():
        for raw_h, low_h in norm_headers.items():
            if low_h in aliases or any(a == low_h for a in aliases):
                mapping[canonical] = raw_h
                break
        if canonical not in mapping:
            for raw_h, low_h in norm_headers.items():
                if any(a in low_h for a in aliases):
                    mapping[canonical] = raw_h
                    break
    return mapping


def parse_bom_bytes(content: bytes, filename: str) -> tuple[List[str], List[Dict[str, Any]]]:
    ext = filename.lower().rsplit(".", 1)[-1]
    if ext == "csv":
        text = content.decode("utf-8-sig", errors="replace")
        reader = csv.DictReader(io.StringIO(text))
        headers = list(reader.fieldnames or [])
        rows = [dict(r) for r in reader if any(str(v or "").strip() for v in r.values())]
        return headers, rows
    if ext in ("xlsx", "xlsm"):
        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
        ws = wb.active
        all_rows = list(ws.iter_rows(values_only=True))
        if not all_rows:
            return [], []
        # Find header row (first row with >=2 non-empty cells)
        header_idx = 0
        for idx, row in enumerate(all_rows[:10]):
            if sum(1 for c in row if c is not None and str(c).strip()) >= 2:
                header_idx = idx
                break
        headers = [str(c).strip() if c is not None else f"Col_{i}" for i, c in enumerate(all_rows[header_idx])]
        rows = []
        for row in all_rows[header_idx + 1:]:
            if not any(c is not None and str(c).strip() for c in row):
                continue
            row_dict = {headers[i]: (row[i] if i < len(row) else "") for i in range(len(headers))}
            rows.append(row_dict)
        return headers, rows
    raise ValueError("Unsupported BOM file type. Upload .csv or .xlsx")


def _extract_mapped_row(row: Dict[str, Any], mapping: Dict[str, str], idx: int) -> Dict[str, Any]:
    def get_val(field: str, default: str = "") -> str:
        col = mapping.get(field)
        if col and col in row and row[col] is not None:
            return str(row[col]).strip()
        return default

    qty_raw = get_val("quantity", "1")
    try:
        qty = max(1, int(float(qty_raw)))
    except ValueError:
        qty = 1

    return {
        "row_number": idx,
        "reference_designator": get_val("reference_designator"),
        "part_number": get_val("part_number"),
        "manufacturer": get_val("manufacturer"),
        "description": get_val("description"),
        "quantity": qty,
        "package": get_val("package"),
        "supplier": get_val("supplier"),
    }


async def process_bom_background(
    bom_id: int,
    rows: List[Dict[str, Any]],
    mapping: Dict[str, str],
    mouser_key: str = "",
    digikey_id: str = "",
    digikey_secret: str = "",
) -> None:
    db: Session = SessionLocal()
    try:
        bom = db.query(BOMUpload).filter(BOMUpload.id == bom_id).first()
        if not bom:
            return
        bom.status = "processing"
        bom.total_items = len(rows)
        db.commit()

        counts = {"GREEN": 0, "YELLOW": 0, "ORANGE": 0, "RED": 0, "GRAY": 0}
        total = max(len(rows), 1)
        now = datetime.now(timezone.utc)
        listings_cache: Dict[str, List[Dict[str, Any]]] = {}
        alt_cache: Dict[str, List[Dict[str, Any]]] = {}

        for idx, raw_row in enumerate(rows, start=1):
            mapped = _extract_mapped_row(raw_row, mapping, idx)
            pn = mapped["part_number"]
            if not pn:
                item = BOMItem(
                    bom_id=bom.id,
                    **mapped,
                    lifecycle_status="Unknown",
                    risk_level="GRAY",
                    available_suppliers_json=[],
                    estimated_lead_time="Unknown",
                    single_source_risk=False,
                    alternatives_json=[],
                    datasheet_url="",
                    source_links_json=[],
                    analysis_explanation="Missing Part Number in mapped BOM row.",
                    data_source="BOM Parser",
                    last_checked_at=now,
                )
                db.add(item)
                counts["GRAY"] += 1
                bom.progress_pct = int((idx / total) * 100)
                db.commit()
                continue

            comp = db.query(Component).filter(Component.part_number.ilike(pn)).first()
            lc_rec = db.query(LifecycleRecord).filter(LifecycleRecord.part_number.ilike(pn)).first()

            pn_key = pn.upper()
            if pn_key not in listings_cache:
                listings_cache[pn_key] = await get_india_supplier_listings(
                    pn, mouser_key=mouser_key, digikey_id=digikey_id, digikey_secret=digikey_secret
                )
            listings = listings_cache[pn_key]
            verified_in_stock = [l for l in listings if l["is_verified_api"] and l["stock_status"] == "In stock"]
            api_lifecycles = [l.get("lifecycle_status") for l in listings if l.get("lifecycle_status")]

            lifecycle_status = "Unknown"
            data_source = "Unverified (No API key / not in reference catalog)"
            datasheet_url = comp.datasheet_url if comp else ""
            mfg = mapped["manufacturer"] or (comp.manufacturer_name if comp else "")

            if api_lifecycles:
                lifecycle_status = api_lifecycles[0]
                data_source = "Authorized Distributor API"
            elif comp:
                lifecycle_status = comp.lifecycle_status
                data_source = comp.source_name
            elif lc_rec:
                lifecycle_status = lc_rec.lifecycle_status
                data_source = lc_rec.source_name

            if not datasheet_url:
                for l in listings:
                    if l.get("datasheet_url"):
                        datasheet_url = l["datasheet_url"]
                        break

            # Classify Risk honestly
            lc_norm = lifecycle_status.lower()
            single_source = len(verified_in_stock) == 1
            alternatives: List[Dict[str, Any]] = []

            if any(k in lc_norm for k in ("obsolete", "eol", "discontinued", "end of life")):
                risk = "RED"
                explanation = f"Part is {lifecycle_status} per {data_source}. Immediate replacement required before manufacturing."
            elif "nrnd" in lc_norm or "not recommended" in lc_norm:
                risk = "ORANGE"
                explanation = f"Part is NRND (Not Recommended for New Designs) per {data_source}. Plan migration to an active replacement."
            elif "active" in lc_norm:
                if len(verified_in_stock) >= 2:
                    risk = "GREEN"
                    explanation = f"Active lifecycle and verified in stock across {len(verified_in_stock)} authorized distributors."
                elif len(verified_in_stock) == 1:
                    risk = "YELLOW"
                    single_source = True
                    explanation = f"Active lifecycle, but verified stock found at only 1 distributor ({verified_in_stock[0]['supplier_name']}) — single-source risk."
                else:
                    risk = "YELLOW"
                    explanation = (
                        f"Lifecycle is Active per {data_source}, but real-time distributor inventory/lead time could not be verified "
                        "(configure Mouser/DigiKey API keys or verify via external distributor links)."
                    )
            else:
                risk = "GRAY"
                explanation = (
                    "Insufficient lifecycle and inventory data to verify. Check manufacturer PCN/EOL portal and distributor links."
                )

            if risk in ("RED", "ORANGE", "YELLOW") and comp:
                if comp.part_number not in alt_cache:
                    rep_res = await find_ic_replacements(db, comp.part_number)
                    alt_cache[comp.part_number] = [
                        {
                            "part_number": r["suggested_replacement"],
                            "manufacturer": r["manufacturer"],
                            "classification": r["classification"],
                            "lifecycle_status": r["lifecycle_status"],
                            "confidence": r["confidence_level"],
                        }
                        for r in (rep_res.get("recommendations") or [])[:3]
                    ]
                alternatives = alt_cache[comp.part_number]

            source_links = [{"supplier": l["supplier_name"], "url": l["product_url"], "status": l["stock_status"]} for l in listings]

            item = BOMItem(
                bom_id=bom.id,
                row_number=mapped["row_number"],
                reference_designator=mapped["reference_designator"],
                part_number=pn,
                manufacturer=mfg,
                description=mapped["description"] or (comp.description if comp else ""),
                quantity=mapped["quantity"],
                package=mapped["package"] or (comp.package if comp else ""),
                supplier=mapped["supplier"],
                lifecycle_status=lifecycle_status,
                risk_level=risk,
                available_suppliers_json=listings,
                estimated_lead_time="Unknown",  # Never invent lead times
                single_source_risk=single_source,
                alternatives_json=alternatives,
                datasheet_url=datasheet_url,
                source_links_json=source_links,
                analysis_explanation=explanation,
                data_source=data_source,
                last_checked_at=now,
            )
            db.add(item)
            counts[risk] += 1
            bom.progress_pct = int((idx / total) * 100)
            db.commit()

        bom.status = "completed"
        bom.progress_pct = 100
        bom.green_count = counts["GREEN"]
        bom.yellow_count = counts["YELLOW"]
        bom.orange_count = counts["ORANGE"]
        bom.red_count = counts["RED"]
        bom.gray_count = counts["GRAY"]
        bom.completed_at = datetime.now(timezone.utc)
        db.commit()
    except Exception as exc:
        bom = db.query(BOMUpload).filter(BOMUpload.id == bom_id).first()
        if bom:
            bom.status = "failed"
            bom.error_message = str(exc)
            db.commit()
    finally:
        db.close()


def export_bom_csv(bom: BOMUpload, items: List[BOMItem]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Row", "Reference Designator", "Part Number", "Manufacturer", "Qty", "Package",
        "Lifecycle Status", "Risk Level", "Single Source", "Estimated Lead Time",
        "Suggested Alternatives", "Data Source", "Last Checked", "Analysis Explanation",
    ])
    for it in items:
        alts = "; ".join(f"{a['part_number']} ({a['classification']})" for a in (it.alternatives_json or []))
        writer.writerow([
            it.row_number, it.reference_designator, it.part_number, it.manufacturer, it.quantity,
            it.package, it.lifecycle_status, it.risk_level, "Yes" if it.single_source_risk else "No",
            it.estimated_lead_time, alts, it.data_source,
            it.last_checked_at.isoformat() if it.last_checked_at else "", it.analysis_explanation,
        ])
    return buf.getvalue().encode("utf-8")


def export_bom_xlsx(bom: BOMUpload, items: List[BOMItem]) -> bytes:
    wb = openpyxl.Workbook()
    ws_sum = wb.active
    ws_sum.title = "Risk Summary"
    ws_sum.append(["ElectroDesk BOM Health Report", bom.filename])
    ws_sum.append(["Generated At (UTC)", datetime.now(timezone.utc).isoformat()])
    ws_sum.append(["Total Components", bom.total_items])
    ws_sum.append(["GREEN (Active Multi-Source)", bom.green_count])
    ws_sum.append(["YELLOW (Limited / Unverified Stock)", bom.yellow_count])
    ws_sum.append(["ORANGE (NRND / Supply Risk)", bom.orange_count])
    ws_sum.append(["RED (Obsolete / EOL)", bom.red_count])
    ws_sum.append(["GRAY (Insufficient Data)", bom.gray_count])

    ws = wb.create_sheet("Component Details")
    headers = [
        "Row", "RefDes", "Part Number", "Manufacturer", "Qty", "Package",
        "Lifecycle", "Risk Level", "Lead Time", "Alternatives", "Data Source", "Explanation",
    ]
    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1E293B")

    fills = {
        "GREEN": PatternFill("solid", fgColor="DCFCE7"),
        "YELLOW": PatternFill("solid", fgColor="FEF9C3"),
        "ORANGE": PatternFill("solid", fgColor="FFEDD5"),
        "RED": PatternFill("solid", fgColor="FEE2E2"),
        "GRAY": PatternFill("solid", fgColor="F1F5F9"),
    }
    for it in items:
        alts = "; ".join(f"{a['part_number']} ({a['classification']})" for a in (it.alternatives_json or []))
        ws.append([
            it.row_number, it.reference_designator, it.part_number, it.manufacturer, it.quantity,
            it.package, it.lifecycle_status, it.risk_level, it.estimated_lead_time, alts,
            it.data_source, it.analysis_explanation,
        ])
        ws.cell(row=ws.max_row, column=8).fill = fills.get(it.risk_level, fills["GRAY"])

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def export_bom_pdf(bom: BOMUpload, items: List[BOMItem]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=24, rightMargin=24, topMargin=24, bottomMargin=24)
    styles = getSampleStyleSheet()
    story = [
        Paragraph(f"ElectroDesk BOM Engineering Risk Report — {bom.filename}", styles["Title"]),
        Paragraph(
            f"Total: {bom.total_items} | GREEN: {bom.green_count} | YELLOW: {bom.yellow_count} | "
            f"ORANGE (NRND): {bom.orange_count} | RED (Obsolete): {bom.red_count} | GRAY (Unknown): {bom.gray_count}",
            styles["Normal"],
        ),
        Spacer(1, 12),
    ]

    high_risk = [it for it in items if it.risk_level in ("RED", "ORANGE")]
    if high_risk:
        story.append(Paragraph(f"High-Risk Components Requiring Immediate Action ({len(high_risk)})", styles["Heading2"]))
        for it in high_risk[:20]:
            alts = ", ".join(a["part_number"] for a in (it.alternatives_json or [])) or "Verify datasheet alternatives"
            story.append(Paragraph(
                f"<b>[{it.risk_level}] {it.part_number}</b> ({it.manufacturer or 'Unknown Mfg'}) — {it.lifecycle_status}. "
                f"Suggested replacements: {alts}.",
                styles["Normal"],
            ))
        story.append(Spacer(1, 12))

    table_data = [["Row", "RefDes", "Part Number", "Mfg", "Qty", "Lifecycle", "Risk", "Lead Time", "Data Source"]]
    for it in items[:150]:
        table_data.append([
            str(it.row_number),
            it.reference_designator[:18],
            it.part_number[:24],
            it.manufacturer[:18],
            str(it.quantity),
            it.lifecycle_status[:14],
            it.risk_level,
            it.estimated_lead_time[:14],
            it.data_source[:24],
        ])

    tbl = Table(table_data, repeatRows=1)
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
    ]))
    story.append(tbl)
    doc.build(story)
    return buf.getvalue()
