from __future__ import annotations

from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from ..models import Component, Datasheet
from .llm_provider import LLMProvider


def _normalize_pin_func(func: str) -> str:
    f = str(func).upper().strip()
    aliases = {
        "POWER_GND": "GND", "VSS": "GND", "ADJ/GND": "GND",
        "POWER_VCC": "VCC", "VDD": "VCC", "POWER_VIN": "VIN",
        "OUT": "SW_OUT", "GATE": "GATE", "DRAIN": "DRAIN", "SOURCE": "SOURCE",
    }
    return aliases.get(f, f)


def compare_pinouts(orig_pins: List[Dict[str, Any]], cand_pins: List[Dict[str, Any]]) -> Dict[str, Any]:
    if not orig_pins or not cand_pins:
        return {
            "pin_data_sufficient": False,
            "exact_pin_match": False,
            "pin_mapping": [],
            "mismatches": ["Pinout table missing for one or both components — pin-to-pin compatibility cannot be verified."],
        }

    orig_map = {int(p["pin"]): p for p in orig_pins if "pin" in p}
    cand_map = {int(p["pin"]): p for p in cand_pins if "pin" in p}
    all_pins = sorted(set(orig_map.keys()) | set(cand_map.keys()))

    pin_mapping = []
    mismatches = []
    for pnum in all_pins:
        op = orig_map.get(pnum)
        cp = cand_map.get(pnum)
        o_func = _normalize_pin_func(op.get("func", op.get("name", ""))) if op else "MISSING"
        c_func = _normalize_pin_func(cp.get("func", cp.get("name", ""))) if cp else "MISSING"
        matched = (o_func == c_func) and o_func != "MISSING"
        if not matched:
            mismatches.append(f"Pin {pnum}: {op.get('name', 'N/A') if op else 'N/A'} ({o_func}) != {cp.get('name', 'N/A') if cp else 'N/A'} ({c_func})")
        pin_mapping.append({
            "pin": pnum,
            "original_name": op.get("name", "-") if op else "-",
            "original_func": o_func,
            "candidate_name": cp.get("name", "-") if cp else "-",
            "candidate_func": c_func,
            "match": matched,
        })

    return {
        "pin_data_sufficient": True,
        "exact_pin_match": len(mismatches) == 0,
        "pin_mapping": pin_mapping,
        "mismatches": mismatches,
    }


def _normalize_package(pkg: str) -> str:
    p = str(pkg or "").upper().strip().split("(")[0].strip()
    if p.startswith("TO-220"):
        return "TO-220"
    if p.startswith("SOT-223"):
        return "SOT-223"
    if p.startswith("TO-263") or p == "D2PAK":
        return "TO-263"
    return p.replace("-", "").replace(" ", "")


