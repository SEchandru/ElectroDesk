import React, { useEffect, useState } from "react";
import { Calculator, Copy, BookmarkPlus, History, RefreshCw } from "lucide-react";
import { apiRequest } from "../lib/api";
import {
  ELECTRONICS_CALCULATORS,
  UNIT_CONVERTER_OPTIONS,
  getCalculatorGuidance,
  type CalcDefinition,
} from "../data/calculatorSchemas";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select, useToast } from "../components/ui";

const BAND_COLORS = [
  { name: "black", hex: "#111827" },
  { name: "brown", hex: "#78350f" },
  { name: "red", hex: "#dc2626" },
  { name: "orange", hex: "#ea580c" },
  { name: "yellow", hex: "#eab308" },
  { name: "green", hex: "#16a34a" },
  { name: "blue", hex: "#2563eb" },
  { name: "violet", hex: "#7c3aed" },
  { name: "grey", hex: "#6b7280" },
  { name: "white", hex: "#f8fafc" },
  { name: "gold", hex: "#d4af37" },
  { name: "silver", hex: "#cbd5e1" },
];

const CATEGORIES = [
  "Basic Electronics",
  "Resistor Tools",
  "Battery Calculations",
  "Power Supply",
  "Embedded Circuits",
  "Unit Converter",
];

