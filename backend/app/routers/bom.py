from __future__ import annotations

import json
from typing import Optional
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..models import BOMItem, BOMUpload, Project, User, UserSetting
from ..security import decrypt_secret, get_current_user
from ..services.bom_service import (
    auto_detect_columns,
    export_bom_csv,
    export_bom_pdf,
    export_bom_xlsx,
    parse_bom_bytes,
    process_bom_background,
)


router = APIRouter(prefix="/api/bom", tags=["BOM Health Analyzer"])


@router.post("/preview")
async def preview_bom_columns(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    settings = get_settings()
    if not file.filename or not file.filename.lower().endswith((".csv", ".xlsx", ".xlsm")):
        raise HTTPException(status_code=400, detail="Upload a .csv or .xlsx BOM file.")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded BOM file is empty.")
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.MAX_UPLOAD_SIZE_MB} MB limit.")

    try:
        headers, rows = parse_bom_bytes(content, file.filename)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse BOM file: {exc}")

    return {
        "filename": file.filename,
        "headers": headers,
        "auto_mapping": auto_detect_columns(headers),
        "sample_rows": rows[:5],
        "total_rows": len(rows),
    }


@router.post("/upload", status_code=202)
async def upload_and_analyze_bom(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    project_id: Optional[int] = Form(None),
    column_mapping_json: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    if not file.filename or not file.filename.lower().endswith((".csv", ".xlsx", ".xlsm")):
        raise HTTPException(status_code=400, detail="Upload a .csv or .xlsx BOM file.")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded BOM file is empty.")
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.MAX_UPLOAD_SIZE_MB} MB limit.")

    if project_id is not None:
        proj = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
        if not proj:
            raise HTTPException(status_code=404, detail="Target project not found.")

    try:
        headers, rows = parse_bom_bytes(content, file.filename)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid BOM file: {exc}")

    if not rows:
        raise HTTPException(status_code=400, detail="No data rows found in BOM file.")

    mapping = auto_detect_columns(headers)
    if column_mapping_json:
        try:
            user_map = json.loads(column_mapping_json)
            if isinstance(user_map, dict):
                mapping.update({k: v for k, v in user_map.items() if v})
        except json.JSONDecodeError:
            raise HTTPException(status_code=400, detail="Invalid column_mapping_json format.")

    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    m_key = decrypt_secret(us.mouser_api_key_enc) if us else ""
    dk_id = decrypt_secret(us.digikey_client_id_enc) if us else ""
    dk_sec = decrypt_secret(us.digikey_client_secret_enc) if us else ""

    bom = BOMUpload(
        user_id=current_user.id,
        project_id=project_id,
        filename=file.filename,
        file_type=file.filename.rsplit(".", 1)[-1].lower(),
        status="queued",
        progress_pct=0,
        total_items=len(rows),
        column_mapping_json=mapping,
    )
    db.add(bom)
    db.commit()
    db.refresh(bom)

    background_tasks.add_task(process_bom_background, bom.id, rows, mapping, m_key, dk_id, dk_sec)
    return _serialize_bom(bom)


def _serialize_bom(b: BOMUpload) -> dict:
    return {
        "id": b.id,
        "filename": b.filename,
        "file_type": b.file_type,
        "status": b.status,
        "progress_pct": b.progress_pct,
        "total_items": b.total_items,
        "green_count": b.green_count,
        "yellow_count": b.yellow_count,
        "orange_count": b.orange_count,
        "red_count": b.red_count,
        "gray_count": b.gray_count,
        "column_mapping": b.column_mapping_json,
        "error_message": b.error_message,
        "project_id": b.project_id,
        "created_at": b.created_at.isoformat(),
        "completed_at": b.completed_at.isoformat() if b.completed_at else None,
    }


@router.get("")
def list_boms(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(BOMUpload).filter(BOMUpload.user_id == current_user.id).order_by(BOMUpload.created_at.desc()).all()
    return [_serialize_bom(b) for b in rows]


@router.get("/{bom_id}")
def get_bom_detail(bom_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    bom = db.query(BOMUpload).filter(BOMUpload.id == bom_id, BOMUpload.user_id == current_user.id).first()
    if not bom:
        raise HTTPException(status_code=404, detail="BOM analysis not found")
    items = db.query(BOMItem).filter(BOMItem.bom_id == bom.id).order_by(BOMItem.row_number.asc()).all()
    data = _serialize_bom(bom)
    data["items"] = [
        {
            "id": it.id,
            "row_number": it.row_number,
            "reference_designator": it.reference_designator,
            "part_number": it.part_number,
            "manufacturer": it.manufacturer,
            "description": it.description,
            "quantity": it.quantity,
            "package": it.package,
            "supplier": it.supplier,
            "lifecycle_status": it.lifecycle_status,
            "risk_level": it.risk_level,
            "available_suppliers": it.available_suppliers_json,
            "estimated_lead_time": it.estimated_lead_time,
            "single_source_risk": it.single_source_risk,
            "alternatives": it.alternatives_json,
            "datasheet_url": it.datasheet_url,
            "source_links": it.source_links_json,
            "analysis_explanation": it.analysis_explanation,
            "data_source": it.data_source,
            "last_checked_at": it.last_checked_at.isoformat() if it.last_checked_at else "",
        }
        for it in items
    ]
    return data


@router.get("/{bom_id}/export/{fmt}")
def export_bom_report(
    bom_id: int,
    fmt: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    bom = db.query(BOMUpload).filter(BOMUpload.id == bom_id, BOMUpload.user_id == current_user.id).first()
    if not bom:
        raise HTTPException(status_code=404, detail="BOM analysis not found")
    items = db.query(BOMItem).filter(BOMItem.bom_id == bom.id).order_by(BOMItem.row_number.asc()).all()

    fmt = fmt.lower()
    base = bom.filename.rsplit(".", 1)[0]
    if fmt == "csv":
        return Response(
            content=export_bom_csv(bom, items),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{base}_health_report.csv"'},
        )
    if fmt == "xlsx":
        return Response(
            content=export_bom_xlsx(bom, items),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{base}_health_report.xlsx"'},
        )
    if fmt == "pdf":
        return Response(
            content=export_bom_pdf(bom, items),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{base}_health_report.pdf"'},
        )
    raise HTTPException(status_code=400, detail="Unsupported format. Use csv, xlsx, or pdf.")


@router.delete("/{bom_id}")
def delete_bom(bom_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    bom = db.query(BOMUpload).filter(BOMUpload.id == bom_id, BOMUpload.user_id == current_user.id).first()
    if not bom:
        raise HTTPException(status_code=404, detail="BOM analysis not found")
    db.delete(bom)
    db.commit()
    return {"deleted": True}
