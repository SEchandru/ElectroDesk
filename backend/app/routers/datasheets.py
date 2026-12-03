from __future__ import annotations

import hashlib
import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..models import AIConversation, AIConversationMessage, Datasheet, DatasheetExtract, Project, User, UserSetting
from ..security import decrypt_secret, get_current_user
from ..services.datasheet_service import (
    answer_datasheet_question,
    chunk_datasheet_pages,
    extract_pdf_pages,
    extract_structured_summary,
)
from ..services.llm_provider import LLMProvider


router = APIRouter(prefix="/api/datasheets", tags=["AI Datasheet Reader"])


class DatasheetAskRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)


class DatasheetCompareRequest(BaseModel):
    datasheet_ids: List[int] = Field(..., min_length=2, max_length=5)


def _get_llm_for_user(db: Session, user: User) -> LLMProvider:
    us = db.query(UserSetting).filter(UserSetting.user_id == user.id).first()
    if us:
        return LLMProvider(
            provider=us.llm_provider,
            api_key=decrypt_secret(us.llm_api_key_enc),
            model=us.llm_model,
        )
    return LLMProvider()


@router.post("/upload", status_code=201)
async def upload_datasheet(
    file: UploadFile = File(...),
    project_id: Optional[int] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files (.pdf) are supported for datasheet analysis.")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.MAX_UPLOAD_SIZE_MB} MB limit.")
    if not content.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="Invalid PDF signature. Upload a valid PDF datasheet.")

    if project_id is not None:
        proj = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
        if not proj:
            raise HTTPException(status_code=404, detail="Target project not found.")

    sha256 = hashlib.sha256(content).hexdigest()
    safe_name = f"{current_user.id}_{uuid.uuid4().hex}.pdf"
    user_dir = settings.upload_path / f"user_{current_user.id}"
    user_dir.mkdir(parents=True, exist_ok=True)
    file_path = user_dir / safe_name
    file_path.write_bytes(content)

    pages, method, ocr_status = extract_pdf_pages(file_path)
    summary = extract_structured_summary(pages, file.filename)
    chunks = chunk_datasheet_pages(pages)

    ds = Datasheet(
        user_id=current_user.id,
        project_id=project_id,
        filename=safe_name,
        original_filename=Path(file.filename).name,
        file_path=str(file_path),
        file_size=len(content),
        sha256=sha256,
        page_count=len(pages),
        extraction_method=method,
        ocr_status=ocr_status,
        status="ready" if chunks else "needs_ocr",
        component_name=summary.get("component_name", ""),
        manufacturer=summary.get("manufacturer", ""),
        part_number=summary.get("part_number", ""),
        category=summary.get("category", "General IC"),
        package=summary.get("package", ""),
        summary_json=summary,
    )
    db.add(ds)
    db.flush()

    llm = _get_llm_for_user(db, current_user)
    embeddings = None
    if chunks and llm.is_llm_configured:
        embeddings = await llm.embed_texts([c["content"][:3000] for c in chunks[:32]])

    for idx, ch in enumerate(chunks):
        emb = embeddings[idx] if (embeddings and idx < len(embeddings)) else None
        db.add(DatasheetExtract(
            datasheet_id=ds.id,
            page_number=ch["page_number"],
            chunk_index=ch["chunk_index"],
            section_title=ch["section_title"],
            content=ch["content"],
            tokens_json=ch["tokens"],
            embedding_json=emb,
        ))
    db.commit()
    db.refresh(ds)

    return _serialize_datasheet(ds, include_summary=True)


def _serialize_datasheet(ds: Datasheet, include_summary: bool = False) -> dict:
    data = {
        "id": ds.id,
        "original_filename": ds.original_filename,
        "file_size": ds.file_size,
        "page_count": ds.page_count,
        "extraction_method": ds.extraction_method,
        "ocr_status": ds.ocr_status,
        "status": ds.status,
        "component_name": ds.component_name,
        "manufacturer": ds.manufacturer,
        "part_number": ds.part_number,
        "category": ds.category,
        "package": ds.package,
        "project_id": ds.project_id,
        "created_at": ds.created_at.isoformat(),
    }
    if include_summary:
        data["summary"] = ds.summary_json
    return data


@router.get("")
def list_datasheets(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Datasheet).filter(Datasheet.user_id == current_user.id).order_by(Datasheet.created_at.desc()).all()
    return [_serialize_datasheet(d, include_summary=True) for d in rows]


