from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from ..models import Component, Datasheet, DatasheetExtract
from .calculator_engine import run_calculation
from .datasheet_service import retrieve_relevant_chunks
from .llm_provider import LLMProvider
from .pcb_engine import run_pcb_calculation


def _detect_and_run_calculations(query: str) -> List[Dict[str, Any]]:
    """Detects deterministic engineering math requests and solves them via the formula engine."""
    q = query.lower()
    results: List[Dict[str, Any]] = []

    # LED resistor detection: e.g., "LED from 5V, 20mA, Vf 2.0V" or "resistor for LED 5V"
    if "led" in q and ("resistor" in q or "ohm" in q or "ma" in q or "v" in q):
        v_sup = 5.0
        v_f = 2.0
        i_ma = 20.0
        m_v = re.findall(r"(\d+(?:\.\d+)?)\s*v\b", q)
        if m_v:
            vals = sorted([float(x) for x in m_v], reverse=True)
            v_sup = vals[0]
            if len(vals) > 1 and vals[1] < v_sup:
                v_f = vals[1]
        m_i = re.search(r"(\d+(?:\.\d+)?)\s*ma\b", q)
        if m_i:
            i_ma = float(m_i.group(1))
        if v_sup > v_f:
            res = run_calculation("led_resistor", {
                "supply_voltage": v_sup,
                "led_forward_voltage": v_f,
                "led_current": i_ma,
            })
            res["assumptions"] = [f"Assumed V_supply={v_sup}V, LED V_f={v_f}V, I_f={i_ma}mA"]
            results.append(res)

    # Battery backup detection: e.g., "battery backup 12V 7Ah 10W" or "2000mAh 3.7V 500mA"
    if "battery" in q and ("backup" in q or "runtime" in q or "last" in q or "ah" in q or "mah" in q):
        cap_ah = 2.5
        v_nom = 12.0
        p_w = 10.0
        m_mah = re.search(r"(\d+(?:\.\d+)?)\s*mah\b", q)
        m_ah = re.search(r"(\d+(?:\.\d+)?)\s*ah\b", q)
        if m_mah:
            cap_ah = float(m_mah.group(1)) / 1000.0
        elif m_ah:
            cap_ah = float(m_ah.group(1))
        m_v = re.search(r"(\d+(?:\.\d+)?)\s*v\b", q)
        if m_v:
            v_nom = float(m_v.group(1))
        m_w = re.search(r"(\d+(?:\.\d+)?)\s*w\b", q)
        if m_w:
            p_w = float(m_w.group(1))
        chem = "lifepo4" if "lifepo4" in q else "lead-acid" if ("lead" in q or v_nom >= 11.5) else "li-ion"
        res = run_calculation("battery_backup_time", {
            "chemistry": chem,
            "capacity_ah": cap_ah,
            "nominal_voltage": v_nom,
            "load_power_w": p_w,
        })
        res["assumptions"] = [f"Assumed {chem}, {cap_ah}Ah, {v_nom}V, {p_w}W load"]
        results.append(res)

    # Trace width detection
    if "trace width" in q or ("pcb" in q and "trace" in q):
        m_a = re.search(r"(\d+(?:\.\d+)?)\s*a\b", q)
        curr = float(m_a.group(1)) if m_a else 2.0
        res = run_pcb_calculation("trace_width", {
            "current_a": curr, "copper_oz": 1.0, "temp_rise_c": 10.0, "trace_length_mm": 50.0, "layer": "external",
        })
        res["assumptions"] = [f"Assumed {curr}A, 1 oz copper, 10C rise, external layer, 50mm length"]
        results.append(res)

    # Voltage divider detection: e.g. "voltage divider 12V 10k 4.7k"
    if "voltage divider" in q or ("divider" in q and "v" in q):
        m_v = re.search(r"(\d+(?:\.\d+)?)\s*v\b", q)
        m_r = re.findall(r"(\d+(?:\.\d+)?)\s*(kohm|k\b|mohm|ohm)", q)
        if m_v and len(m_r) >= 2:
            vin = float(m_v.group(1))
            r1_v, r1_u = float(m_r[0][0]), ("kOhm" if m_r[0][1].startswith("k") else "MOhm" if m_r[0][1].startswith("m") else "Ohm")
            r2_v, r2_u = float(m_r[1][0]), ("kOhm" if m_r[1][1].startswith("k") else "MOhm" if m_r[1][1].startswith("m") else "Ohm")
            res = run_calculation("voltage_divider", {
                "v_in": vin, "r1": r1_v, "r1_unit": r1_u, "r2": r2_v, "r2_unit": r2_u,
            })
            res["assumptions"] = [f"Assumed R1={r1_v}{r1_u} (top), R2={r2_v}{r2_u} (bottom), unloaded"]
            results.append(res)

    # Ohm's Law detection
    if "ohm" in q and "led" not in q and "divider" not in q:
        m_v = re.search(r"(\d+(?:\.\d+)?)\s*v\b", q)
        m_r = re.search(r"(\d+(?:\.\d+)?)\s*(kohm|ohm)\b", q)
        m_i = re.search(r"(\d+(?:\.\d+)?)\s*(ma|a)\b", q)
        inp: Dict[str, Any] = {}
        if m_v:
            inp["voltage"] = float(m_v.group(1))
            inp["voltage_unit"] = "V"
        if m_r:
            inp["resistance"] = float(m_r.group(1))
            inp["resistance_unit"] = "kOhm" if m_r.group(2) == "kohm" else "Ohm"
        if m_i:
            inp["current"] = float(m_i.group(1))
            inp["current_unit"] = "mA" if m_i.group(2) == "ma" else "A"
        if len(inp) >= 4:
            res = run_calculation("ohms_law", inp)
            res["assumptions"] = ["Linear DC resistive element"]
            results.append(res)

    return results