export const CalculatorsPage: React.FC = () => {
  const { toast } = useToast();
  const [activeCategory, setActiveCategory] = useState("Basic Electronics");
  const [selectedCalcId, setSelectedCalcId] = useState("ohms_law");
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [result, setResult] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [saveProjectId, setSaveProjectId] = useState<string>("");
  const [running, setRunning] = useState(false);

  // Interactive Resistor Color Band Tool state
  const [bandCount, setBandCount] = useState<3 | 4 | 5 | 6>(4);
  const [bands, setBands] = useState<string[]>(["brown", "black", "red", "gold", "brown", "brown"]);
  const [encodeOhms, setEncodeOhms] = useState("4700");
  const [encodeTol, setEncodeTol] = useState("5");

  // Unit Converter state
  const [ucQuantity, setUcQuantity] = useState("capacitance");
  const [ucValue, setUcValue] = useState("100");
  const [ucFrom, setUcFrom] = useState("nF");
  const [ucTo, setUcTo] = useState("uF");

  const activeCalcs = ELECTRONICS_CALCULATORS.filter((c) => c.category === activeCategory);
  const currentDef: CalcDefinition | undefined =
    ELECTRONICS_CALCULATORS.find((c) => c.id === selectedCalcId) || activeCalcs[0];

  const initDefaults = (def?: CalcDefinition) => {
    if (!def) return;
    const init: Record<string, any> = {};
    for (const f of def.fields) {
      init[f.key] = f.defaultValue;
      if (f.unitKey && f.defaultUnit) {
        init[f.unitKey] = f.defaultUnit;
      }
    }
    setFormValues(init);
    setResult(null);
  };

  useEffect(() => {
    const first = ELECTRONICS_CALCULATORS.find((c) => c.category === activeCategory);
    if (first) {
      setSelectedCalcId(first.id);
      initDefaults(first);
    } else {
      setResult(null);
    }
  }, [activeCategory]);

  useEffect(() => {
    apiRequest<any[]>("/api/calculators/history").then(setHistory).catch(() => {});
    apiRequest<any[]>("/api/projects").then(setProjects).catch(() => {});
  }, []);

  const executeCalc = async (calcType: string, inputs: Record<string, any>) => {
    setRunning(true);
    try {
      const cleaned: Record<string, any> = {};
      for (const [k, v] of Object.entries(inputs)) {
        if (v !== "" && v !== undefined && v !== null) {
          cleaned[k] = v;
        }
      }
      const res = await apiRequest<any>("/api/calculators/run", {
        method: "POST",
        body: JSON.stringify({ calc_type: calcType, inputs: cleaned }),
      });
      setResult(res);
      if (calcType === "resistor_value_to_color" && Array.isArray(res?.outputs?.bands)) {
        setBands((prev) => {
          const next = [...prev];
          res.outputs.bands.forEach((b: string, i: number) => {
            if (i < next.length) next[i] = b;
          });
          return next;
        });
      }
      apiRequest<any[]>("/api/calculators/history").then(setHistory).catch(() => {});
    } catch (err: any) {
      toast(err.message, "error");
    } finally {
      setRunning(false);
    }
  };

  const handleCopy = () => {
    if (!result) return;
    const text = `${result.title}\nFormula: ${result.formula}\nOutputs: ${JSON.stringify(result.outputs, null, 2)}`;
    navigator.clipboard.writeText(text);
    toast("Result copied to clipboard", "success");
  };

  const handleSaveToProject = async () => {
    if (!result?.calculation_id) return;
    try {
      await apiRequest("/api/calculators/save", {
        method: "POST",
        body: JSON.stringify({
          calculation_id: result.calculation_id,
          project_id: saveProjectId ? Number(saveProjectId) : null,
          label: result.title,
        }),
      });
      toast("Calculation saved to workspace", "success");
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const getBandHex = (name: string) => BAND_COLORS.find((b) => b.name === name)?.hex || "#94a3b8";

  const bandAllowed = (idx: number) => {
    if (bandCount <= 4) {
      if (idx <= 1) return BAND_COLORS.slice(0, 10);
      if (idx === 2) return BAND_COLORS;
      return BAND_COLORS.filter((c) => ["brown", "red", "green", "blue", "violet", "grey", "gold", "silver"].includes(c.name));
    }
    if (idx <= 2) return BAND_COLORS.slice(0, 10);
    if (idx === 3) return BAND_COLORS;
    if (idx === 4) return BAND_COLORS.filter((c) => ["brown", "red", "green", "blue", "violet", "grey", "gold", "silver"].includes(c.name));
    return BAND_COLORS.filter((c) => ["black", "brown", "red", "orange", "yellow", "blue", "violet"].includes(c.name));
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Electronics Engineering Calculator</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Deterministic formula-based engineering calculations with step-by-step derivations and SI unit support.
        </p>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <Button
            key={cat}
            size="sm"
            variant={activeCategory === cat ? "primary" : "outline"}
            onClick={() => setActiveCategory(cat)}
          >
            {cat}
          </Button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Tool selector + Input Form */}
        <div className="lg:col-span-7 space-y-5">
          {activeCategory === "Resistor Tools" && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Interactive Resistor Color-Code Decoder &amp; Encoder</CardTitle>
                  <div className="flex gap-1">
                    {([3, 4, 5, 6] as const).map((cnt) => (
                      <Button
                        key={cnt}
                        size="sm"
                        variant={bandCount === cnt ? "primary" : "outline"}
                        onClick={() => setBandCount(cnt)}
                      >
                        {cnt}-Band
                      </Button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Visual SVG Resistor */}
                <div className="flex justify-center py-3 rounded-xl bg-background/70 border border-border">
                  <svg viewBox="0 0 380 90" className="w-full max-w-sm h-20">
                    <line x1="10" y1="45" x2="75" y2="45" stroke="#94a3b8" strokeWidth="6" />
                    <line x1="305" y1="45" x2="370" y2="45" stroke="#94a3b8" strokeWidth="6" />
                    <rect x="75" y="18" width="230" height="54" rx="14" fill="#d6b88d" stroke="#a68a64" strokeWidth="2" />
                    {Array.from({ length: bandCount }).map((_, idx) => {
                      const xPos = idx === bandCount - 1 && bandCount >= 4 ? 265 : 100 + idx * 30;
                      return (
                        <rect
                          key={idx}
                          x={xPos}
                          y="18"
                          width="14"
                          height="54"
                          fill={getBandHex(bands[idx])}
                        />
                      );
                    })}
                  </svg>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {Array.from({ length: bandCount }).map((_, idx) => (
                    <div key={idx}>
                      <label className="text-[11px] text-muted-foreground">Band {idx + 1}</label>
                      <Select
                        value={bands[idx]}
                        onChange={(e) => {
                          const next = [...bands];
                          next[idx] = e.target.value;
                          setBands(next);
                        }}
                        className="mt-1 text-xs capitalize"
                      >
                        {bandAllowed(idx).map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={() =>
                      executeCalc("resistor_color_to_value", { bands: bands.slice(0, bandCount) })
                    }
                  >
                    Decode Color Bands
                  </Button>
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <Input
                      type="number"
                      value={encodeOhms}
                      onChange={(e) => setEncodeOhms(e.target.value)}
                      placeholder="Resistance in Ohm"
                    />
                    {bandCount >= 4 && (
                      <Select
                        value={encodeTol}
                        onChange={(e) => setEncodeTol(e.target.value)}
                        className="w-24 text-xs shrink-0"
                      >
                        <option value="5">±5%</option>
                        <option value="1">±1%</option>
                        <option value="2">±2%</option>
                        <option value="0.5">±0.5%</option>
                        <option value="0.1">±0.1%</option>
                        <option value="10">±10%</option>
                      </Select>
                    )}
                    <Button
                      variant="outline"
                      onClick={() =>
                        executeCalc("resistor_value_to_color", {
                          resistance: Number(encodeOhms),
                          band_count: bandCount,
                          tolerance_pct: Number(encodeTol),
                        })
                      }
                    >
                      Value &rarr; Colors
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {activeCategory === "Unit Converter" ? (
            <Card>
              <CardHeader>
                <CardTitle>Electronics &amp; PCB Unit Converter</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground">Quantity</label>
                    <Select
                      value={ucQuantity}
                      onChange={(e) => {
                        const q = e.target.value;
                        setUcQuantity(q);
                        const opts = UNIT_CONVERTER_OPTIONS[q];
                        setUcFrom(opts[0]);
                        setUcTo(opts[Math.min(1, opts.length - 1)]);
                      }}
                      className="mt-1"
                    >
                      {Object.keys(UNIT_CONVERTER_OPTIONS).map((q) => (
                        <option key={q} value={q}>
                          {q.replace("_", " ").toUpperCase()}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Value</label>
                    <Input
                      type="number"
                      value={ucValue}
                      onChange={(e) => setUcValue(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">From Unit</label>
                    <Select value={ucFrom} onChange={(e) => setUcFrom(e.target.value)} className="mt-1">
                      {(UNIT_CONVERTER_OPTIONS[ucQuantity] || []).map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">To Unit</label>
                    <Select value={ucTo} onChange={(e) => setUcTo(e.target.value)} className="mt-1">
                      {(UNIT_CONVERTER_OPTIONS[ucQuantity] || []).map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </Select>
                  </div>
                </div>
                <Button
                  onClick={() =>
                    executeCalc("unit_convert", {
                      quantity: ucQuantity,
                      value: Number(ucValue),
                      from_unit: ucFrom,
                      to_unit: ucTo,
                    })
                  }
                >
                  Convert Units
                </Button>
              </CardContent>
            </Card>
          ) : currentDef ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>{currentDef.title}</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">{currentDef.description}</p>
                  </div>
                  <Select
                    value={currentDef.id}
                    onChange={(e) => {
                      const next = ELECTRONICS_CALCULATORS.find((c) => c.id === e.target.value);
                      setSelectedCalcId(e.target.value);
                      initDefaults(next);
                    }}
                    className="w-60 text-xs"
                  >
                    {activeCalcs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                {(() => {
                  const guidance = getCalculatorGuidance(currentDef);
                  return (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (currentDef.id === "ohms_law") {
                          const filled = ["voltage", "current", "resistance", "power"].filter(
                            (k) => String(formValues[k] ?? "").trim() !== ""
                          );
                          if (filled.length < 2) {
                            toast("Enter at least 2 values among Voltage, Current, Resistance, or Power.", "error");
                            return;
                          }
                        } else {
                          const missing = currentDef.fields
                            .filter((f) => f.required !== false && String(formValues[f.key] ?? "").trim() === "")
                            .map((f) => f.label);
                          if (missing.length > 0) {
                            toast(`Missing required parameter(s): ${missing.join(", ")}`, "error");
                            return;
                          }
                        }
                        executeCalc(currentDef.id, formValues);
                      }}
                      className="space-y-4"
                    >
                      <div className="rounded-lg border border-sky-500/25 bg-sky-500/5 p-3 text-xs space-y-1.5">
                        <div>
                          <span className="font-semibold text-sky-400">Required Parameters: </span>
                          <span className="text-muted-foreground">{guidance.requiredRule}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-emerald-400 mr-1">Expected Outputs:</span>
                          {guidance.expectedOutputs.map((out) => (
                            <Badge key={out} tone="green" className="text-[10px]">
                              {out}
                            </Badge>
                          ))}
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        {currentDef.fields.map((f) => (
                          <div key={f.key}>
                            <label className="text-xs font-medium text-muted-foreground">
                              {f.label}
                              {f.required !== false ? (
                                <span className="text-rose-400 ml-1" title="Required parameter">*</span>
                              ) : (
                                <span className="text-[10px] text-muted-foreground/80 ml-1">(Optional)</span>
                              )}
                            </label>
                            <div className="mt-1 flex gap-1.5">
                              {f.type === "select" ? (
                                <Select
                                  value={formValues[f.key] ?? f.defaultValue}
                                  onChange={(e) =>
                                    setFormValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                                  }
                                >
                                  {f.options?.map((o) => (
                                    <option key={o.value} value={o.value}>
                                      {o.label}
                                    </option>
                                  ))}
                                </Select>
                              ) : (
                                <Input
                                  type={f.type}
                                  step="any"
                                  required={f.required !== false}
                                  value={formValues[f.key] ?? ""}
                                  placeholder={f.placeholder}
                                  onChange={(e) =>
                                    setFormValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                                  }
                                />
                              )}
                              {f.unitKey && f.units && (
                                <Select
                                  value={formValues[f.unitKey] ?? f.defaultUnit}
                                  onChange={(e) =>
                                    setFormValues((prev) => ({ ...prev, [f.unitKey!]: e.target.value }))
                                  }
                                  className="w-24 shrink-0"
                                >
                                  {f.units.map((u) => (
                                    <option key={u} value={u}>
                                      {u}
                                    </option>
                                  ))}
                                </Select>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <Button type="submit" disabled={running}>
                          <Calculator className="h-4 w-4" />
                          {running ? "Calculating..." : "Calculate"}
                        </Button>
                        <Button type="button" variant="outline" onClick={() => initDefaults(currentDef)}>
                          <RefreshCw className="h-3.5 w-3.5" /> Reset
                        </Button>
                      </div>
                    </form>
                  );
                })()}
              </CardContent>
            </Card>
          ) : null}

          {/* Result Card */}
          {result && (
            <Card className="border-sky-500/40">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sky-400">{result.title} — Result</CardTitle>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={handleCopy}>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs font-mono">
                  <span className="text-muted-foreground">Formula: </span>
                  {result.formula}
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  {Object.entries(result.outputs || {}).map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-border bg-background/70 p-2.5">
                      <div className="text-[11px] text-muted-foreground">{k.replace(/_/g, " ")}</div>
                      <div className="font-mono text-sm font-semibold text-emerald-400">
                        {Array.isArray(v) ? v.join(" - ") : String(v)}
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="text-xs font-semibold mb-1">Step-by-Step Calculation</div>
                  <ul className="space-y-1 text-xs font-mono text-muted-foreground">
                    {(result.steps || []).map((s: string, i: number) => (
                      <li key={i}>
                        {i + 1}. {s}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs text-muted-foreground">
                  {result.explanation}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
                  <Select
                    value={saveProjectId}
                    onChange={(e) => setSaveProjectId(e.target.value)}
                    className="w-56 text-xs"
                  >
                    <option value="">Save to Workspace (No Project)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        Project: {p.name}
                      </option>
                    ))}
                  </Select>
                  <Button size="sm" variant="secondary" onClick={handleSaveToProject}>
                    <BookmarkPlus className="h-3.5 w-3.5" /> Save Calculation
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Quick Catalog + History */}
        <div className="lg:col-span-5 space-y-4">
          {activeCalcs.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">{activeCategory} Tools ({activeCalcs.length})</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-1.5">
                {activeCalcs.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSelectedCalcId(c.id);
                      initDefaults(c);
                    }}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      selectedCalcId === c.id
                        ? "border-sky-500 bg-sky-500/10 font-semibold"
                        : "border-border hover:bg-secondary/50"
                    }`}
                  >
                    {c.title}
                  </button>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <History className="h-4 w-4 text-sky-400" /> Recent Calculation History
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 max-h-80 overflow-y-auto">
              {history.length === 0 ? (
                <div className="text-xs text-muted-foreground py-4 text-center">
                  Run any calculation to build your engineering audit trail.
                </div>
              ) : (
                history.slice(0, 10).map((h) => (
                  <div key={h.id} className="rounded-lg border border-border p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{h.title}</span>
                      <Badge>{h.category}</Badge>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-muted-foreground truncate">
                      {JSON.stringify(h.outputs)}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