@router.get("/{datasheet_id}")
def get_datasheet(datasheet_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ds = db.query(Datasheet).filter(Datasheet.id == datasheet_id, Datasheet.user_id == current_user.id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Datasheet not found")
    return _serialize_datasheet(ds, include_summary=True)


@router.get("/{datasheet_id}/history")
def get_datasheet_qa_history(datasheet_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ds = db.query(Datasheet).filter(Datasheet.id == datasheet_id, Datasheet.user_id == current_user.id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Datasheet not found")
    conv = db.query(AIConversation).filter(
        AIConversation.datasheet_id == ds.id,
        AIConversation.user_id == current_user.id,
        AIConversation.context_module == "datasheet_reader",
    ).order_by(AIConversation.id.desc()).first()
    if not conv:
        return []
    msgs = db.query(AIConversationMessage).filter(AIConversationMessage.conversation_id == conv.id).order_by(AIConversationMessage.id.asc()).all()
    history = []
    pending_q = None
    for m in msgs:
        if m.role == "user":
            pending_q = m.content
        elif m.role == "assistant" and pending_q is not None:
            history.append({
                "question": pending_q,
                "answer": m.content,
                "citations": m.citations_json or [],
                "found": "not found in the uploaded datasheet" not in m.content.lower(),
            })
            pending_q = None
    return history


@router.post("/{datasheet_id}/ask")
async def ask_datasheet(
    datasheet_id: int,
    payload: DatasheetAskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ds = db.query(Datasheet).filter(Datasheet.id == datasheet_id, Datasheet.user_id == current_user.id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Datasheet not found")
    chunks = db.query(DatasheetExtract).filter(DatasheetExtract.datasheet_id == ds.id).all()
    llm = _get_llm_for_user(db, current_user)
    res = await answer_datasheet_question(payload.question, ds.original_filename, chunks, llm)

    conv = db.query(AIConversation).filter(
        AIConversation.datasheet_id == ds.id,
        AIConversation.user_id == current_user.id,
        AIConversation.context_module == "datasheet_reader",
    ).first()
    if not conv:
        conv = AIConversation(
            user_id=current_user.id,
            project_id=ds.project_id,
            datasheet_id=ds.id,
            title=f"Datasheet Q&A: {ds.part_number or ds.original_filename}",
            context_module="datasheet_reader",
        )
        db.add(conv)
        db.flush()
    db.add(AIConversationMessage(conversation_id=conv.id, role="user", content=payload.question))
    db.add(AIConversationMessage(conversation_id=conv.id, role="assistant", content=res["answer"], citations_json=res.get("citations", [])))
    db.commit()
    return res


@router.post("/compare")
def compare_datasheets(
    payload: DatasheetCompareRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sheets = (
        db.query(Datasheet)
        .filter(Datasheet.id.in_(payload.datasheet_ids), Datasheet.user_id == current_user.id)
        .all()
    )
    if len(sheets) < 2:
        raise HTTPException(status_code=404, detail="Select at least 2 uploaded datasheets owned by your account.")

    rows = [
        {
            "parameter": "Manufacturer",
            "differs": len({d.manufacturer or "Unknown" for d in sheets}) > 1,
            "values": [{"datasheet_id": d.id, "value": d.manufacturer or "Unknown", "page": 1} for d in sheets],
        },
        {
            "parameter": "Category",
            "differs": len({d.category for d in sheets}) > 1,
            "values": [{"datasheet_id": d.id, "value": d.category, "page": 1} for d in sheets],
        },
        {
            "parameter": "Package",
            "differs": len({d.package or "Not specified" for d in sheets}) > 1,
            "values": [{"datasheet_id": d.id, "value": d.package or "Not specified", "page": 1} for d in sheets],
        },
    ]

    spec_keys = [
        "operating_voltage", "maximum_voltage", "operating_current", "maximum_current",
        "power_rating", "operating_temperature", "pin_count", "package_type",
    ]
    for key in spec_keys:
        vals = []
        for ds in sheets:
            gen = (ds.summary_json or {}).get("general_specs", {})
            entry = gen.get(key, {})
            vals.append({
                "datasheet_id": ds.id,
                "value": entry.get("value", "Not specified"),
                "page": entry.get("page"),
            })
        distinct = {v["value"] for v in vals}
        rows.append({
            "parameter": key.replace("_", " ").title(),
            "differs": len(distinct) > 1,
            "values": vals,
        })

    # Include union of category-specific keys not already in general_specs
    cat_keys: List[str] = []
    for ds in sheets:
        for k in ((ds.summary_json or {}).get("category_specs", {}) or {}).keys():
            if k not in spec_keys and k not in cat_keys:
                cat_keys.append(k)
    for key in cat_keys:
        vals = []
        for ds in sheets:
            cs = (ds.summary_json or {}).get("category_specs", {})
            entry = cs.get(key, {})
            val = entry.get("value", "—") if isinstance(entry, dict) else str(entry)
            pg = entry.get("page") if isinstance(entry, dict) else None
            vals.append({"datasheet_id": ds.id, "value": val, "page": pg})
        distinct = {v["value"] for v in vals}
        rows.append({
            "parameter": key.replace("_", " ").title(),
            "differs": len(distinct) > 1,
            "values": vals,
        })

    iface_vals = [", ".join((d.summary_json or {}).get("interfaces", [])) or "None detected" for d in sheets]
    rows.append({
        "parameter": "Communication Interfaces",
        "differs": len(set(iface_vals)) > 1,
        "values": [{"datasheet_id": d.id, "value": iface_vals[i], "page": 1} for i, d in enumerate(sheets)],
    })

    return {
        "datasheets": [_serialize_datasheet(d) for d in sheets],
        "comparison_rows": rows,
        "interfaces": [
            {"datasheet_id": d.id, "part_number": d.part_number, "interfaces": (d.summary_json or {}).get("interfaces", [])}
            for d in sheets
        ],
    }


@router.delete("/{datasheet_id}")
def delete_datasheet(datasheet_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ds = db.query(Datasheet).filter(Datasheet.id == datasheet_id, Datasheet.user_id == current_user.id).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Datasheet not found")
    try:
        p = Path(ds.file_path)
        if p.exists():
            p.unlink()
    except Exception:
        pass
    db.delete(ds)
    db.commit()
    return {"deleted": True}
