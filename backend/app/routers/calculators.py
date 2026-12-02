from __future__ import annotations

from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Calculation, Project, SavedCalculation, User
from ..security import get_current_user, get_optional_user
from ..services.calculator_engine import run_calculation
from ..services.pcb_engine import run_pcb_calculation


router = APIRouter(prefix="/api/calculators", tags=["Engineering Calculators"])


class CalcRunRequest(BaseModel):
    calc_type: str
    inputs: Dict[str, Any] = Field(default_factory=dict)


class CalcSaveRequest(BaseModel):
    calculation_id: int
    project_id: Optional[int] = None
    label: str = ""
    notes: str = ""


@router.post("/run")
def execute_electronics_calc(
    payload: CalcRunRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    try:
        result = run_calculation(payload.calc_type, payload.inputs)
    except (ValueError, KeyError, TypeError, ZeroDivisionError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    calc = Calculation(
        user_id=current_user.id if current_user else None,
        calc_type=result["calc_type"],
        category=result["category"],
        title=result["title"],
        inputs_json=payload.inputs,
        outputs_json=result["outputs"],
        formula=result["formula"],
        steps_json=result["steps"],
        explanation=result["explanation"],
    )
    db.add(calc)
    db.commit()
    db.refresh(calc)
    result["calculation_id"] = calc.id
    return result


@router.post("/pcb/run")
def execute_pcb_calc(
    payload: CalcRunRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    try:
        result = run_pcb_calculation(payload.calc_type, payload.inputs)
    except (ValueError, KeyError, TypeError, ZeroDivisionError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    calc = Calculation(
        user_id=current_user.id if current_user else None,
        calc_type=result["calc_type"],
        category=result["category"],
        title=result["title"],
        inputs_json=payload.inputs,
        outputs_json=result["outputs"],
        formula=result["formula"],
        steps_json=result["steps"],
        explanation=result["explanation"],
    )
    db.add(calc)
    db.commit()
    db.refresh(calc)
    result["calculation_id"] = calc.id
    return result


@router.get("/history")
def calculation_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Calculation)
        .filter(Calculation.user_id == current_user.id)
        .order_by(Calculation.created_at.desc())
        .limit(40)
        .all()
    )
    return [
        {
            "id": r.id, "calc_type": r.calc_type, "category": r.category, "title": r.title,
            "inputs": r.inputs_json, "outputs": r.outputs_json, "formula": r.formula,
            "steps": r.steps_json, "explanation": r.explanation, "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/save", status_code=201)
def save_calculation_to_project(
    payload: CalcSaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    calc = db.query(Calculation).filter(Calculation.id == payload.calculation_id).first()
    if not calc:
        raise HTTPException(status_code=404, detail="Calculation not found")
    if payload.project_id is not None:
        proj = db.query(Project).filter(Project.id == payload.project_id, Project.user_id == current_user.id).first()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
    sc = SavedCalculation(
        user_id=current_user.id,
        project_id=payload.project_id,
        calculation_id=calc.id,
        label=payload.label.strip() or calc.title,
        notes=payload.notes.strip(),
    )
    db.add(sc)
    db.commit()
    db.refresh(sc)
    return {"id": sc.id, "label": sc.label, "project_id": sc.project_id}
