import React, { useEffect, useState } from "react";
import { Bot, Send, X, AlertTriangle, Calculator, FileText, Sparkles, History, PlusCircle } from "lucide-react";
import { apiRequest } from "../lib/api";
import { findCachedDatasheet, getCachedDatasheets } from "../lib/datasheetCache";
import { Badge, Button, Input, Select } from "./ui";

interface AssistantMessage {
  role: "user" | "assistant";
  content: string;
  citations?: any[];
  calculations?: any[];
  warnings?: string[];
  mode?: string;
}

const EXAMPLE_PROMPTS = [
  "Which resistor should I use for an LED on 5V at 20mA?",
  "Can I connect a 5V sensor directly to an ESP32 GPIO?",
  "Calculate battery backup time for 12V 7Ah Lead-acid at 15W load",
  "What is the PCB trace width for 3A 1oz external layer?",
];

export const GlobalAssistantDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  contextModule: string;
}> = ({ open, onClose, contextModule }) => {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [datasheets, setDatasheets] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedDatasheetId, setSelectedDatasheetId] = useState<string>("");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");

  const loadMeta = () => {
    apiRequest<any[]>("/api/datasheets")
      .then((list) => {
        const cached = getCachedDatasheets();
        const merged = [...list];
        for (const c of cached) {
          if (!merged.some((d) => Number(d.id) === Number(c.id) && d.original_filename === c.original_filename)) {
            merged.push(c);
          }
        }
        setDatasheets(merged);
      })
      .catch(() => {
        const cached = getCachedDatasheets();
        if (cached.length) setDatasheets(cached);
      });
    apiRequest<any[]>("/api/projects").then(setProjects).catch(() => {});
    apiRequest<any[]>("/api/assistant/conversations").then(setConversations).catch(() => {});
  };

  useEffect(() => {
    if (open) {
      loadMeta();
    }
  }, [open]);

  if (!open) return null;

  const loadConversation = async (convId: number) => {
    try {
      const res = await apiRequest<any>(`/api/assistant/conversations/${convId}`);
      setConversationId(res.id);
      setMessages(res.messages || []);
      setShowHistory(false);
    } catch {
      // ignore
    }
  };

  const startNewChat = () => {
    setConversationId(null);
    setMessages([]);
    setShowHistory(false);
  };

  const sendMessage = async (text?: string) => {
    const q = (text ?? input).trim();
    if (!q || loading) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setLoading(true);
    try {
      const dsIdNum = selectedDatasheetId ? Number(selectedDatasheetId) : null;
      const cachedSheet = dsIdNum ? findCachedDatasheet(dsIdNum) : getCachedDatasheets()[0] || null;
      const fallbackDatasheet =
        cachedSheet?.rag_chunks?.length
          ? {
              original_filename: cachedSheet.original_filename,
              chunks: cachedSheet.rag_chunks,
            }
          : null;
      const res = await apiRequest<any>("/api/assistant/ask", {
        method: "POST",
        body: JSON.stringify({
          message: q,
          conversation_id: conversationId,
          project_id: selectedProjectId ? Number(selectedProjectId) : null,
          datasheet_id: dsIdNum,
          context_module: contextModule,
          fallback_datasheet: fallbackDatasheet,
        }),
      });
      setConversationId(res.conversation_id);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.answer,
          citations: res.citations,
          calculations: res.calculations,
          warnings: res.warnings,
          mode: res.mode,
        },
      ]);
      apiRequest<any[]>("/api/assistant/conversations").then(setConversations).catch(() => {});
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Error: ${err.message}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">ElectroDesk AI Assistant</h3>
              <p className="text-[11px] text-muted-foreground">
                Formula-backed &bull; Datasheet RAG &bull; Context: {contextModule}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={startNewChat}
              title="New Consultation"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary"
            >
              <PlusCircle className="h-4 w-4" />
            </button>
            <button
              onClick={() => setShowHistory(!showHistory)}
              title="Conversation History"
              className={`rounded-lg p-1.5 hover:bg-secondary ${showHistory ? "text-sky-400" : "text-muted-foreground"}`}
            >
              <History className="h-4 w-4" />
            </button>
            <button onClick={onClose} className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {(datasheets.length > 0 || projects.length > 0) && (
          <div className="border-b border-border bg-muted/30 px-4 py-2 grid grid-cols-2 gap-2">
            <div className="flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <Select
                value={selectedDatasheetId}
                onChange={(e) => setSelectedDatasheetId(e.target.value)}
                className="h-7 text-xs"
              >
                <option value="">No datasheet</option>
                {datasheets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.part_number || d.original_filename}
                  </option>
                ))}
              </Select>
            </div>
            <Select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="h-7 text-xs"
            >
              <option value="">No project linked</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  Project: {p.name}
                </option>
              ))}
            </Select>
          </div>
        )}

        {showHistory && (
          <div className="border-b border-border bg-muted/20 p-3 max-h-52 overflow-y-auto space-y-1.5">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase">Recent Consultations</div>
            {conversations.length === 0 ? (
              <div className="text-xs text-muted-foreground">No saved conversations yet.</div>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={() => loadConversation(c.id)}
                  className="w-full text-left rounded-lg border border-border bg-background/60 px-2.5 py-1.5 text-xs hover:border-sky-500/50"
                >
                  <div className="truncate font-medium">{c.title}</div>
                  <div className="text-[10px] text-muted-foreground">{c.context_module}</div>
                </button>
              ))
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <div className="space-y-3">
              <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5 font-medium text-foreground mb-1">
                  <Sparkles className="h-3.5 w-3.5 text-sky-400" /> Engineering Grounding Active
                </div>
                Calculations run deterministically through our verified formula engine. Component answers cite uploaded datasheets and verified catalog records without inventing ratings.
              </div>
              <p className="text-xs font-medium text-muted-foreground">Try asking:</p>
              <div className="grid gap-2">
                {EXAMPLE_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => sendMessage(p)}
                    className="rounded-lg border border-border bg-background/60 px-3 py-2 text-left text-xs hover:border-sky-500/50 hover:bg-secondary/50 transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col gap-2 ${m.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-sky-500 text-white"
                    : "border border-border bg-background text-foreground"
                }`}
              >
                {m.content}
              </div>

              {m.warnings && m.warnings.length > 0 && (
                <div className="w-full rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-300 space-y-1">
                  {m.warnings.map((w, wi) => (
                    <div key={wi} className="flex items-start gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {m.calculations && m.calculations.length > 0 && (
                <div className="w-full rounded-lg border border-sky-500/30 bg-sky-500/5 p-2.5 text-[11px] space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-sky-400">
                    <Calculator className="h-3.5 w-3.5" /> Deterministic Formula Output
                  </div>
                  {m.calculations.map((c, ci) => (
                    <div key={ci} className="font-mono text-[11px] text-muted-foreground">
                      {c.title}: {JSON.stringify(c.outputs)}
                    </div>
                  ))}
                </div>
              )}

              {m.citations && m.citations.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {m.citations.map((c, ci) => (
                    <Badge key={ci} tone="blue" className="text-[10px]">
                      {c.source}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="text-xs text-muted-foreground animate-pulse">
              Checking datasheet excerpts, catalog specs, and calculation engine...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="border-t border-border p-3 flex items-center gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about circuits, datasheets, replacements..."
          />
          <Button type="submit" disabled={loading || !input.trim()} size="md">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
};
