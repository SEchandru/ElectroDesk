from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import AIConversation, AIConversationMessage, User, UserSetting
from ..security import decrypt_secret, get_current_user
from ..services.assistant_service import consult_assistant
from ..services.llm_provider import LLMProvider


router = APIRouter(prefix="/api/assistant", tags=["Global AI Engineering Assistant"])


class AssistantAskRequest(BaseModel):
    message: str = Field(..., min_length=2, max_length=2000)
    conversation_id: Optional[int] = None
    project_id: Optional[int] = None
    datasheet_id: Optional[int] = None
    context_module: str = "global"


@router.post("/ask")
async def ask_engineering_assistant(
    payload: AssistantAskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    us = db.query(UserSetting).filter(UserSetting.user_id == current_user.id).first()
    llm = LLMProvider(
        provider=us.llm_provider if us else "auto",
        api_key=decrypt_secret(us.llm_api_key_enc) if us else "",
        model=us.llm_model if us else "",
    )

    conv = None
    if payload.conversation_id:
        conv = db.query(AIConversation).filter(
            AIConversation.id == payload.conversation_id,
            AIConversation.user_id == current_user.id,
        ).first()
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found")
    else:
        conv = AIConversation(
            user_id=current_user.id,
            project_id=payload.project_id,
            datasheet_id=payload.datasheet_id,
            title=payload.message[:70],
            context_module=payload.context_module,
        )
        db.add(conv)
        db.flush()

    db.add(AIConversationMessage(
        conversation_id=conv.id,
        role="user",
        content=payload.message,
    ))

    result = await consult_assistant(
        db=db,
        query=payload.message,
        llm=llm,
        datasheet_id=payload.datasheet_id or conv.datasheet_id,
        user_id=current_user.id,
        context_module=payload.context_module,
    )

    db.add(AIConversationMessage(
        conversation_id=conv.id,
        role="assistant",
        content=result["answer"],
        citations_json=result["citations"],
        calculations_json=result["calculations"],
        warnings_json=result["warnings"],
    ))
    db.commit()

    return {
        "conversation_id": conv.id,
        **result,
    }


@router.get("/conversations")
def list_conversations(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    convs = (
        db.query(AIConversation)
        .filter(AIConversation.user_id == current_user.id)
        .order_by(AIConversation.updated_at.desc())
        .limit(20)
        .all()
    )
    return [
        {
            "id": c.id,
            "title": c.title,
            "project_id": c.project_id,
            "datasheet_id": c.datasheet_id,
            "context_module": c.context_module,
            "updated_at": c.updated_at.isoformat(),
        }
        for c in convs
    ]


@router.get("/conversations/{conv_id}")
def get_conversation_messages(conv_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    conv = db.query(AIConversation).filter(
        AIConversation.id == conv_id, AIConversation.user_id == current_user.id
    ).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    msgs = (
        db.query(AIConversationMessage)
        .filter(AIConversationMessage.conversation_id == conv.id)
        .order_by(AIConversationMessage.created_at.asc())
        .all()
    )
    return {
        "id": conv.id,
        "title": conv.title,
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "citations": m.citations_json,
                "calculations": m.calculations_json,
                "warnings": m.warnings_json,
                "created_at": m.created_at.isoformat(),
            }
            for m in msgs
        ],
    }
