from __future__ import annotations

import csv
import io
import json
from typing import Any, Dict, List, Optional

import openpyxl
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import MCUModel, MCUPin, PeripheralMapping, PinAssignment, Project, User
from ..security import get_current_user
from ..services.mcu_planner_service import validate_pin_assignments


router = APIRouter(prefix="/api/mcu", tags=["MCU Pin Planner"])


class PinAssignItem(BaseModel):
    pin_number: int
    peripheral_type: str = "GPIO"
    peripheral_instance: str = ""
    signal_name: str = ""
    direction: str = "BIDIR"
    external_voltage_v: Optional[float] = None


class ValidatePinsRequest(BaseModel):
    mcu_code: str
    assignments: List[PinAssignItem] = Field(default_factory=list)
    options: Dict[str, Any] = Field(default_factory=dict)


class SavePinPlanRequest(BaseModel):
    mcu_code: str
    name: str = Field(..., min_length=2, max_length=150)
    project_id: Optional[int] = None
    assignments: List[PinAssignItem] = Field(default_factory=list)
    options: Dict[str, Any] = Field(default_factory=dict)


@router.get("/models")
def list_mcu_models(db: Session = Depends(get_db)):
    models = db.query(MCUModel).all()
    return [
        {
            "id": m.id, "code": m.code, "name": m.name, "family": m.family,
            "manufacturer": m.manufacturer, "architecture": m.architecture,
            "package": m.package, "pin_count": m.pin_count, "flash_kb": m.flash_kb,
            "sram_kb": m.sram_kb, "core_voltage": m.core_voltage, "io_voltage": m.io_voltage,
            "reference_manual_url": m.reference_manual_url, "notes": m.notes,
        }
        for m in models
    ]


@router.get("/models/{code}")
def get_mcu_pinout(code: str, db: Session = Depends(get_db)):
    mcu = db.query(MCUModel).filter(MCUModel.code == code).first()
    if not mcu:
        raise HTTPException(status_code=404, detail="MCU model not found")
    pins = db.query(MCUPin).filter(MCUPin.mcu_id == mcu.id).order_by(MCUPin.pin_number.asc()).all()
    mappings = db.query(PeripheralMapping).filter(PeripheralMapping.mcu_id == mcu.id).all()
    by_pin: Dict[int, List[Dict[str, Any]]] = {}
    for mp in mappings:
        by_pin.setdefault(mp.pin_id, []).append({
            "peripheral_type": mp.peripheral_type,
            "peripheral_instance": mp.peripheral_instance,
            "signal_name": mp.signal_name,
            "alternate_function": mp.alternate_function,
            "restrictions": mp.restrictions,
        })

    return {
        "mcu": {
            "id": mcu.id, "code": mcu.code, "name": mcu.name, "family": mcu.family,
            "manufacturer": mcu.manufacturer, "architecture": mcu.architecture,
            "package": mcu.package, "pin_count": mcu.pin_count, "flash_kb": mcu.flash_kb,
            "sram_kb": mcu.sram_kb, "core_voltage": mcu.core_voltage, "io_voltage": mcu.io_voltage,
            "reference_manual_url": mcu.reference_manual_url, "notes": mcu.notes,
        },
        "pins": [
            {
                "id": p.id, "pin_number": p.pin_number, "pin_name": p.pin_name, "gpio_name": p.gpio_name,
                "port": p.port, "default_function": p.default_function,
                "direction_capabilities": p.direction_capabilities, "voltage_tolerance": p.voltage_tolerance,
                "max_current_ma": p.max_current_ma, "is_strapping": p.is_strapping,
                "is_reserved": p.is_reserved, "reserved_reason": p.reserved_reason,
                "notes": p.notes, "peripherals": by_pin.get(p.id, []),
            }
            for p in pins
        ],
    }


@router.post("/validate")
def validate_pins(payload: ValidatePinsRequest, db: Session = Depends(get_db)):
    mcu = db.query(MCUModel).filter(MCUModel.code == payload.mcu_code).first()
    if not mcu:
        raise HTTPException(status_code=404, detail="MCU model not found")
    pins = db.query(MCUPin).filter(MCUPin.mcu_id == mcu.id).all()
    mappings = db.query(PeripheralMapping).filter(PeripheralMapping.mcu_id == mcu.id).all()
    return validate_pin_assignments(mcu, pins, mappings, [a.model_dump() for a in payload.assignments], payload.options)


