from __future__ import annotations

import math
import re
from collections import Counter
from typing import Any, Dict, List, Optional

import httpx

from ..config import get_settings


class LLMProvider:
    """Provider abstraction layer supporting OpenAI, Gemini, Anthropic, and deterministic offline mode."""

    def __init__(
        self,
        provider: str = "auto",
        api_key: str = "",
        model: str = "",
    ):
        self.settings = get_settings()
        self.provider = provider or self.settings.LLM_PROVIDER
        self.custom_api_key = api_key.strip()
        self.custom_model = model.strip()

    def resolve_active(self) -> tuple[str, str, str]:
        """Returns (provider_name, api_key, model_name)."""
        if self.provider == "none":
            return ("none", "", "")
        if self.provider == "openai" or (self.provider == "auto" and (self.custom_api_key.startswith("sk-") or self.settings.OPENAI_API_KEY)):
            key = self.custom_api_key or self.settings.OPENAI_API_KEY
            if key:
                return ("openai", key, self.custom_model or self.settings.OPENAI_MODEL)
        if self.provider == "gemini" or (self.provider == "auto" and (self.custom_api_key.startswith("AIza") or self.settings.GEMINI_API_KEY)):
            key = self.custom_api_key or self.settings.GEMINI_API_KEY
            if key:
                return ("gemini", key, self.custom_model or self.settings.GEMINI_MODEL)
        if self.provider == "anthropic" or (self.provider == "auto" and (self.custom_api_key.startswith("sk-ant-") or self.settings.ANTHROPIC_API_KEY)):
            key = self.custom_api_key or self.settings.ANTHROPIC_API_KEY
            if key:
                return ("anthropic", key, self.custom_model or self.settings.ANTHROPIC_MODEL)
        return ("none", "", "")

    @property
    def is_llm_configured(self) -> bool:
        prov, key, _ = self.resolve_active()
        return prov != "none" and bool(key)

    async def complete(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.1,
        max_tokens: int = 1200,
    ) -> Optional[str]:
        prov, key, model = self.resolve_active()
        if prov == "none" or not key:
            return None

        try:
            async with httpx.AsyncClient(timeout=35.0) as client:
                if prov == "openai":
                    resp = await client.post(
                        "https://api.openai.com/v1/chat/completions",
                        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                        json={
                            "model": model,
                            "temperature": temperature,
                            "max_tokens": max_tokens,
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": user_prompt},
                            ],
                        },
                    )
                    resp.raise_for_status()
                    return resp.json()["choices"][0]["message"]["content"]

                if prov == "gemini":
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
                    resp = await client.post(
                        url,
                        json={
                            "systemInstruction": {"parts": [{"text": system_prompt}]},
                            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                            "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens},
                        },
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    return data["candidates"][0]["content"]["parts"][0]["text"]

                if prov == "anthropic":
                    resp = await client.post(
                        "https://api.anthropic.com/v1/messages",
                        headers={
                            "x-api-key": key,
                            "anthropic-version": "2023-06-01",
                            "Content-Type": "application/json",
                        },
                        json={
                            "model": model,
                            "max_tokens": max_tokens,
                            "temperature": temperature,
                            "system": system_prompt,
                            "messages": [{"role": "user", "content": user_prompt}],
                        },
                    )
                    resp.raise_for_status()
                    return resp.json()["content"][0]["text"]
        except Exception:
            return None
        return None

    async def embed_texts(self, texts: List[str]) -> Optional[List[List[float]]]:
        prov, key, _ = self.resolve_active()
        if not texts or prov not in ("openai", "gemini") or not key:
            return None
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                if prov == "openai":
                    resp = await client.post(
                        "https://api.openai.com/v1/embeddings",
                        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                        json={"model": self.settings.OPENAI_EMBEDDING_MODEL, "input": texts[:64]},
                    )
                    resp.raise_for_status()
                    return [item["embedding"] for item in resp.json()["data"]]
                if prov == "gemini":
                    vectors: List[List[float]] = []
                    for text in texts[:32]:
                        url = f"https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key={key}"
                        resp = await client.post(url, json={"content": {"parts": [{"text": text[:4000]}]}})
                        resp.raise_for_status()
                        vectors.append(resp.json()["embedding"]["values"])
                    return vectors
        except Exception:
            return None
        return None


def tokenize_technical_text(text: str) -> Dict[str, int]:
    tokens = re.findall(r"[a-zA-Z0-9_.\-+]+", text.lower())
    stop = {"the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "can", "into", "is", "in", "on", "of", "to", "a", "an"}
    filtered = [t for t in tokens if len(t) > 1 and t not in stop]
    return dict(Counter(filtered))


def cosine_sparse(q_tf: Dict[str, int], d_tf: Dict[str, int]) -> float:
    if not q_tf or not d_tf:
        return 0.0
    common = set(q_tf.keys()) & set(d_tf.keys())
    if not common:
        return 0.0
    dot = sum(q_tf[k] * d_tf[k] for k in common)
    norm_q = math.sqrt(sum(v * v for v in q_tf.values()))
    norm_d = math.sqrt(sum(v * v for v in d_tf.values()))
    if norm_q == 0 or norm_d == 0:
        return 0.0
    return dot / (norm_q * norm_d)


def cosine_dense(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na > 0 and nb > 0 else 0.0
