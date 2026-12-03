import React, { useEffect, useState } from "react";
import { GitCompare, AlertTriangle, CheckCircle2, XCircle, ExternalLink, BookmarkPlus } from "lucide-react";
import { apiRequest } from "../lib/api";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select, useToast } from "../components/ui";

export const ReplacementFinderPage: React.FC = () => {
  const { toast } = useToast();
  const [partNumber, setPartNumber] = useState("AMS1117-3.3");
  const [manufacturer, setManufacturer] = useState("");
  const [application, setApplication] = useState("3.3V IoT rail");
  const [datasheetId, setDatasheetId] = useState("");
  const [minVoltageV, setMinVoltageV] = useState("");
  const [minCurrentMa, setMinCurrentMa] = useState("");
  const [preferredPkg, setPreferredPkg] = useState("");
  const [minTempC, setMinTempC] = useState("");
  const [datasheets, setDatasheets] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [saveProjectId, setSaveProjectId] = useState("");
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiRequest<any[]>("/api/datasheets").then(setDatasheets).catch(() => {});
    apiRequest<any[]>("/api/projects").then(setProjects).catch(() => {});
  }, []);

  const runAnalysis = async (e?: React.FormEvent, customPn?: string) => {
    if (e) e.preventDefault();
    const pn = (customPn ?? partNumber).trim();
    if (!pn) return;
    setLoading(true);
    try {
      const reqSpecs: Record<string, any> = {};
      if (minVoltageV) reqSpecs.min_voltage_v = Number(minVoltageV);
      if (minCurrentMa) reqSpecs.min_current_ma = Number(minCurrentMa);
      if (preferredPkg.trim()) reqSpecs.preferred_package = preferredPkg.trim();
      if (minTempC) reqSpecs.min_temp_max_c = Number(minTempC);

      const res = await apiRequest("/api/components/replace", {
        method: "POST",
        body: JSON.stringify({
          part_number: pn,
          manufacturer,
          application,
          datasheet_id: datasheetId ? Number(datasheetId) : null,
          required_specs: reqSpecs,
        }),
      });
      setResult(res);
    } catch (err: any) {
      toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const saveAltToProject = async (rec: any) => {
    if (!saveProjectId) {
      toast("Select a project to save this replacement candidate", "warning");
      return;
    }
    try {
      await apiRequest(`/api/projects/${saveProjectId}/components`, {
        method: "POST",
        body: JSON.stringify({
          part_number: rec.suggested_replacement,
          manufacturer: rec.manufacturer || "",
          package: rec.package || "",
          notes: `Replacement for ${rec.original_part}: ${rec.classification} (${rec.confidence_level} confidence)`,
        }),
      });
      toast(`Saved ${rec.suggested_replacement} to project`, "success");
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  useEffect(() => {
    runAnalysis();
  }, []);

  const classTone = (cls: string) => {
    if (cls.includes("Exact pin-to-pin")) return "green";
    if (cls.includes("Pin-compatible")) return "blue";
    if (cls.includes("Functionally")) return "yellow";
    if (cls.includes("PCB")) return "orange";
    return "red";
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI IC Replacement Finder</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Compares actual pin functions, electrical limits, thermal ratings, and lifecycle status — never classifies pin-compatibility from package size alone.
        </p>
      </div>

      <Card>
        <CardContent className="p-4">
          <form onSubmit={(e) => runAnalysis(e)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
            <div>
              <label className="text-xs text-muted-foreground">Original IC Part Number</label>
              <Input
                value={partNumber}
                onChange={(e) => setPartNumber(e.target.value)}
                placeholder="e.g. AMS1117-3.3, IRLZ44N, MCP2551"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Manufacturer (Optional)</label>
              <Input
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                placeholder="e.g. TI, ST, Microchip"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Target Application</label>
              <Input
                value={application}
                onChange={(e) => setApplication(e.target.value)}
                placeholder="e.g. 5V->3.3V MCU rail"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Uploaded Datasheet (Optional)</label>
              <Select value={datasheetId} onChange={(e) => setDatasheetId(e.target.value)} className="mt-1">
                <option value="">Use Verified Catalog</option>
                {datasheets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.part_number || d.original_filename}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" disabled={loading}>
              <GitCompare className="h-4 w-4" /> {loading ? "Analyzing..." : "Find Replacements"}
            </Button>
          </form>

          <div className="mt-3 grid gap-2 sm:grid-cols-4">
            <Input
              type="number"
              step="any"
              value={minVoltageV}
              onChange={(e) => setMinVoltageV(e.target.value)}
              placeholder="Req. Min Voltage Rating (V)"
              className="text-xs"
            />
            <Input
              type="number"
              step="any"
              value={minCurrentMa}
              onChange={(e) => setMinCurrentMa(e.target.value)}
              placeholder="Req. Min Current (mA)"
              className="text-xs"
            />
            <Input
              value={preferredPkg}
              onChange={(e) => setPreferredPkg(e.target.value)}
              placeholder="Preferred Package (e.g. SOT-223)"
              className="text-xs"
            />
            <Input
              type="number"
              step="any"
              value={minTempC}
              onChange={(e) => setMinTempC(e.target.value)}
              placeholder="Req. Max Temp >= (°C)"
              className="text-xs"
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
            <span className="text-muted-foreground">Try:</span>
            {["AMS1117-3.3", "IRLZ44N", "MCP2551-I/SN", "SPX1117M3-L-3-3", "STM32F103C8T6", "DS1307ZN+"].map((p) => (
              <button
                key={p}
                onClick={() => {
                  setPartNumber(p);
                  runAnalysis(undefined, p);
                }}
                className="rounded-md border border-border px-2.5 py-0.5 font-mono text-[11px] hover:border-sky-500/50"
              >
                {p}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {result && (
        <div className="space-y-4">
          {!result.verified ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>{result.message}</div>
            </div>
          ) : (
            <>
              {result.ai_engineering_notes && (
                <Card className="border-sky-500/40">
                  <CardHeader>
                    <CardTitle className="text-sm text-sky-400">AI Engineering Assessment</CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs whitespace-pre-wrap leading-relaxed">
                    {result.ai_engineering_notes}
                  </CardContent>
                </Card>
              )}

              {result.recommendations.length === 0 ? (
                <Card>
                  <CardContent className="p-6 text-center text-xs text-muted-foreground">
                    No same-category replacement candidates found in verified catalog for {result.original_part}.
                  </CardContent>
                </Card>
              ) : (
                result.recommendations.map((rec: any, idx: number) => (
                  <Card key={idx}>
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <CardTitle className="font-mono text-base">
                              {rec.original_part} &rarr; {rec.suggested_replacement}
                            </CardTitle>
                            <Badge tone={classTone(rec.classification)}>{rec.classification}</Badge>
                            <Badge>{rec.confidence_level} Confidence</Badge>
                            <Badge tone={rec.lifecycle_status === "Active" ? "green" : "orange"}>
                              {rec.lifecycle_status}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">
                            {rec.manufacturer} &bull; Package: {rec.package}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {rec.datasheet_url && (
                            <a
                              href={rec.datasheet_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-sky-400 hover:underline"
                            >
                              Datasheet <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {projects.length > 0 && (
                            <div className="flex items-center gap-1.5">
                              <Select
                                value={saveProjectId}
                                onChange={(e) => setSaveProjectId(e.target.value)}
                                className="h-7 w-36 text-[11px]"
                              >
                                <option value="">Select Project...</option>
                                {projects.map((p) => (
                                  <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                              </Select>
                              <Button size="sm" variant="outline" onClick={() => saveAltToProject(rec)}>
                                <BookmarkPlus className="h-3.5 w-3.5" /> Save
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4 text-xs">
                      <div className="rounded-lg bg-muted/40 p-2.5 text-muted-foreground">
                        <strong>Design Considerations:</strong> {rec.design_considerations}
                      </div>

                      {rec.differences?.length > 0 && (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 space-y-1">
                          <div className="font-semibold text-amber-400">Key Differences &amp; Risks</div>
                          {rec.differences.map((d: string, di: number) => (
                            <div key={di}>&bull; {d}</div>
                          ))}
                        </div>
                      )}

                      <div className="grid gap-4 lg:grid-cols-2">
                        {rec.comparison_table?.length > 0 && (
                          <div>
                            <div className="font-semibold mb-1.5">Electrical Parameter Comparison</div>
                            <table className="w-full text-[11px] border border-border rounded-lg overflow-hidden">
                              <thead>
                                <tr className="bg-muted/60 text-left">
                                  <th className="p-2">Parameter</th>
                                  <th className="p-2">Original</th>
                                  <th className="p-2">Candidate</th>
                                </tr>
                              </thead>
                              <tbody>
                                {rec.comparison_table.map((row: any) => (
                                  <tr key={row.parameter} className="border-t border-border/60">
                                    <td className="p-2 font-medium">{row.parameter}</td>
                                    <td className="p-2 font-mono">{row.original ?? "—"}</td>
                                    <td className={`p-2 font-mono ${row.status === "different" ? "text-amber-400" : "text-emerald-400"}`}>
                                      {row.candidate ?? "—"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {rec.pin_mapping?.length > 0 && (
                          <div>
                            <div className="font-semibold mb-1.5">Pin-by-Pin Function Verification</div>
                            <table className="w-full text-[11px] border border-border rounded-lg overflow-hidden">
                              <thead>
                                <tr className="bg-muted/60 text-left">
                                  <th className="p-2">Pin</th>
                                  <th className="p-2">Original</th>
                                  <th className="p-2">Candidate</th>
                                  <th className="p-2">Match</th>
                                </tr>
                              </thead>
                              <tbody>
                                {rec.pin_mapping.map((pm: any) => (
                                  <tr key={pm.pin} className="border-t border-border/60">
                                    <td className="p-2 font-mono">#{pm.pin}</td>
                                    <td className="p-2 font-mono">{pm.original_name} ({pm.original_func})</td>
                                    <td className="p-2 font-mono">{pm.candidate_name} ({pm.candidate_func})</td>
                                    <td className="p-2">
                                      {pm.match ? (
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                      ) : (
                                        <XCircle className="h-3.5 w-3.5 text-rose-400" />
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
