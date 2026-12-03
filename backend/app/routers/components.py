from __future__ import annotations

from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Component, User, UserSetting
from ..security import decrypt_secret, get_optional_user
from ..services.component_service import get_india_supplier_listings
from ..services.llm_provider import LLMProvider
from ..services.replacement_service import find_ic_replacements


router = APIRouter(prefix="/api/components", tags=["Component Finder & IC Replacement"])


class ReplacementRequest(BaseModel):
    part_number: str = Field(..., min_length=2, max_length=150)
    manufacturer: str = ""
    datasheet_id: Optional[int] = None
    application: str = ""
    required_specs: Dict[str, Any] = Field(default_factory=dict)


def _supplier_keys(db: Session, user: Optional[User]) -> tuple[str, str, str]:
    if not user:
        return ("", "", "")
    us = db.query(UserSetting).filter(UserSetting.user_id == user.id).first()
    if not us:
        return ("", "", "")
    return (
        decrypt_secret(us.mouser_api_key_enc),
        decrypt_secret(us.digikey_client_id_enc),
        decrypt_secret(us.digikey_client_secret_enc),
    )


@router.get("/search")
async def search_components(
    q: str = Query("", max_length=120),
    category: str = Query("", max_length=80),
    package: str = Query("", max_length=80),
    lifecycle_status: str = Query("", max_length=40),
    min_voltage_v: Optional[float] = Query(None),
    min_current_ma: Optional[float] = Query(None),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    term = q.strip()
    query = db.query(Component)
    if term:
        query = query.filter(
            (Component.part_number.ilike(f"%{term}%"))
            | (Component.name.ilike(f"%{term}%"))
            | (Component.description.ilike(f"%{term}%"))
            | (Component.manufacturer_name.ilike(f"%{term}%"))
        )
    if category:
        query = query.filter(Component.category.ilike(f"%{category.strip()}%"))
    if package:
        query = query.filter(Component.package.ilike(f"%{package.strip()}%"))
    if lifecycle_status:
        query = query.filter(Component.lifecycle_status.ilike(lifecycle_status.strip()))

    candidates = query.limit(50).all()
    matches = []
    for c in candidates:
        sp = c.specs or {}
        if min_voltage_v is not None:
            vmax = sp.get("vin_max_v") or sp.get("vds_max_v") or sp.get("vout_v")
            if vmax is not None and float(vmax) < min_voltage_v:
                continue
        if min_current_ma is not None:
            imax = sp.get("max_current_ma") or (float(sp["id_max_a"]) * 1000.0 if sp.get("id_max_a") else None)
            if imax is not None and float(imax) < min_current_ma:
                continue
        matches.append(c)
        if len(matches) >= 20:
            break

    m_key, dk_id, dk_sec = _supplier_keys(db, current_user)

    # Always provide India supplier lookup for the top query term or primary match
    primary_pn = matches[0].part_number if matches else (term or "ESP32-WROOM-32")
    listings = await get_india_supplier_listings(primary_pn, mouser_key=m_key, digikey_id=dk_id, digikey_secret=dk_sec)

    alternatives = []
    if matches:
        rep = await find_ic_replacements(db, matches[0].part_number)
        alternatives = rep.get("recommendations", [])[:5]

    return {
        "query": term,
        "matches": [
            {
                "id": c.id,
                "part_number": c.part_number,
                "manufacturer": c.manufacturer_name,
                "name": c.name,
                "category": c.category,
                "package": c.package,
                "description": c.description,
                "datasheet_url": c.datasheet_url,
                "lifecycle_status": c.lifecycle_status,
                "specs": c.specs,
                "pinout": c.pinout,
                "source_name": c.source_name,
                "last_verified_at": c.last_verified_at.isoformat() if c.last_verified_at else "",
            }
            for c in matches
        ],
        "supplier_listings": listings,
        "alternatives": alternatives,
    }


@router.post("/replace")
async def analyze_ic_replacement(
    payload: ReplacementRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    llm = LLMProvider()
    if current_user:
        us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
        if us:
            llm = LLMProvider(us.llm_provider, decrypt_secret(us.llm_api_key_enc), us.llm_model)
    return await find_ic_replacements(
        db=db,
        part_number=payload.part_number,
        manufacturer=payload.manufacturer,
        datasheet_id=payload.datasheet_id,
        required_specs=payload.required_specs,
        application=payload.application,
        llm=llm,
    )


@router.get("/{part_number}")
async def get_component_detail(
    part_number: str,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    comp = db.query(Component).filter(Component.part_number.ilike(part_number.strip())).first()
    if not comp:
        raise HTTPException(status_code=404, detail=f"Component '{part_number}' not found in reference catalog.")
    m_key, dk_id, dk_sec = _supplier_keys(db, current_user)
    listings = await get_india_supplier_listings(comp.part_number, mouser_key=m_key, digikey_id=dk_id, digikey_secret=dk_sec)
    rep = await find_ic_replacements(db, comp.part_number)
    return {
        "component": {
            "id": comp.id,
            "part_number": comp.part_number,
            "manufacturer": comp.manufacturer_name,
            "name": comp.name,
            "category": comp.category,
            "package": comp.package,
            "description": comp.description,
            "datasheet_url": comp.datasheet_url,
            "lifecycle_status": comp.lifecycle_status,
            "specs": comp.specs,
            "pinout": comp.pinout,
            "source_name": comp.source_name,
        },
        "supplier_listings": listings,
        "alternatives": rep.get("recommendations", []),
    }
