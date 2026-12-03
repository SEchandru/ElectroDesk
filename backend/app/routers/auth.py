from __future__ import annotations

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..limiter import limiter
from ..models import User, UserSetting
from ..security import (
    create_access_token,
    decrypt_secret,
    encrypt_secret,
    get_current_user,
    hash_password,
    verify_password,
)


router = APIRouter(prefix="/api", tags=["Auth & Settings"])


class RegisterRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class SettingsUpdateRequest(BaseModel):
    theme: Optional[str] = None
    unit_system: Optional[str] = None
    default_currency: Optional[str] = None
    llm_provider: Optional[str] = None
    llm_model: Optional[str] = None
    llm_api_key: Optional[str] = None
    mouser_api_key: Optional[str] = None
    digikey_client_id: Optional[str] = None
    digikey_client_secret: Optional[str] = None
    preferred_distributors: Optional[List[str]] = None


def _mask(secret: str) -> str:
    if not secret:
        return ""
    if len(secret) <= 6:
        return "******"
    return f"{secret[:3]}...{secret[-4:]}"


def _serialize_settings(us: UserSetting) -> dict:
    app_cfg = get_settings()
    llm_dec = decrypt_secret(us.llm_api_key_enc)
    m_dec = decrypt_secret(us.mouser_api_key_enc)
    dk_id_dec = decrypt_secret(us.digikey_client_id_enc)
    dk_sec_dec = decrypt_secret(us.digikey_client_secret_enc)
    return {
        "theme": us.theme,
        "unit_system": us.unit_system,
        "default_currency": us.default_currency,
        "llm_provider": us.llm_provider,
        "llm_model": us.llm_model,
        "llm_api_key_configured": bool(llm_dec or app_cfg.OPENAI_API_KEY or app_cfg.GEMINI_API_KEY or app_cfg.ANTHROPIC_API_KEY),
        "llm_api_key_masked": _mask(llm_dec),
        "mouser_configured": bool(m_dec or app_cfg.MOUSER_API_KEY),
        "mouser_masked": _mask(m_dec),
        "digikey_configured": bool((dk_id_dec and dk_sec_dec) or (app_cfg.DIGIKEY_CLIENT_ID and app_cfg.DIGIKEY_CLIENT_SECRET)),
        "preferred_distributors": us.preferred_distributors or [],
    }


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
@limiter.limit(get_settings().RATE_LIMIT_AUTH)
def register(request: Request, payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="An account with this email already exists.")
    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="engineer",
    )
    db.add(user)
    db.flush()
    us = UserSetting(user_id=user.id)
    db.add(us)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role},
    }


@router.post("/auth/login")
@limiter.limit(get_settings().RATE_LIMIT_AUTH)
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not user.settings:
        db.add(UserSetting(user_id=user.id))
        db.commit()
    token = create_access_token(user.id, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role},
    }


@router.get("/auth/me")
def me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "role": current_user.role,
        "created_at": current_user.created_at.isoformat(),
    }


@router.get("/settings")
def get_user_settings(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    if not us:
        us = UserSetting(user_id=current_user.id)
        db.add(us)
        db.commit()
        db.refresh(us)
    return _serialize_settings(us)


@router.put("/settings")
def update_user_settings(
    payload: SettingsUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    if not us:
        us = UserSetting(user_id=current_user.id)
        db.add(us)

    if payload.theme in ("dark", "light"):
        us.theme = payload.theme
    if payload.unit_system in ("SI", "Imperial"):
        us.unit_system = payload.unit_system
    if payload.default_currency in ("INR", "USD", "EUR"):
        us.default_currency = payload.default_currency
    if payload.llm_provider in ("auto", "openai", "gemini", "anthropic", "none"):
        us.llm_provider = payload.llm_provider
    if payload.llm_model is not None:
        us.llm_model = payload.llm_model.strip()
    if payload.llm_api_key is not None and payload.llm_api_key.strip() != "":
        us.llm_api_key_enc = encrypt_secret(payload.llm_api_key.strip())
    if payload.mouser_api_key is not None and payload.mouser_api_key.strip() != "":
        us.mouser_api_key_enc = encrypt_secret(payload.mouser_api_key.strip())
    if payload.digikey_client_id is not None and payload.digikey_client_id.strip() != "":
        us.digikey_client_id_enc = encrypt_secret(payload.digikey_client_id.strip())
    if payload.digikey_client_secret is not None and payload.digikey_client_secret.strip() != "":
        us.digikey_client_secret_enc = encrypt_secret(payload.digikey_client_secret.strip())
    if payload.preferred_distributors is not None:
        us.preferred_distributors = payload.preferred_distributors

    db.commit()
    db.refresh(us)
    return _serialize_settings(us)
