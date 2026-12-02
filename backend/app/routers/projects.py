from __future__ import annotations

from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    AIConversation,
    BOMUpload,
    Calculation,
    Datasheet,
    PinAssignment,
    Project,
    ProjectComponent,
    SavedCalculation,
    SavedComponent,
    User,
)
from ..security import get_current_user


router = APIRouter(prefix="/api", tags=["Projects & Library"])


class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=200)
    description: str = ""
    category: str = "Embedded Systems"
    pcb_notes: str = ""


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    status: Optional[str] = None
    pcb_notes: Optional[str] = None


class ProjectComponentCreate(BaseModel):
    part_number: str = Field(..., min_length=1, max_length=150)
    manufacturer: str = ""
    reference_designator: str = ""
    quantity: int = Field(default=1, ge=1)
    package: str = ""
    notes: str = ""
    component_id: Optional[int] = None


class SavedComponentCreate(BaseModel):
    part_number: str = Field(..., min_length=1, max_length=150)
    manufacturer: str = ""
    category: str = ""
    package: str = ""
    datasheet_url: str = ""
    specs: Dict[str, Any] = Field(default_factory=dict)
    notes: str = ""
    component_id: Optional[int] = None


@router.get("/dashboard/stats")
def dashboard_stats(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    projects = db.query(Project).filter(Project.user_id == current_user.id).all()
    datasheets = db.query(Datasheet).filter(Datasheet.user_id == current_user.id).all()
    boms = db.query(BOMUpload).filter(BOMUpload.user_id == current_user.id).all()
    saved_calcs = db.query(SavedCalculation).filter(SavedCalculation.user_id == current_user.id).all()
    pin_plans = db.query(PinAssignment).filter(PinAssignment.user_id == current_user.id).all()
    saved_comps = db.query(SavedComponent).filter(SavedComponent.user_id == current_user.id).all()

    bom_risk = {
        "green": sum(b.green_count for b in boms),
        "yellow": sum(b.yellow_count for b in boms),
        "orange": sum(b.orange_count for b in boms),
        "red": sum(b.red_count for b in boms),
        "gray": sum(b.gray_count for b in boms),
    }

    return {
        "counts": {
            "active_projects": sum(1 for p in projects if p.status == "active"),
            "total_projects": len(projects),
            "datasheets": len(datasheets),
            "bom_analyses": len(boms),
            "saved_calculations": len(saved_calcs),
            "pin_configurations": len(pin_plans),
            "saved_components": len(saved_comps),
        },
        "bom_risk_summary": bom_risk,
        "recent_projects": [
            {
                "id": p.id, "name": p.name, "category": p.category,
                "status": p.status, "updated_at": p.updated_at.isoformat(),
            }
            for p in sorted(projects, key=lambda x: x.updated_at, reverse=True)[:5]
        ],
        "recent_boms": [
            {
                "id": b.id, "filename": b.filename, "status": b.status,
                "total_items": b.total_items, "red_count": b.red_count, "orange_count": b.orange_count,
                "created_at": b.created_at.isoformat(),
            }
            for b in sorted(boms, key=lambda x: x.created_at, reverse=True)[:5]
        ],
    }


@router.get("/projects")
def list_projects(
    q: str = Query("", max_length=120),
    status: str = Query("all"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Project).filter(Project.user_id == current_user.id)
    if status in ("active", "archived"):
        query = query.filter(Project.status == status)
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter((Project.name.ilike(like)) | (Project.description.ilike(like)))
    projects = query.order_by(Project.updated_at.desc()).all()
    return [
        {
            "id": p.id, "name": p.name, "description": p.description,
            "category": p.category, "status": p.status, "pcb_notes": p.pcb_notes,
            "component_count": len(p.components),
            "datasheet_count": len(p.datasheets),
            "calculation_count": len(p.saved_calculations),
            "pin_plan_count": len(p.pin_assignments),
            "bom_count": len(p.bom_uploads),
            "created_at": p.created_at.isoformat(),
            "updated_at": p.updated_at.isoformat(),
        }
        for p in projects
    ]


@router.post("/projects", status_code=201)
def create_project(payload: ProjectCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    proj = Project(
        user_id=current_user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        category=payload.category.strip(),
        pcb_notes=payload.pcb_notes.strip(),
    )
    db.add(proj)
    db.commit()
    db.refresh(proj)
    return {
        "id": proj.id, "name": proj.name, "description": proj.description,
        "category": proj.category, "status": proj.status, "pcb_notes": proj.pcb_notes,
        "created_at": proj.created_at.isoformat(), "updated_at": proj.updated_at.isoformat(),
    }


@router.get("/projects/{project_id}")
def get_project_detail(project_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    calcs = (
        db.query(SavedCalculation, Calculation)
        .join(Calculation, SavedCalculation.calculation_id == Calculation.id)
        .filter(SavedCalculation.project_id == p.id, SavedCalculation.user_id == current_user.id)
        .all()
    )
    convos = db.query(AIConversation).filter(AIConversation.project_id == p.id, AIConversation.user_id == current_user.id).all()

    return {
        "id": p.id, "name": p.name, "description": p.description,
        "category": p.category, "status": p.status, "pcb_notes": p.pcb_notes,
        "created_at": p.created_at.isoformat(), "updated_at": p.updated_at.isoformat(),
        "components": [
            {
                "id": c.id, "part_number": c.part_number, "manufacturer": c.manufacturer,
                "reference_designator": c.reference_designator, "quantity": c.quantity,
                "package": c.package, "notes": c.notes,
            }
            for c in p.components
        ],
        "datasheets": [
            {
                "id": d.id, "original_filename": d.original_filename,
                "part_number": d.part_number, "category": d.category, "status": d.status,
            }
            for d in p.datasheets
        ],
        "calculations": [
            {
                "saved_id": sc.id, "label": sc.label or calc.title, "calc_type": calc.calc_type,
                "outputs": calc.outputs_json, "formula": calc.formula, "created_at": sc.created_at.isoformat(),
            }
            for sc, calc in calcs
        ],
        "pin_assignments": [
            {
                "id": pa.id, "name": pa.name, "mcu_id": pa.mcu_id,
                "conflict_summary": pa.conflict_summary_json, "updated_at": pa.updated_at.isoformat(),
            }
            for pa in p.pin_assignments
        ],
        "boms": [
            {
                "id": b.id, "filename": b.filename, "status": b.status,
                "total_items": b.total_items, "red_count": b.red_count, "orange_count": b.orange_count,
            }
            for b in p.bom_uploads
        ],
        "ai_conversations": [
            {"id": cv.id, "title": cv.title, "context_module": cv.context_module, "updated_at": cv.updated_at.isoformat()}
            for cv in convos
        ],
    }


@router.put("/projects/{project_id}")
def update_project(
    project_id: int,
    payload: ProjectUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    if payload.name is not None:
        p.name = payload.name.strip()
    if payload.description is not None:
        p.description = payload.description.strip()
    if payload.category is not None:
        p.category = payload.category.strip()
    if payload.status in ("active", "archived"):
        p.status = payload.status
    if payload.pcb_notes is not None:
        p.pcb_notes = payload.pcb_notes
    db.commit()
    db.refresh(p)
    return {"id": p.id, "name": p.name, "status": p.status, "pcb_notes": p.pcb_notes}


@router.delete("/projects/{project_id}")
def delete_project(project_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(p)
    db.commit()
    return {"deleted": True}


@router.post("/projects/{project_id}/components", status_code=201)
def add_project_component(
    project_id: int,
    payload: ProjectComponentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    pc = ProjectComponent(
        project_id=p.id,
        user_id=current_user.id,
        component_id=payload.component_id,
        part_number=payload.part_number.strip(),
        manufacturer=payload.manufacturer.strip(),
        reference_designator=payload.reference_designator.strip(),
        quantity=payload.quantity,
        package=payload.package.strip(),
        notes=payload.notes.strip(),
    )
    db.add(pc)
    db.commit()
    db.refresh(pc)
    return {"id": pc.id, "part_number": pc.part_number}


@router.delete("/projects/{project_id}/components/{comp_id}")
def remove_project_component(
    project_id: int,
    comp_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pc = db.query(ProjectComponent).filter(
        ProjectComponent.id == comp_id,
        ProjectComponent.project_id == project_id,
        ProjectComponent.user_id == current_user.id,
    ).first()
    if not pc:
        raise HTTPException(status_code=404, detail="Project component not found")
    db.delete(pc)
    db.commit()
    return {"deleted": True}


@router.get("/saved-components")
def list_saved_components(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.query(SavedComponent).filter(SavedComponent.user_id == current_user.id).order_by(SavedComponent.created_at.desc()).all()
    return [
        {
            "id": i.id, "part_number": i.part_number, "manufacturer": i.manufacturer,
            "category": i.category, "package": i.package, "datasheet_url": i.datasheet_url,
            "specs": i.specs, "notes": i.notes, "created_at": i.created_at.isoformat(),
        }
        for i in items
    ]


@router.post("/saved-components", status_code=201)
def save_component(payload: SavedComponentCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = SavedComponent(
        user_id=current_user.id,
        component_id=payload.component_id,
        part_number=payload.part_number.strip(),
        manufacturer=payload.manufacturer.strip(),
        category=payload.category.strip(),
        package=payload.package.strip(),
        datasheet_url=payload.datasheet_url.strip(),
        specs=payload.specs,
        notes=payload.notes.strip(),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return {"id": item.id, "part_number": item.part_number}


@router.delete("/saved-components/{saved_id}")
def delete_saved_component(saved_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.query(SavedComponent).filter(SavedComponent.id == saved_id, SavedComponent.user_id == current_user.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Saved component not found")
    db.delete(item)
    db.commit()
    return {"deleted": True}
