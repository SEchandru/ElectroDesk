import React, { useEffect, useState } from "react";
import { AlertTriangle, BookmarkPlus, Layers, Copy } from "lucide-react";
import { apiRequest } from "../lib/api";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select, useToast } from "../components/ui";
import { getCalculatorGuidance, type CalcDefinition } from "../data/calculatorSchemas";

const PCB_TOOLS: CalcDefinition[] = [
  {
    id: "trace_width",
    category: "Trace & Current",
    title: "PCB Trace Width (IPC-2221)",
    description: "Calculate required copper width, resistance, voltage drop, and power loss.",
    fields: [
      { key: "current_a", label: "Max Current (A)", type: "number", defaultValue: "3.0" },
      { key: "copper_oz", label: "Copper Weight (oz/ft²)", type: "number", defaultValue: "1.0" },
      { key: "temp_rise_c", label: "Allowable Temp Rise (°C)", type: "number", defaultValue: "10" },
      { key: "trace_length_mm", label: "Trace Length (mm)", type: "number", defaultValue: "50" },
      {
        key: "layer", label: "PCB Layer", type: "select", defaultValue: "external",
        options: [
          { value: "external", label: "External Layer (Top/Bottom)" },
          { value: "internal", label: "Internal Layer" },
        ],
      },
    ],
  },
  {
    id: "impedance",
    category: "Impedance",
    title: "Controlled Impedance (Microstrip / Stripline / Diff)",
    description: "IPC-2141A single-ended and edge-coupled differential impedance.",
    fields: [
      {
        key: "topology", label: "Topology", type: "select", defaultValue: "microstrip",
        options: [
          { value: "microstrip", label: "Microstrip (Single-Ended)" },
          { value: "stripline", label: "Stripline (Single-Ended)" },
          { value: "diff_microstrip", label: "Differential Microstrip" },
          { value: "diff_stripline", label: "Differential Stripline" },
        ],
      },
      { key: "dielectric_er", label: "Dielectric Constant (Er, FR4≈4.4)", type: "number", defaultValue: "4.4" },
      { key: "trace_width_mm", label: "Trace Width W (mm)", type: "number", defaultValue: "0.35" },
      { key: "dielectric_height_mm", label: "Dielectric Height H (mm)", type: "number", defaultValue: "0.20" },
      { key: "copper_oz", label: "Copper Weight (oz)", type: "number", defaultValue: "1.0" },
      { key: "trace_spacing_mm", label: "Diff Pair Spacing S (mm)", type: "number", defaultValue: "0.18" },
    ],
  },
  {
    id: "diff_pair_spacing",
    category: "Impedance",
    title: "Differential Pair Width Estimator",
    description: "Solve trace width for target USB (90Ω) or Ethernet/LVDS (100Ω) Z_diff.",
    fields: [
      { key: "target_zdiff_ohm", label: "Target Z_diff (Ohm)", type: "number", defaultValue: "90" },
      { key: "dielectric_er", label: "Dielectric Er", type: "number", defaultValue: "4.4" },
      { key: "dielectric_height_mm", label: "Dielectric Height H (mm)", type: "number", defaultValue: "0.2" },
      { key: "trace_spacing_mm", label: "Trace Spacing S (mm)", type: "number", defaultValue: "0.15" },
      { key: "copper_oz", label: "Copper Weight (oz)", type: "number", defaultValue: "1.0" },
    ],
  },
  {
    id: "via_current",
    category: "Vias & Copper",
    title: "Via Current Capacity",
    description: "Barrel cross-section DC current capacity.",
    fields: [
      { key: "finished_hole_mm", label: "Finished Hole Diameter (mm)", type: "number", defaultValue: "0.3" },
      { key: "plating_thickness_um", label: "Barrel Copper Plating (um)", type: "number", defaultValue: "25" },
      { key: "temp_rise_c", label: "Temp Rise (°C)", type: "number", defaultValue: "10" },
    ],
  },
  {
    id: "via_resistance",
    category: "Vias & Copper",
    title: "Via Resistance & Inductance",
    description: "DC resistance and parasitic inductance through board thickness.",
    fields: [
      { key: "finished_hole_mm", label: "Finished Hole (mm)", type: "number", defaultValue: "0.3" },
      { key: "board_thickness_mm", label: "PCB Thickness (mm)", type: "number", defaultValue: "1.6" },
      { key: "plating_thickness_um", label: "Plating (um)", type: "number", defaultValue: "25" },
    ],
  },
  {
    id: "copper_weight",
    category: "Vias & Copper",
    title: "Copper Weight Converter",
    description: "Convert oz/ft², um, mil, and mm.",
    fields: [
      { key: "value", label: "Value", type: "number", defaultValue: "1" },
      {
        key: "unit", label: "Input Unit", type: "select", defaultValue: "oz",
        options: [
          { value: "oz", label: "oz/ft²" },
          { value: "um", label: "micrometers (um)" },
          { value: "mil", label: "mils" },
          { value: "mm", label: "mm" },
        ],
      },
    ],
  },
  {
    id: "layer_stackup",
    category: "Stackup & Thermal",
    title: "PCB Layer Stackup Thickness",
    description: "Estimate total laminated thickness for 2/4/6-layer boards.",
    fields: [
      { key: "layer_count", label: "Layer Count", type: "number", defaultValue: "4" },
      { key: "core_thickness_mm", label: "Core Thickness (mm)", type: "number", defaultValue: "1.065" },
      { key: "prepreg_thickness_mm", label: "Prepreg Thickness (mm)", type: "number", defaultValue: "0.2" },
      { key: "outer_copper_oz", label: "Outer Copper (oz)", type: "number", defaultValue: "1.0" },
      { key: "inner_copper_oz", label: "Inner Copper (oz)", type: "number", defaultValue: "0.5" },
    ],
  },
  {
    id: "track_voltage_drop",
    category: "Trace & Current",
    title: "Track Voltage Drop & Power Loss",
    description: "Resistance, IR droop, and Joule dissipation for fixed track geometry.",
    fields: [
      { key: "current_a", label: "Current (A)", type: "number", defaultValue: "2.5" },
      { key: "trace_width_mm", label: "Trace Width (mm)", type: "number", defaultValue: "1.0" },
      { key: "trace_length_mm", label: "Trace Length (mm)", type: "number", defaultValue: "80" },
      { key: "copper_oz", label: "Copper Weight (oz)", type: "number", defaultValue: "1.0" },
    ],
  },
  {
    id: "pcb_thermal",
    category: "Stackup & Thermal",
    title: "PCB Thermal Rise Estimate",
    description: "Natural convection board surface temperature rise.",
    fields: [
      { key: "total_power_w", label: "Total Board Power (W)", type: "number", defaultValue: "3.5" },
      { key: "board_area_cm2", label: "Board Area (cm²)", type: "number", defaultValue: "40" },
      { key: "ambient_temp_c", label: "Ambient Temp (°C)", type: "number", defaultValue: "30" },
      { key: "dissipating_sides", label: "Dissipating Sides (1 or 2)", type: "number", defaultValue: "2" },
    ],
  },
  {
    id: "pcb_power_dissipation",
    category: "Stackup & Thermal",
    title: "PCB Power Dissipation Capacity",
    description: "Max passive power dissipation for a copper/board area and temp rise limit.",
    fields: [
      { key: "board_area_cm2", label: "Board / Copper Area (cm²)", type: "number", defaultValue: "25" },
      { key: "max_temp_rise_c", label: "Max Allowable Temp Rise (°C)", type: "number", defaultValue: "20" },
      { key: "dissipating_sides", label: "Dissipating Sides (1 or 2)", type: "number", defaultValue: "2" },
    ],
  },
  {
    id: "annular_ring",
    category: "DFM & Rules",
    title: "Annular Ring & Breakout Check",
    description: "Verify IPC-2221 Class 2 minimum annular ring margin.",
    fields: [
      { key: "pad_diameter_mm", label: "Pad Diameter (mm)", type: "number", defaultValue: "0.7" },
      { key: "finished_hole_mm", label: "Finished Hole (mm)", type: "number", defaultValue: "0.3" },
      { key: "drill_wander_mm", label: "Drill Tolerance (mm)", type: "number", defaultValue: "0.05" },
    ],
  },
  {
    id: "pcb_clearance",
    category: "DFM & Rules",
    title: "IPC-2221 Electrical Clearance",
    description: "Minimum conductor spacing vs peak working voltage.",
    fields: [
      { key: "peak_voltage_v", label: "Peak Voltage (V)", type: "number", defaultValue: "48" },
      {
        key: "environment", label: "Layer / Coating", type: "select", defaultValue: "external_uncoated",
        options: [
          { value: "internal", label: "Internal Layer (B1)" },
          { value: "external_uncoated", label: "External Uncoated (B2)" },
          { value: "external_coated", label: "External Conformal Coated (B4)" },
        ],
      },
    ],
  },
  {
    id: "drill_size",
    category: "DFM & Rules",
    title: "Through-Hole Drill & Pad Size",
    description: "Recommended hole, drill tool, and pad size from lead diameter.",
    fields: [
      { key: "max_lead_diameter_mm", label: "Max Lead Diameter (mm)", type: "number", defaultValue: "0.8" },
      {
        key: "producibility_level", label: "IPC Producibility Level", type: "select", defaultValue: "B",
        options: [
          { value: "A", label: "Level A (General)" },
          { value: "B", label: "Level B (Standard)" },
          { value: "C", label: "Level C (High Density)" },
        ],
      },
    ],
  },
  {
    id: "pad_footprint",
    category: "DFM & Rules",
    title: "SMD Pad & Footprint Dimensions",
    description: "IPC-7351 presets (0402/0603/0805/1206) or custom lead dimensions.",
    fields: [
      {
        key: "package_preset", label: "SMD Package Preset", type: "select", defaultValue: "0603",
        options: [
          { value: "0402", label: "0402 Imperial" },
          { value: "0603", label: "0603 Imperial" },
          { value: "0805", label: "0805 Imperial" },
          { value: "1206", label: "1206 Imperial" },
        ],
      },
      { key: "custom_length_mm", label: "Custom Body Length L (mm)", type: "number", defaultValue: "", placeholder: "Leave blank for preset", required: false },
      { key: "terminal_length_mm", label: "Custom Terminal Length T (mm)", type: "number", defaultValue: "", required: false },
      { key: "terminal_width_mm", label: "Custom Terminal Width W (mm)", type: "number", defaultValue: "", required: false },
    ],
  },
];