@router.get("/assignments")
def list_saved_pin_plans(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(PinAssignment).filter(PinAssignment.user_id == current_user.id).order_by(PinAssignment.updated_at.desc()).all()
    mcus = {m.id: m.code for m in db.query(MCUModel).all()}
    return [
        {
            "id": r.id, "name": r.name, "mcu_code": mcus.get(r.mcu_id, ""),
            "project_id": r.project_id, "assignments": r.assignments_json,
            "conflict_summary": r.conflict_summary_json, "updated_at": r.updated_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/assignments", status_code=201)
def save_pin_plan(
    payload: SavePinPlanRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    mcu = db.query(MCUModel).filter(MCUModel.code == payload.mcu_code).first()
    if not mcu:
        raise HTTPException(status_code=404, detail="MCU model not found")
    if payload.project_id is not None:
        proj = db.query(Project).filter(Project.id == payload.project_id, Project.user_id == current_user.id).first()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")

    pins = db.query(MCUPin).filter(MCUPin.mcu_id == mcu.id).all()
    mappings = db.query(PeripheralMapping).filter(PeripheralMapping.mcu_id == mcu.id).all()
    validation = validate_pin_assignments(mcu, pins, mappings, [a.model_dump() for a in payload.assignments], payload.options)

    pa = PinAssignment(
        user_id=current_user.id,
        project_id=payload.project_id,
        mcu_id=mcu.id,
        name=payload.name.strip(),
        assignments_json=validation["assignments"],
        conflict_summary_json=validation["summary"],
    )
    db.add(pa)
    db.commit()
    db.refresh(pa)
    return {"id": pa.id, "name": pa.name, "validation": validation}


@router.delete("/assignments/{plan_id}")
def delete_pin_plan(plan_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pa = db.query(PinAssignment).filter(PinAssignment.id == plan_id, PinAssignment.user_id == current_user.id).first()
    if not pa:
        raise HTTPException(status_code=404, detail="Pin assignment plan not found")
    db.delete(pa)
    db.commit()
    return {"deleted": True}


@router.post("/export/{fmt}")
def export_pin_plan(fmt: str, payload: ValidatePinsRequest, db: Session = Depends(get_db)):
    mcu = db.query(MCUModel).filter(MCUModel.code == payload.mcu_code).first()
    if not mcu:
        raise HTTPException(status_code=404, detail="MCU model not found")
    pins = db.query(MCUPin).filter(MCUPin.mcu_id == mcu.id).all()
    mappings = db.query(PeripheralMapping).filter(PeripheralMapping.mcu_id == mcu.id).all()
    res = validate_pin_assignments(mcu, pins, mappings, [a.model_dump() for a in payload.assignments], payload.options)
    rows = res["assignments"]

    fmt = fmt.lower()
    if fmt == "json":
        return Response(
            content=json.dumps(res, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{mcu.code}_pinout.json"'},
        )
    if fmt == "csv":
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["Pin #", "Pin Name", "GPIO", "Peripheral", "Instance", "Signal", "Direction", "Status", "Issues"])
        for r in rows:
            w.writerow([r["pin_number"], r["pin_name"], r["gpio_name"], r["peripheral_type"], r["peripheral_instance"], r["signal_name"], r["direction"], r["status"], "; ".join(r["issues"])])
        return Response(
            content=buf.getvalue().encode("utf-8"),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{mcu.code}_pinout.csv"'},
        )
    if fmt == "xlsx":
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = mcu.code
        ws.append(["Pin #", "Pin Name", "GPIO", "Peripheral", "Instance", "Signal", "Direction", "Status", "Issues"])
        for r in rows:
            ws.append([r["pin_number"], r["pin_name"], r["gpio_name"], r["peripheral_type"], r["peripheral_instance"], r["signal_name"], r["direction"], r["status"], "; ".join(r["issues"])])
        out = io.BytesIO()
        wb.save(out)
        return Response(
            content=out.getvalue(),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{mcu.code}_pinout.xlsx"'},
        )
    if fmt == "pdf":
        buf = io.BytesIO()
        doc = SimpleDocTemplate(buf, pagesize=A4)
        styles = getSampleStyleSheet()
        story = [
            Paragraph(f"ElectroDesk MCU Pinout Plan — {mcu.name}", styles["Title"]),
            Paragraph(f"Summary: Valid={res['summary']['green']}, Warnings={res['summary']['yellow']}, Conflicts={res['summary']['red']}", styles["Normal"]),
            Spacer(1, 10),
        ]
        tdata = [["Pin", "Name", "GPIO", "Peripheral", "Signal", "Dir", "Status"]]
        for r in rows:
            tdata.append([str(r["pin_number"]), r["pin_name"], r["gpio_name"], f"{r['peripheral_type']} ({r['peripheral_instance']})", r["signal_name"], r["direction"], r["status"]])
        tbl = Table(tdata, repeatRows=1)
        tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
        ]))
        story.append(tbl)
        doc.build(story)
        return Response(
            content=buf.getvalue(),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{mcu.code}_pinout.pdf"'},
        )
    raise HTTPException(status_code=400, detail="Unsupported export format. Use csv, xlsx, pdf, or json.")
