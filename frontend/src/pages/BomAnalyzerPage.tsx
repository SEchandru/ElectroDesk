import React, { useEffect, useState } from "react";
import { Activity, Download, ExternalLink, Trash2, Upload } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { apiRequest, downloadBlob } from "../lib/api";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Select,
  useToast,
} from "../components/ui";

const CANONICAL_FIELDS = [
  { key: "reference_designator", label: "Reference Designator" },
  { key: "part_number", label: "Part Number (MPN)" },
  { key: "manufacturer", label: "Manufacturer" },
  { key: "description", label: "Description" },
  { key: "quantity", label: "Quantity" },
  { key: "package", label: "Package" },
  { key: "supplier", label: "Supplier" },
];

export const BomAnalyzerPage: React.FC = () => {
  const { toast } = useToast();
  const [boms, setBoms] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedBom, setSelectedBom] = useState<any>(null);
  const [riskFilter, setRiskFilter] = useState("ALL");

  // Upload & Mapping state
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [projectId, setProjectId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadList = async () => {
    try {
      const [list, projs] = await Promise.all([
        apiRequest<any[]>("/api/bom"),
        apiRequest<any[]>("/api/projects"),
      ]);
      setBoms(list);
      setProjects(projs);
      if (list.length > 0 && !selectedBom) {
        loadDetail(list[0].id);
      }
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const loadDetail = async (id: number) => {
    try {
      const det = await apiRequest<any>(`/api/bom/${id}`);
      setSelectedBom(det);
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  // Poll background job progress while queued or processing
  useEffect(() => {
    if (!selectedBom || !["queued", "processing"].includes(selectedBom.status)) return;
    const timer = setInterval(() => {
      loadDetail(selectedBom.id);
    }, 1000);
    return () => clearInterval(timer);
  }, [selectedBom?.id, selectedBom?.status]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingFile(file);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiRequest<any>("/api/bom/preview", { method: "POST", body: fd });
      setPreview(res);
      setMapping(res.auto_mapping || {});
    } catch (err: any) {
      toast(err.message, "error");
      setPendingFile(null);
    }
    e.target.value = "";
  };

  const handleStartAnalysis = async () => {
    if (!pendingFile) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("file", pendingFile);
      if (projectId) fd.append("project_id", projectId);
      fd.append("column_mapping_json", JSON.stringify(mapping));
      const job = await apiRequest<any>("/api/bom/upload", { method: "POST", body: fd });
      toast("BOM analysis started in background", "success");
      setPendingFile(null);
      setPreview(null);
      setBoms((prev) => [job, ...prev]);
      loadDetail(job.id);
    } catch (err: any) {
      toast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = async (fmt: "csv" | "xlsx" | "pdf") => {
    if (!selectedBom) return;
    try {
      await downloadBlob(`/api/bom/${selectedBom.id}/export/${fmt}`, `bom_health_${selectedBom.id}.${fmt}`);
      toast(`Downloaded ${fmt.toUpperCase()} risk report`, "success");
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const handleDeleteBom = async (id: number) => {
    try {
      await apiRequest(`/api/bom/${id}`, { method: "DELETE" });
      toast("BOM analysis deleted", "info");
      setBoms((prev) => prev.filter((b) => b.id !== id));
      if (selectedBom?.id === id) setSelectedBom(null);
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const riskTone = (r: string) => {
    if (r === "GREEN") return "green";
    if (r === "YELLOW") return "yellow";
    if (r === "ORANGE") return "orange";
    if (r === "RED") return "red";
    return "gray";
  };

  const chartData = selectedBom
    ? [
        { name: "GREEN (Active Multi-Source)", value: selectedBom.green_count, color: "#10b981" },
        { name: "YELLOW (Limited/Unverified)", value: selectedBom.yellow_count, color: "#f59e0b" },
        { name: "ORANGE (NRND)", value: selectedBom.orange_count, color: "#f97316" },
        { name: "RED (Obsolete/EOL)", value: selectedBom.red_count, color: "#f43f5e" },
        { name: "GRAY (Insufficient Data)", value: selectedBom.gray_count, color: "#64748b" },
      ].filter((d) => d.value > 0)
    : [];

  const filteredItems = (selectedBom?.items || []).filter(
    (it: any) => riskFilter === "ALL" || it.risk_level === riskFilter
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">BOM Health Analyzer</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Detect NRND, Obsolete, EOL, single-source risk &amp; unverified lead times with transparent source citations.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-medium text-white hover:bg-sky-600">
          <Upload className="h-3.5 w-3.5" />
          Upload BOM (.CSV / .XLSX)
          <input type="file" accept=".csv,.xlsx,.xlsm" onChange={handleFileSelect} className="hidden" />
        </label>
      </div>

      {/* Interactive Column Mapping Modal/Card */}
      {preview && (
        <Card className="border-sky-500/50">
          <CardHeader>
            <CardTitle className="text-sm">
              Map BOM Columns — {preview.filename} ({preview.total_rows} rows)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {CANONICAL_FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="text-[11px] text-muted-foreground">{f.label}</label>
                  <Select
                    value={mapping[f.key] || ""}
                    onChange={(e) => setMapping((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    className="mt-1 text-xs"
                  >
                    <option value="">-- Not Mapped --</option>
                    {preview.headers.map((h: string) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </Select>
                </div>
              ))}
              <div>
                <label className="text-[11px] text-muted-foreground">Attach to Project</label>
                <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="mt-1 text-xs">
                  <option value="">None</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleStartAnalysis} disabled={submitting}>
                {submitting ? "Starting..." : "Run Lifecycle & Supply-Chain Analysis"}
              </Button>
              <Button variant="outline" onClick={() => { setPreview(null); setPendingFile(null); }}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {boms.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-6 w-6" />}
          title="No BOMs analyzed yet"
          description="Upload a CSV or Excel (.xlsx) Bill of Materials to screen components for Obsolete, NRND, single-source risk, and replacement candidates."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* History List */}
          <div className="lg:col-span-3 space-y-2">
            <div className="text-xs font-semibold text-muted-foreground uppercase">BOM Runs ({boms.length})</div>
            {boms.map((b) => (
              <div
                key={b.id}
                onClick={() => loadDetail(b.id)}
                className={`cursor-pointer w-full rounded-xl border p-3 text-left text-xs transition-colors ${
                  selectedBom?.id === b.id ? "border-sky-500 bg-sky-500/10" : "border-border bg-card hover:bg-secondary/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold truncate">{b.filename}</div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteBom(b.id);
                    }}
                    title="Delete BOM run"
                    className="text-muted-foreground hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{b.total_items} parts</span>
                  <Badge tone={b.status === "completed" ? "green" : b.status === "failed" ? "red" : "blue"}>
                    {b.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>

          {/* Dashboard + Report */}
          <div className="lg:col-span-9 space-y-4">
            {selectedBom && (
              <>
                {["queued", "processing"].includes(selectedBom.status) && (
                  <Card>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex justify-between text-xs font-medium">
                        <span>Analyzing BOM components...</span>
                        <span>{selectedBom.progress_pct}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-sky-500 transition-all"
                          style={{ width: `${selectedBom.progress_pct}%` }}
                        />
                      </div>
                    </CardContent>
                  </Card>
                )}

                <div className="grid gap-3 sm:grid-cols-6">
                  {[
                    { label: "Total", val: selectedBom.total_items, cls: "" },
                    { label: "GREEN", val: selectedBom.green_count, cls: "text-emerald-400" },
                    { label: "YELLOW", val: selectedBom.yellow_count, cls: "text-amber-400" },
                    { label: "ORANGE (NRND)", val: selectedBom.orange_count, cls: "text-orange-400" },
                    { label: "RED (Obsolete)", val: selectedBom.red_count, cls: "text-rose-400" },
                    { label: "GRAY (Unknown)", val: selectedBom.gray_count, cls: "text-slate-400" },
                  ].map((k) => (
                    <Card key={k.label}>
                      <CardContent className="p-3">
                        <div className="text-[10px] text-muted-foreground">{k.label}</div>
                        <div className={`text-xl font-bold mt-0.5 ${k.cls}`}>{k.val}</div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Risk Distribution</CardTitle>
                    </CardHeader>
                    <CardContent className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72}>
                            {chartData.map((entry, idx) => (
                              <Cell key={idx} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Export Engineering Reports</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs text-muted-foreground">
                      <p>
                        Download detailed lifecycle &amp; supply-chain risk reports including high-risk action items, verified data sources, and timestamps.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => handleExport("xlsx")}>
                          <Download className="h-3.5 w-3.5" /> Excel (.xlsx)
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleExport("csv")}>
                          <Download className="h-3.5 w-3.5" /> CSV
                        </Button>
                        <Button size="sm" onClick={() => handleExport("pdf")}>
                          <Download className="h-3.5 w-3.5" /> PDF Risk Report
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-sm">Detailed BOM Component Risk Report</CardTitle>
                      <div className="flex flex-wrap gap-1">
                        {["ALL", "RED", "ORANGE", "YELLOW", "GREEN", "GRAY"].map((rf) => (
                          <Button
                            key={rf}
                            size="sm"
                            variant={riskFilter === rf ? "primary" : "outline"}
                            onClick={() => setRiskFilter(rf)}
                          >
                            {rf}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border text-left text-muted-foreground">
                          <th className="py-2 pr-2">RefDes</th>
                          <th className="py-2 px-2">Part Number</th>
                          <th className="py-2 px-2">Mfg</th>
                          <th className="py-2 px-2">Qty</th>
                          <th className="py-2 px-2">Lifecycle</th>
                          <th className="py-2 px-2">Risk</th>
                          <th className="py-2 px-2">Lead Time</th>
                          <th className="py-2 px-2">Alternatives / Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredItems.map((it: any) => (
                          <tr key={it.id} className="border-b border-border/60 align-top">
                            <td className="py-2.5 pr-2 font-mono">{it.reference_designator || "—"}</td>
                            <td className="py-2.5 px-2 font-mono font-semibold">
                              {it.part_number}
                              {it.datasheet_url && (
                                <a href={it.datasheet_url} target="_blank" rel="noreferrer" className="ml-1 inline-block text-sky-400">
                                  <ExternalLink className="h-3 w-3 inline" />
                                </a>
                              )}
                            </td>
                            <td className="py-2.5 px-2">{it.manufacturer || "—"}</td>
                            <td className="py-2.5 px-2 font-mono">{it.quantity}</td>
                            <td className="py-2.5 px-2">{it.lifecycle_status}</td>
                            <td className="py-2.5 px-2">
                              <Badge tone={riskTone(it.risk_level)}>{it.risk_level}</Badge>
                            </td>
                            <td className="py-2.5 px-2 font-mono">{it.estimated_lead_time}</td>
                            <td className="py-2.5 px-2 max-w-md space-y-1">
                              <div className="text-[11px] text-muted-foreground">{it.analysis_explanation}</div>
                              <div className="text-[10px] text-muted-foreground">
                                Source: {it.data_source}
                              </div>
                              {it.alternatives?.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {it.alternatives.map((a: any, ai: number) => (
                                    <Badge key={ai} tone="blue" className="text-[10px]">
                                      Alt: {a.part_number} ({a.classification})
                                    </Badge>
                                  ))}
                                </div>
                              )}
                              {it.source_links?.length > 0 && (
                                <div className="flex flex-wrap gap-2 pt-0.5 text-[10px]">
                                  {it.source_links.slice(0, 4).map((sl: any, si: number) => (
                                    <a
                                      key={si}
                                      href={sl.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-sky-400 hover:underline inline-flex items-center gap-0.5"
                                    >
                                      {sl.supplier} <ExternalLink className="h-2.5 w-2.5" />
                                    </a>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