def evaluate_replacement_candidate(
    orig: Dict[str, Any],
    cand: Component,
    required_specs: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    required_specs = required_specs or {}
    o_specs = orig.get("specs") or {}
    c_specs = cand.specs or {}

    o_pkg = str(orig.get("package", "")).upper().strip()
    c_pkg = str(cand.package or "").upper().strip()
    o_pkg_norm = _normalize_package(o_pkg)
    c_pkg_norm = _normalize_package(c_pkg)
    same_package = bool(o_pkg_norm and c_pkg_norm and o_pkg_norm == c_pkg_norm)

    pin_cmp = compare_pinouts(orig.get("pinout") or [], cand.pinout or [])

    differences: List[str] = []
    electrical_diffs = False
    critical_incompatible = False

    # Compare key electrical specs
    comparison_rows = []
    spec_keys = [
        ("vin_min_v", "Min Input Voltage (V)", "min"),
        ("vin_max_v", "Max Input Voltage (V)", "max"),
        ("vout_v", "Output Voltage (V)", "exact"),
        ("max_current_ma", "Max Output Current (mA)", "max"),
        ("dropout_v", "Dropout Voltage (V)", "lower_better"),
        ("vds_max_v", "Max Drain-Source Vds (V)", "max"),
        ("id_max_a", "Max Drain Current Id (A)", "max"),
        ("rds_on_mohm", "RDS(on) (mOhm)", "lower_better"),
        ("clock_mhz", "Max Clock (MHz)", "max"),
        ("temp_min_c", "Min Temp (C)", "min"),
        ("temp_max_c", "Max Temp (C)", "max"),
    ]
    for key, label, rule in spec_keys:
        ov = o_specs.get(key)
        cv = c_specs.get(key)
        if ov is not None or cv is not None:
            status = "match"
            if ov is not None and cv is not None and ov != cv:
                electrical_diffs = True
                status = "different"
                if rule == "exact" and abs(float(ov) - float(cv)) > 0.05:
                    critical_incompatible = True
                if rule == "max" and float(cv) < float(ov) * 0.8:
                    differences.append(f"{label}: candidate ({cv}) is lower than original ({ov})")
                elif rule == "min" and float(cv) > float(ov):
                    differences.append(f"{label}: candidate min ({cv}) is higher/narrower than original ({ov})")
                elif rule == "lower_better" and float(cv) > float(ov) * 1.5:
                    differences.append(f"{label}: candidate ({cv}) has significantly higher impedance/drop than original ({ov})")
                else:
                    differences.append(f"{label}: original={ov} vs candidate={cv}")
            comparison_rows.append({"parameter": label, "original": ov, "candidate": cv, "status": status})

    if not same_package and o_pkg and c_pkg:
        differences.append(f"Package differs: {o_pkg} vs {c_pkg}")

    # Enforce required_specs constraints if provided
    req_v = required_specs.get("min_voltage_v")
    if req_v not in (None, ""):
        cand_v = c_specs.get("vds_max_v") or c_specs.get("vin_max_v")
        if cand_v is not None and float(cand_v) < float(req_v):
            critical_incompatible = True
            differences.append(f"Does not meet required voltage rating ({req_v}V; candidate max={cand_v}V)")

    req_i_ma = required_specs.get("min_current_ma")
    if req_i_ma not in (None, ""):
        cand_i_ma = c_specs.get("max_current_ma") or (float(c_specs["id_max_a"]) * 1000.0 if c_specs.get("id_max_a") else None)
        if cand_i_ma is not None and float(cand_i_ma) < float(req_i_ma):
            critical_incompatible = True
            differences.append(f"Does not meet required current ({req_i_ma} mA; candidate max={cand_i_ma} mA)")

    req_pkg = str(required_specs.get("preferred_package", "")).strip()
    if req_pkg and _normalize_package(req_pkg) != c_pkg_norm:
        differences.append(f"Package ({c_pkg}) differs from preferred package ({req_pkg})")

    req_temp = required_specs.get("min_temp_max_c")
    if req_temp not in (None, "") and c_specs.get("temp_max_c") is not None:
        if float(c_specs["temp_max_c"]) < float(req_temp):
            critical_incompatible = True
            differences.append(f"Max operating temperature ({c_specs['temp_max_c']}°C) is below required {req_temp}°C")

    # Determine classification strictly per anti-hallucination rules
    if not pin_cmp["pin_data_sufficient"]:
        if same_package and not critical_incompatible:
            classification = "Functionally equivalent alternative"
            confidence = "Low"
            differences.append("Pin-to-pin compatibility NOT verified due to incomplete pinout data.")
        elif not critical_incompatible:
            classification = "Alternative requiring PCB modifications"
            confidence = "Low"
        else:
            classification = "Alternative requiring circuit redesign"
            confidence = "Low"
    elif pin_cmp["exact_pin_match"] and same_package and not electrical_diffs and not critical_incompatible:
        classification = "Exact pin-to-pin replacement"
        confidence = "High"
    elif pin_cmp["exact_pin_match"] and same_package and not critical_incompatible:
        classification = "Pin-compatible replacement with electrical differences"
        confidence = "High"
    elif not pin_cmp["exact_pin_match"] and same_package and not critical_incompatible:
        classification = "Alternative requiring PCB modifications"
        confidence = "Medium"
    elif not same_package and not critical_incompatible:
        classification = "Alternative requiring PCB modifications"
        confidence = "Medium"
    else:
        classification = "Alternative requiring circuit redesign"
        confidence = "Medium"

    if cand.lifecycle_status in ("NRND", "Obsolete", "EOL"):
        differences.append(f"Warning: candidate lifecycle is {cand.lifecycle_status}")

    considerations = []
    if classification == "Exact pin-to-pin replacement":
        considerations.append("Verified pinout and package match; still verify bypass capacitor ESR and thermal dissipation in target PCB.")
    elif classification == "Pin-compatible replacement with electrical differences":
        considerations.append("Pinout matches, but review voltage/current/dropout/timing deltas before drop-in substitution.")
    elif classification == "Functionally equivalent alternative":
        considerations.append("Verify pinout and footprint directly from manufacturer datasheet before PCB assembly.")
    elif classification == "Alternative requiring PCB modifications":
        considerations.append("Requires footprint or pin-routing changes on PCB; check external passives (feedback divider, decoupling).")
    else:
        considerations.append("Electrical architecture or voltage/pinout differs substantially; circuit redesign required.")

    return {
        "original_part": orig.get("part_number"),
        "suggested_replacement": cand.part_number,
        "manufacturer": cand.manufacturer_name,
        "package": cand.package,
        "lifecycle_status": cand.lifecycle_status,
        "classification": classification,
        "confidence_level": confidence,
        "datasheet_url": cand.datasheet_url,
        "comparison_table": comparison_rows,
        "pin_mapping": pin_cmp["pin_mapping"],
        "pin_mismatches": pin_cmp["mismatches"],
        "differences": differences,
        "design_considerations": " ".join(considerations),
        "source_references": [
            {"source": cand.source_name, "url": cand.datasheet_url, "verified_at": cand.last_verified_at.isoformat() if cand.last_verified_at else ""}
        ],
    }


async def find_ic_replacements(
    db: Session,
    part_number: str,
    manufacturer: str = "",
    datasheet_id: Optional[int] = None,
    required_specs: Optional[Dict[str, Any]] = None,
    application: str = "",
    llm: Optional[LLMProvider] = None,
) -> Dict[str, Any]:
    q = part_number.strip().upper()
    orig_comp = db.query(Component).filter(Component.part_number.ilike(f"%{q}%")).first()

    orig_data: Optional[Dict[str, Any]] = None
    if orig_comp:
        orig_data = {
            "part_number": orig_comp.part_number,
            "manufacturer": orig_comp.manufacturer_name,
            "category": orig_comp.category,
            "package": orig_comp.package,
            "specs": orig_comp.specs,
            "pinout": orig_comp.pinout,
            "lifecycle_status": orig_comp.lifecycle_status,
            "source": orig_comp.source_name,
        }
    elif datasheet_id:
        ds = db.query(Datasheet).filter(Datasheet.id == datasheet_id).first()
        if ds:
            summary = ds.summary_json or {}
            orig_data = {
                "part_number": ds.part_number or part_number,
                "manufacturer": ds.manufacturer or manufacturer,
                "category": ds.category,
                "package": ds.package,
                "specs": summary.get("category_specs", {}),
                "pinout": [],
                "lifecycle_status": "Unknown",
                "source": f"Uploaded Datasheet: {ds.original_filename}",
            }

    if not orig_data:
        return {
            "original_part": part_number,
            "verified": False,
            "message": f"Component '{part_number}' was not found in the verified catalog and no datasheet was provided. Compatibility cannot be verified without verified pinout and electrical specifications.",
            "recommendations": [],
        }

    # Find same-category candidates (excluding exact self)
    candidates = (
        db.query(Component)
        .filter(
            Component.category == orig_data["category"],
            Component.part_number != orig_data["part_number"],
        )
        .all()
    )

    evaluated = [
        evaluate_replacement_candidate(orig_data, cand, required_specs=required_specs)
        for cand in candidates
    ]

    tier_order = {
        "Exact pin-to-pin replacement": 0,
        "Pin-compatible replacement with electrical differences": 1,
        "Functionally equivalent alternative": 2,
        "Alternative requiring PCB modifications": 3,
        "Alternative requiring circuit redesign": 4,
    }
    evaluated.sort(key=lambda r: (tier_order.get(r["classification"], 5), r["lifecycle_status"] != "Active"))

    ai_notes = None
    if llm and llm.is_llm_configured and evaluated:
        top_summary = "\n".join(
            f"- {r['suggested_replacement']} ({r['classification']}): diffs={r['differences']}"
            for r in evaluated[:4]
        )
        ai_notes = await llm.complete(
            "You are a senior hardware engineer reviewing IC replacements. Summarize application risks strictly from the verified comparison data provided. Do not invent pinouts or specs.",
            f"Original: {orig_data['part_number']} ({orig_data['category']}, {orig_data['package']})\nApplication: {application or 'General'}\nCandidates:\n{top_summary}",
            temperature=0.1,
            max_tokens=450,
        )

    return {
        "original_part": orig_data["part_number"],
        "original_details": orig_data,
        "verified": True,
        "ai_engineering_notes": ai_notes,
        "recommendations": evaluated,
    }
