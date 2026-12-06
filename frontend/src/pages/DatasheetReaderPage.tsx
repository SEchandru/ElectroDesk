import React, { useEffect, useState } from "react";
import { FileText, Upload, Send, Trash2, GitCompare, AlertTriangle, CheckCircle2 } from "lucide-react";
import { apiRequest } from "../lib/api";
import {
  findCachedDatasheet,
  getCachedDatasheets,
  removeCachedDatasheet,
  saveCachedDatasheet,
} from "../lib/datasheetCache";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Select,
  useToast,
} from "../components/ui";

const SUGGESTED_QUESTIONS = [
  "What is the maximum operating voltage?",
  "What is the minimum supply voltage?",
  "Which pin is UART TX?",
  "What is the maximum output current?",
  "Can I use this IC with a 3.3V MCU?",
  "What is the recommended PCB footprint?",
  "Explain the absolute maximum ratings.",
  "Can this IC work at 85°C?",
];

export const DatasheetReaderPage: React.FC = () => {
  const { toast } = useToast();
  const [datasheets, setDatasheets] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [projectId, setProjectId] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [dragActive, setDragActive] = useState(false);

  const [question, setQuestion] = useState("");
  const [qaHistory, setQaHistory] = useState<any[]>([]);
  const [asking, setAsking] = useState(false);

  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [compareResult, setCompareResult] = useState<any>(null);

  const loadData = async () => {
    try {
      const [dsList, projList] = await Promise.all([
        apiRequest<any[]>("/api/datasheets"),
        apiRequest<any[]>("/api/projects"),
      ]);
      const cached = getCachedDatasheets();
      const merged = [...dsList];
      for (const c of cached) {
        if (!merged.some((d) => Number(d.id) === Number(c.id) && d.original_filename === c.original_filename)) {
          merged.push(c);
        }
      }
      setDatasheets(merged);
      setProjects(projList);
      if (merged.length > 0 && !selectedId) {
        setSelectedId(merged[0].id);
      }
    } catch (err: any) {
      const cached = getCachedDatasheets();
      if (cached.length > 0) {
        setDatasheets(cached);
        if (!selectedId) setSelectedId(cached[0].id);
      }
      toast(err.message, "error");
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setQaHistory([]);
      return;
    }
    apiRequest<any[]>(`/api/datasheets/${selectedId}/history`)
      .then(setQaHistory)
      .catch(() => setQaHistory([]));
  }, [selectedId]);

  const selected = datasheets.find((d) => d.id === selectedId) || null;

  const uploadWithClientExtraction = async (file: File) => {
    const { extractPdfPagesClient } = await import("../lib/pdfExtract");
    const pages = await extractPdfPagesClient(file);
    return apiRequest<any>("/api/datasheets/upload-extracted", {
      method: "POST",
      body: JSON.stringify({
        original_filename: file.name,
        file_size: file.size,
        project_id: projectId ? Number(projectId) : null,
        pages,
      }),
    });
  };

  const processUploadFile = async (file: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      const msg = "Please select a PDF datasheet (.pdf).";
      setUploadError(msg);
      toast(msg, "error");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      const msg = "File exceeds the 25 MB limit.";
      setUploadError(msg);
      toast(msg, "error");
      return;
    }

    setUploading(true);
    setUploadError("");
    try {
      let uploaded: any;
      if (file.size > 4 * 1024 * 1024) {
        uploaded = await uploadWithClientExtraction(file);
      } else {
        try {
          const fd = new FormData();
          fd.append("file", file);
          if (projectId) fd.append("project_id", projectId);
          uploaded = await apiRequest<any>("/api/datasheets/upload", {
            method: "POST",
            body: fd,
          });
          if (uploaded?.error_message || (uploaded?.page_count === 0 && uploaded?.extraction_method === "scanned_needs_ocr")) {
            try {
              const fallback = await uploadWithClientExtraction(file);
              if (fallback?.page_count > 0 && fallback?.extraction_method !== "scanned_needs_ocr") {
                uploaded = fallback;
              }
            } catch {
              // keep server result if scanned or client extraction also found no text
            }
          }
        } catch (err: any) {
          const msg = String(err?.message || "");
          if (msg.includes("413") || msg.toLowerCase().includes("payload too large") || msg.toLowerCase().includes("server")) {
            uploaded = await uploadWithClientExtraction(file);
          } else {
            throw err;
          }
        }
      }
      saveCachedDatasheet(uploaded);
      toast(`Analyzed ${uploaded.original_filename} (${uploaded.page_count} pages)`, "success");
      setDatasheets((prev) => [uploaded, ...prev.filter((d) => d.id !== uploaded.id)]);
      setSelectedId(uploaded.id);
      setQaHistory([]);
    } catch (err: any) {
      const msg = err?.message || "Failed to upload datasheet PDF.";
      setUploadError(msg);
      toast(msg, "error");
    } finally {
      setUploading(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await processUploadFile(file);
  };

  const askQuestion = async (qText?: string) => {
    const q = (qText ?? question).trim();
    if (!q || !selected || asking) return;
    setQuestion("");
    setAsking(true);
    try {
      let res: any;
      try {
        res = await apiRequest<any>(`/api/datasheets/${selected.id}/ask`, {
          method: "POST",
          body: JSON.stringify({ question: q }),
        });
      } catch (err: any) {
        const cached = findCachedDatasheet(selected.id);
        const chunks = selected.rag_chunks?.length ? selected.rag_chunks : cached?.rag_chunks;
        if (chunks?.length && String(err?.message || "").toLowerCase().includes("not found")) {
          res = await apiRequest<any>("/api/datasheets/ask-stateless", {
            method: "POST",
            body: JSON.stringify({
              original_filename: selected.original_filename,
              question: q,
              chunks,
            }),
          });
        } else {
          throw err;
        }
      }
      setQaHistory((prev) => [...prev, { question: q, ...res }]);
    } catch (err: any) {
      toast(err.message, "error");
    } finally {
      setAsking(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/datasheets/${id}`, { method: "DELETE" }).catch(() => {});
      removeCachedDatasheet(id);
      toast("Datasheet deleted", "info");
      setDatasheets((prev) => prev.filter((d) => d.id !== id));
      if (selectedId === id) setSelectedId(null);
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const runCompare = async () => {
    if (compareIds.length < 2) {
      toast("Select at least 2 datasheets to compare", "warning");
      return;
    }
    try {
      const res = await apiRequest("/api/datasheets/compare", {
        method: "POST",
        body: JSON.stringify({ datasheet_ids: compareIds }),
      });
      setCompareResult(res);
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI Datasheet Reader</h1>
          <p className="text-xs text-muted-foreground">
            Upload PDF or scanned datasheets for automatic spec extraction, page-cited Q&amp;A, and side-by-side comparison.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={compareMode ? "primary" : "outline"}
            size="sm"
            onClick={() => {
              setCompareMode(!compareMode);
              setCompareResult(null);
            }}
          >
            <GitCompare className="h-3.5 w-3.5" />
            {compareMode ? "Exit Compare" : "Compare Datasheets"}
          </Button>
        </div>
      </div>

      {/* Upload bar */}
      <Card
        className={dragActive ? "border-sky-500 bg-sky-500/5 transition-colors" : "transition-colors"}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped && !uploading) {
            void processUploadFile(dropped);
          }
        }}
      >
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-56 text-xs"
            >
              <option value="">Attach to Project (optional)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-medium text-white hover:bg-sky-600 transition-colors">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "Extracting & Indexing PDF..." : "Upload PDF Datasheet"}
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleUpload}
                disabled={uploading}
                className="hidden"
              />
            </label>
            <span className="text-[11px] text-muted-foreground">
              Click or drag &amp; drop a PDF datasheet here (auto-extracts client-side above 4 MB). Max 25 MB.
            </span>
          </div>
          {uploadError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>{uploadError}</div>
            </div>
          )}
        </CardContent>
      </Card>

      {datasheets.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No datasheets uploaded yet"
          description="Upload any component PDF datasheet (MCU, voltage regulator, MOSFET, or sensor) to extract key electrical parameters and ask questions with page citations."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left list */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Uploaded Datasheets ({datasheets.length})
            </div>
            {datasheets.map((d) => (
              <div
                key={d.id}
                onClick={() => {
                  if (compareMode) {
                    setCompareIds((prev) =>
                      prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                    );
                  } else {
                    setSelectedId(d.id);
                    setQaHistory([]);
                  }
                }}
                className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                  (compareMode ? compareIds.includes(d.id) : selectedId === d.id)
                    ? "border-sky-500 bg-sky-500/10"
                    : "border-border bg-card hover:bg-secondary/40"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">
                      {d.part_number || d.original_filename}
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {d.manufacturer} &bull; {d.page_count} pages
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(d.id);
                    }}
                    className="text-muted-foreground hover:text-rose-400 p-1"
                    title="Delete Datasheet"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone="blue">{d.category}</Badge>
                  {d.package && <Badge>{d.package}</Badge>}
                  <Badge tone={d.extraction_method === "scanned_needs_ocr" ? "orange" : "green"}>
                    {d.extraction_method}
                  </Badge>
                </div>
              </div>
            ))}

            {compareMode && (
              <Button className="w-full" onClick={runCompare} disabled={compareIds.length < 2}>
                Compare Selected ({compareIds.length})
              </Button>
            )}
          </div>

          {/* Right Workspace */}
          <div className="lg:col-span-8 space-y-5">
            {compareMode && compareResult ? (
              <Card>
                <CardHeader>
                  <CardTitle>Datasheet Side-by-Side Comparison</CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border text-left text-muted-foreground">
                        <th className="py-2 pr-3">Parameter</th>
                        {compareResult.datasheets.map((d: any) => (
                          <th key={d.id} className="py-2 px-3">
                            {d.part_number || d.original_filename}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {compareResult.comparison_rows.map((row: any) => (
                        <tr
                          key={row.parameter}
                          className={`border-b border-border/60 ${
                            row.differs ? "bg-amber-500/5" : ""
                          }`}
                        >
                          <td className="py-2 pr-3 font-medium">
                            {row.parameter}
                            {row.differs && (
                              <Badge tone="yellow" className="ml-2 text-[10px]">
                                Differs
                              </Badge>
                            )}
                          </td>
                          {row.values.map((v: any, idx: number) => (
                            <td key={idx} className="py-2 px-3 font-mono">
                              {v.value}{" "}
                              {v.page && (
                                <span className="text-[10px] text-sky-400">[p.{v.page}]</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            ) : selected ? (
              <>
                {selected.extraction_method === "scanned_needs_ocr" && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-orange-500/40 bg-orange-500/10 p-3.5 text-xs text-orange-300">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>Scanned PDF Detected:</strong> No selectable text layer was found, and Tesseract OCR is not installed on the server (`ocr_status: {selected.ocr_status}`). Install Tesseract or configure `TESSERACT_CMD` to extract text from scanned datasheets.
                    </div>
                  </div>
                )}

                {/* Extracted Summary */}
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle>{selected.component_name || selected.original_filename}</CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          MPN: <span className="font-mono text-foreground">{selected.part_number}</span> &bull;{" "}
                          Mfg: {selected.manufacturer} &bull; Category: {selected.category}
                        </p>
                      </div>
                      <Badge tone="blue">{selected.category} Template</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {Object.entries(selected.summary?.category_specs || {}).map(([k, v]: [string, any]) => (
                        <div key={k} className="rounded-lg border border-border bg-background/60 p-2.5 text-xs">
                          <div className="text-[11px] text-muted-foreground uppercase">
                            {k.replace(/_/g, " ")}
                          </div>
                          <div className="mt-0.5 font-mono font-medium flex items-center justify-between gap-2">
                            <span className="truncate">{v?.value ?? String(v)}</span>
                            {v?.page && (
                              <Badge tone="blue" className="text-[10px] shrink-0">
                                Page {v.page}
                              </Badge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {selected.summary?.interfaces?.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-muted-foreground mr-1">Interfaces:</span>
                        {selected.summary.interfaces.map((i: string) => (
                          <Badge key={i} tone="green">
                            {i}
                          </Badge>
                        ))}
                      </div>
                    )}

                    {selected.summary?.absolute_max_ratings?.length > 0 && (
                      <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 text-xs">
                        <div className="font-semibold text-rose-400 mb-1">
                          Absolute Maximum Ratings (Extracted)
                        </div>
                        <ul className="space-y-0.5 text-muted-foreground font-mono text-[11px]">
                          {selected.summary.absolute_max_ratings.map((r: any, idx: number) => (
                            <li key={idx}>
                              [p.{r.page}] {r.line}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {selected.summary?.recommended_operating_conditions?.length > 0 && (
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                        <div className="font-semibold text-emerald-400 mb-1">
                          Recommended Operating Conditions (Extracted)
                        </div>
                        <ul className="space-y-0.5 text-muted-foreground font-mono text-[11px]">
                          {selected.summary.recommended_operating_conditions.map((r: any, idx: number) => (
                            <li key={idx}>
                              [p.{r.page}] {r.line}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* RAG Q&A */}
                <Card>
                  <CardHeader>
                    <CardTitle>Ask Datasheet AI (Page-Cited RAG)</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTED_QUESTIONS.map((sq) => (
                        <button
                          key={sq}
                          onClick={() => askQuestion(sq)}
                          className="rounded-md border border-border bg-background px-2.5 py-1 text-[11px] hover:border-sky-500/50 hover:bg-secondary/60"
                        >
                          {sq}
                        </button>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        askQuestion();
                      }}
                      className="flex gap-2"
                    >
                      <Input
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        placeholder="Ask any technical question about this uploaded datasheet..."
                      />
                      <Button type="submit" disabled={asking || !question.trim()}>
                        <Send className="h-4 w-4" />
                        Ask
                      </Button>
                    </form>

                    <div className="space-y-3">
                      {qaHistory.map((item, idx) => (
                        <div key={idx} className="rounded-xl border border-border bg-background/60 p-3.5 space-y-2">
                          <div className="text-xs font-semibold text-sky-400">Q: {item.question}</div>
                          <div className="flex items-start gap-2 text-xs leading-relaxed whitespace-pre-wrap">
                            {item.found ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                            )}
                            <div>{item.answer}</div>
                          </div>
                          {item.citations?.length > 0 && (
                            <div className="border-t border-border/60 pt-2 space-y-1.5">
                              <div className="text-[11px] font-medium text-muted-foreground">
                                Source Page References:
                              </div>
                              {item.citations.map((c: any, ci: number) => (
                                <div key={ci} className="rounded bg-muted/50 p-2 text-[11px] font-mono">
                                  <span className="text-sky-400 font-semibold">[Page {c.page_number}]</span>{" "}
                                  {c.excerpt}...
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