def _check_electrical_warnings(query: str, matched_components: List[Component]) -> List[str]:
    q = query.lower()
    warnings: List[str] = []
    if ("5v" in q and ("esp32" in q or "stm32" in q or "rp2040" in q or "3.3v" in q)):
        warnings.append(
            "VOLTAGE COMPATIBILITY RISK: ESP32, ESP32-S3, and RP2040 GPIOs are strictly 3.3V and NOT 5V-tolerant. "
            "Connecting a 5V logic output directly risks permanent ESD/gate-oxide damage. Use a bidirectional BSS138/TXS0108E level shifter or resistor divider (for unidirectional signals)."
        )
    if "ams1117" in q and "12v" in q:
        warnings.append(
            "THERMAL WARNING: Dropping 12V to 3.3V through a linear AMS1117 at >250mA dissipates >2.1W, exceeding SOT-223 thermal limits without a large copper pour. Use a buck converter (e.g., LM2596/TPS54302)."
        )
    for c in matched_components:
        if c.lifecycle_status in ("NRND", "Obsolete", "EOL"):
            warnings.append(f"LIFECYCLE WARNING: {c.part_number} is marked {c.lifecycle_status}. Avoid for new designs.")
    return warnings


async def consult_assistant(
    db: Session,
    query: str,
    llm: LLMProvider,
    datasheet_id: Optional[int] = None,
    user_id: Optional[int] = None,
    context_module: str = "global",
) -> Dict[str, Any]:
    # 1. Deterministic calculations
    calcs = _detect_and_run_calculations(query)

    # 2. Match verified components mentioned in query
    all_comps = db.query(Component).all()
    q_up = query.upper()
    matched_comps = [c for c in all_comps if c.part_number.upper() in q_up or c.part_number.split("-")[0].upper() in q_up][:4]

    # 3. Datasheet RAG if datasheet_id provided (or user's latest datasheet if question mentions datasheet)
    citations: List[Dict[str, Any]] = []
    ds_context = ""
    if datasheet_id:
        ds = db.query(Datasheet).filter(Datasheet.id == datasheet_id).first()
        if ds and (user_id is None or ds.user_id == user_id):
            chunks = db.query(DatasheetExtract).filter(DatasheetExtract.datasheet_id == ds.id).all()
            top = await retrieve_relevant_chunks(query, chunks, llm, top_k=4)
            for score, ch in top:
                citations.append({
                    "source": f"{ds.original_filename} [Page {ch.page_number}]",
                    "page_number": ch.page_number,
                    "excerpt": ch.content[:240],
                })
                ds_context += f"\n[Datasheet {ds.original_filename} Page {ch.page_number}]\n{ch.content[:700]}\n"

    # 4. Electrical compatibility warnings
    warnings = _check_electrical_warnings(query, matched_comps)

    comp_context = ""
    for c in matched_comps:
        citations.append({
            "source": f"Verified Component Catalog: {c.part_number} ({c.manufacturer_name})",
            "url": c.datasheet_url,
            "lifecycle": c.lifecycle_status,
        })
        comp_context += f"\n- {c.part_number} ({c.manufacturer_name}), Package: {c.package}, Lifecycle: {c.lifecycle_status}, Specs: {c.specs}\n"

    calc_context = ""
    for calc in calcs:
        calc_context += f"\n- {calc['title']}: Formula `{calc['formula']}` -> Outputs: {calc['outputs']} (Assumptions: {calc.get('assumptions', [])})\n"

    if llm.is_llm_configured:
        system_prompt = (
            "You are ElectroDesk AI Engineering Assistant. Provide concise, accurate electronics engineering guidance. "
            "RULES: 1) Use ONLY the verified component specs, datasheet excerpts, and deterministic calculation outputs provided below for numbers and specifications. "
            "2) Show formulas and explicitly state assumptions. 3) Highlight electrical compatibility, thermal, and lifecycle risks. "
            "4) Never invent component pinouts or ratings not provided or known with high certainty; say when data is insufficient."
        )
        user_prompt = (
            f"Module context: {context_module}\nUser Question: {query}\n\n"
            f"Deterministic Calculations:{calc_context or ' None'}\n"
            f"Verified Catalog Data:{comp_context or ' None'}\n"
            f"Uploaded Datasheet Excerpts:{ds_context or ' None'}\n"
            f"Safety Warnings:{warnings or ' None'}"
        )
        llm_reply = await llm.complete(system_prompt, user_prompt, temperature=0.1)
        if llm_reply:
            return {
                "answer": llm_reply,
                "citations": citations,
                "calculations": calcs,
                "warnings": warnings,
                "mode": "llm_grounded",
            }

    # Deterministic structured fallback response
    sections: List[str] = []
    if warnings:
        sections.append("**Electrical & Lifecycle Warnings:**\n" + "\n".join(f"- {w}" for w in warnings))
    if calcs:
        for calc in calcs:
            steps_txt = "\n".join(f"  - {s}" for s in calc["steps"])
            sections.append(
                f"**{calc['title']}** (Deterministic Formula Engine)\n"
                f"- Formula: `{calc['formula']}`\n"
                f"- Assumptions: {', '.join(calc.get('assumptions', []))}\n"
                f"{steps_txt}"
            )
    if matched_comps:
        comp_lines = [
            f"- **{c.part_number}** ({c.manufacturer_name}, {c.package}, Lifecycle: `{c.lifecycle_status}`): {c.description}"
            for c in matched_comps
        ]
        sections.append("**Verified Component Reference Data:**\n" + "\n".join(comp_lines))
    if citations and ds_context:
        ds_lines = [f"- **{c['source']}**: {c['excerpt']}" for c in citations if "Page" in c.get("source", "")]
        if ds_lines:
            sections.append("**Relevant Datasheet Excerpts:**\n" + "\n".join(ds_lines))

    if not sections:
        sections.append(
            "No matching component, uploaded datasheet excerpt, or deterministic formula trigger was detected for this query in offline mode. "
            "Try including a part number (e.g., `ESP32-WROOM-32`, `AMS1117-3.3`, `IRLZ44N`), selecting an uploaded datasheet, asking a calculation "
            "(e.g., `LED resistor 5V 20mA` or `battery backup 12V 7Ah 10W`), or configuring an LLM API key in **Settings** for full conversational synthesis."
        )

    return {
        "answer": "\n\n".join(sections),
        "citations": citations,
        "calculations": calcs,
        "warnings": warnings,
        "mode": "deterministic_grounded",
    }
