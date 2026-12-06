import { getConfig } from "../config.js";

export class LLMProvider {
  private provider: string;
  private customApiKey: string;
  private customModel: string;

  constructor(provider = "auto", apiKey = "", model = "") {
    const cfg = getConfig();
    this.provider = provider || cfg.llmProvider;
    this.customApiKey = apiKey.trim();
    this.customModel = model.trim();
  }

  resolveActive(): { provider: string; apiKey: string; model: string } {
    const cfg = getConfig();
    if (this.provider === "none") {
      return { provider: "none", apiKey: "", model: "" };
    }
    if (
      this.provider === "anthropic" ||
      (this.provider === "auto" &&
        (this.customApiKey.startsWith("sk-ant-") || Boolean(cfg.anthropicApiKey)))
    ) {
      const key = this.customApiKey || cfg.anthropicApiKey;
      if (key) {
        return {
          provider: "anthropic",
          apiKey: key,
          model: this.customModel || cfg.anthropicModel,
        };
      }
    }
    if (
      this.provider === "openai" ||
      (this.provider === "auto" &&
        ((this.customApiKey.startsWith("sk-") && !this.customApiKey.startsWith("sk-ant-")) ||
          Boolean(cfg.openaiApiKey)))
    ) {
      const key = this.customApiKey || cfg.openaiApiKey;
      if (key) {
        return {
          provider: "openai",
          apiKey: key,
          model: this.customModel || cfg.openaiModel,
        };
      }
    }
    if (
      this.provider === "gemini" ||
      (this.provider === "auto" &&
        (this.customApiKey.startsWith("AIza") || Boolean(cfg.geminiApiKey)))
    ) {
      const key = this.customApiKey || cfg.geminiApiKey;
      if (key) {
        return {
          provider: "gemini",
          apiKey: key,
          model: this.customModel || cfg.geminiModel,
        };
      }
    }
    return { provider: "none", apiKey: "", model: "" };
  }

  get isLlmConfigured(): boolean {
    const { provider, apiKey } = this.resolveActive();
    return provider !== "none" && Boolean(apiKey);
  }

  async complete(
    systemPrompt: string,
    userPrompt: string,
    temperature = 0.1,
    maxTokens = 1200
  ): Promise<string | null> {
    const { provider, apiKey, model } = this.resolveActive();
    if (provider === "none" || !apiKey) return null;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);
    try {
      if (provider === "openai") {
        const resp = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            temperature,
            max_tokens: maxTokens,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
          }),
        });
        if (!resp.ok) return null;
        const data = (await resp.json()) as any;
        return data?.choices?.[0]?.message?.content ?? null;
      }

      if (provider === "gemini") {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`;
        const resp = await fetch(url, {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: { temperature, maxOutputTokens: maxTokens },
          }),
        });
        if (!resp.ok) return null;
        const data = (await resp.json()) as any;
        return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
      }

      if (provider === "anthropic") {
        const resp = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          signal: controller.signal,
          headers: {
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            max_tokens: maxTokens,
            temperature,
            system: systemPrompt,
            messages: [{ role: "user", content: userPrompt }],
          }),
        });
        if (!resp.ok) return null;
        const data = (await resp.json()) as any;
        return data?.content?.[0]?.text ?? null;
      }
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  async embedTexts(texts: string[]): Promise<number[][] | null> {
    const { provider, apiKey } = this.resolveActive();
    const cfg = getConfig();
    if (!texts.length || (provider !== "openai" && provider !== "gemini") || !apiKey) {
      return null;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      if (provider === "openai") {
        const resp = await fetch("https://api.openai.com/v1/embeddings", {
          method: "POST",
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: cfg.openaiEmbeddingModel,
            input: texts.slice(0, 64),
          }),
        });
        if (!resp.ok) return null;
        const data = (await resp.json()) as any;
        return (data?.data || []).map((item: any) => item.embedding);
      }
      if (provider === "gemini") {
        const vectors: number[][] = [];
        for (const text of texts.slice(0, 32)) {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${encodeURIComponent(
            apiKey
          )}`;
          const resp = await fetch(url, {
            method: "POST",
            signal: controller.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content: { parts: [{ text: text.slice(0, 4000) }] },
            }),
          });
          if (!resp.ok) return null;
          const data = (await resp.json()) as any;
          vectors.push(data?.embedding?.values || []);
        }
        return vectors;
      }
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was",
  "were", "can", "into", "is", "in", "on", "of", "to", "a", "an",
]);

export function tokenizeTechnicalText(text: string): Record<string, number> {
  const tokens = text.toLowerCase().match(/[a-zA-Z0-9_.\-+]+/g) || [];
  const counts: Record<string, number> = {};
  for (const t of tokens) {
    if (t.length > 1 && !STOP_WORDS.has(t)) {
      counts[t] = (counts[t] || 0) + 1;
    }
  }
  return counts;
}

export function cosineSparse(
  qTf: Record<string, number>,
  dTf: Record<string, number>
): number {
  const qKeys = Object.keys(qTf);
  const dKeys = Object.keys(dTf);
  if (!qKeys.length || !dKeys.length) return 0;
  let dot = 0;
  for (const k of qKeys) {
    if (dTf[k]) dot += qTf[k] * dTf[k];
  }
  if (dot === 0) return 0;
  const normQ = Math.sqrt(qKeys.reduce((acc, k) => acc + qTf[k] * qTf[k], 0));
  const normD = Math.sqrt(dKeys.reduce((acc, k) => acc + dTf[k] * dTf[k], 0));
  return normQ > 0 && normD > 0 ? dot / (normQ * normD) : 0;
}

export function cosineDense(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}