export const PcbAssistantPage: React.FC = () => {
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState("trace_width");
  const [inputs, setInputs] = useState<Record<string, any>>({
    current_a: "3.0",
    copper_oz: "1.0",
    temp_rise_c: "10",
    trace_length_mm: "50",
    layer: "external",
  });
  const [result, setResult] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);
  const [saveProjectId, setSaveProjectId] = useState("");

  useEffect(() => {
    apiRequest<any[]>("/api/projects").then(setProjects).catch(() => {});
  }, []);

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
      toast("PCB calculation saved to project", "success");
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const currentDef = PCB_TOOLS.find((t) => t.id === selectedId) || PCB_TOOLS[0];

  const selectTool = (tool: CalcDefinition) => {
    setSelectedId(tool.id);
    const next: Record<string, any> = {};
    tool.fields.forEach((f) => {
      next[f.key] = f.defaultValue;
    });
    setInputs(next);
    setResult(null);
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const cleaned: Record<string, any> = {};
      Object.entries(inputs).forEach(([k, v]) => {
        if (v !== "" && v !== undefined && v !== null) cleaned[k] = v;
      });
      const res = await apiRequest("/api/calculators/pcb/run", {
        method: "POST",
        body: JSON.stringify({ calc_type: currentDef.id, inputs: cleaned }),
      });
      setResult(res);
    } catch (err: any) {
      toast(err.message, "error");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">PCB Design Assistant</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          IPC-2221 trace width, IPC-2141A controlled impedance, vias, stackup, clearance &amp; DFM calculators.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-2">
          {PCB_TOOLS.map((t) => (
            <button
              key={t.id}
              onClick={() => selectTool(t)}
              className={`w-full rounded-xl border p-3 text-left transition-colors ${
                selectedId === t.id
                  ? "border-sky-500 bg-sky-500/10"
                  : "border-border bg-card hover:bg-secondary/40"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">{t.title}</span>
                <Badge>{t.category}</Badge>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">{t.description}</p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-8 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-400" /> {currentDef.title}
              </CardTitle>
              <p className="text-xs text-muted-foreground">{currentDef.description}</p>
            </CardHeader>
            <CardContent>
              {(() => {
                const guidance = getCalculatorGuidance(currentDef);
                return (
                  <form onSubmit={handleRun} className="space-y-4">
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
                          {f.type === "select" ? (
                            <Select
                              value={inputs[f.key] ?? f.defaultValue}
                              onChange={(e) => setInputs((p) => ({ ...p, [f.key]: e.target.value }))}
                              className="mt-1"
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
                              value={inputs[f.key] ?? ""}
                              placeholder={f.placeholder}
                              onChange={(e) => setInputs((p) => ({ ...p, [f.key]: e.target.value }))}
                              className="mt-1"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                    <Button type="submit" disabled={running}>
                      {running ? "Computing..." : "Run PCB Calculation"}
                    </Button>
                  </form>
                );
              })()}
            </CardContent>
          </Card>

          {result && (
            <Card className="border-sky-500/40">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sky-400">{result.title}</CardTitle>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify(result.outputs, null, 2));
                      toast("Copied PCB outputs", "success");
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs font-mono">
                  {result.formula}
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {Object.entries(result.outputs || {}).map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-border bg-background/70 p-2.5">
                      <div className="text-[11px] text-muted-foreground">{k.replace(/_/g, " ")}</div>
                      <div className="font-mono text-sm font-semibold text-emerald-400">{String(v)}</div>
                    </div>
                  ))}
                </div>

                <ul className="space-y-1 text-xs font-mono text-muted-foreground">
                  {(result.steps || []).map((s: string, i: number) => (
                    <li key={i}>{i + 1}. {s}</li>
                  ))}
                </ul>

                {result.limitations?.length > 0 && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5" /> Engineering Limitations &amp; Fab Verification Notice
                    </div>
                    {result.limitations.map((l: string, idx: number) => (
                      <div key={idx}>&bull; {l}</div>
                    ))}
                  </div>
                )}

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
                    <BookmarkPlus className="h-3.5 w-3.5" /> Save to Project
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
