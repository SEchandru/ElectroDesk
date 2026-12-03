import React, { useEffect, useRef, useState } from "react";
import { Cpu, Download, Plus, Save, Trash2, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { apiRequest, downloadBlob } from "../lib/api";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select, useToast } from "../components/ui";

interface AssignmentRow {
  pin_number: number;
  peripheral_type: string;
  peripheral_instance: string;
  signal_name: string;
  direction: string;
  external_voltage_v?: number | null;
}

export const McuPinPlannerPage: React.FC = () => {
  const { toast } = useToast();
  const [models, setModels] = useState<any[]>([]);
  const [selectedCode, setSelectedCode] = useState("ESP32");
  const [mcuData, setMcuData] = useState<any>(null);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [validation, setValidation] = useState<any>(null);
  const [wifiEnabled, setWifiEnabled] = useState(true);
  const [swdEnabled, setSwdEnabled] = useState(true);
  const [usbEnabled, setUsbEnabled] = useState(false);

  // Add pin form
  const [formPin, setFormPin] = useState<number>(33);
  const [formType, setFormType] = useState("I2C");
  const [formInst, setFormInst] = useState("I2C0");
  const [formSignal, setFormSignal] = useState("I2C0_SDA");
  const [formDir, setFormDir] = useState("BIDIR");
  const [formVoltage, setFormVoltage] = useState("");

  // Save to project
  const [projects, setProjects] = useState<any[]>([]);
  const [savedPlans, setSavedPlans] = useState<any[]>([]);
  const [planName, setPlanName] = useState("Main Board Pinout");
  const [saveProjectId, setSaveProjectId] = useState("");
  const pendingLoadRef = useRef<{ code: string; assignments: AssignmentRow[] } | null>(null);

  useEffect(() => {
    apiRequest<any[]>("/api/mcu/models").then(setModels).catch(() => {});
    apiRequest<any[]>("/api/projects").then(setProjects).catch(() => {});
    apiRequest<any[]>("/api/mcu/assignments").then(setSavedPlans).catch(() => {});
  }, []);

  const validateForCode = async (code: string, nextAssignments: AssignmentRow[]) => {
    try {
      const res = await apiRequest("/api/mcu/validate", {
        method: "POST",
        body: JSON.stringify({
          mcu_code: code,
          assignments: nextAssignments,
          options: { wifi_enabled: wifiEnabled, swd_enabled: swdEnabled, usb_enabled: usbEnabled },
        }),
      });
      setValidation(res);
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  useEffect(() => {
    apiRequest<any>(`/api/mcu/models/${selectedCode}`)
      .then((res) => {
        setMcuData(res);
        const pending = pendingLoadRef.current;
        if (pending && pending.code === selectedCode) {
          pendingLoadRef.current = null;
          setAssignments(pending.assignments);
          validateForCode(selectedCode, pending.assignments);
        } else {
          setAssignments([]);
          setValidation(null);
        }
        const firstGpio = res.pins.find((p: any) => !p.is_reserved && p.peripherals?.length > 0);
        if (firstGpio) {
          setFormPin(firstGpio.pin_number);
          const fp = firstGpio.peripherals[0];
          setFormType(fp.peripheral_type);
          setFormInst(fp.peripheral_instance);
          setFormSignal(fp.signal_name);
        }
      })
      .catch((err) => toast(err.message, "error"));
  }, [selectedCode]);

  const validateNow = async (nextAssignments: AssignmentRow[]) => {
    await validateForCode(selectedCode, nextAssignments);
  };

  useEffect(() => {
    if (assignments.length > 0) {
      validateNow(assignments);
    } else {
      setValidation(null);
    }
  }, [wifiEnabled, swdEnabled, usbEnabled]);

  const handlePinSelect = (pinNum: number) => {
    setFormPin(pinNum);
    const pinObj = mcuData?.pins?.find((p: any) => p.pin_number === pinNum);
    if (pinObj && pinObj.peripherals?.length > 0) {
      const fp = pinObj.peripherals[0];
      setFormType(fp.peripheral_type);
      setFormInst(fp.peripheral_instance);
      setFormSignal(fp.signal_name);
    }
  };

  const handleAddAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    const next: AssignmentRow[] = [
      ...assignments,
      {
        pin_number: Number(formPin),
        peripheral_type: formType,
        peripheral_instance: formInst,
        signal_name: formSignal,
        direction: formDir,
        external_voltage_v: formVoltage ? Number(formVoltage) : null,
      },
    ];
    setAssignments(next);
    validateNow(next);
  };

  const removeRow = (idx: number) => {
    const next = assignments.filter((_, i) => i !== idx);
    setAssignments(next);
    if (next.length > 0) validateNow(next);
    else setValidation(null);
  };

  const handleSavePlan = async () => {
    if (assignments.length === 0) {
      toast("Assign at least one pin before saving", "warning");
      return;
    }
    try {
      await apiRequest("/api/mcu/assignments", {
        method: "POST",
        body: JSON.stringify({
          mcu_code: selectedCode,
          name: planName || `${selectedCode} Pinout`,
          project_id: saveProjectId ? Number(saveProjectId) : null,
          assignments,
          options: { wifi_enabled: wifiEnabled, swd_enabled: swdEnabled, usb_enabled: usbEnabled },
        }),
      });
      toast("MCU pin configuration saved", "success");
      apiRequest<any[]>("/api/mcu/assignments").then(setSavedPlans).catch(() => {});
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const handleExport = async (fmt: "csv" | "xlsx" | "pdf" | "json") => {
    try {
      await downloadBlob(`/api/mcu/export/${fmt}`, `${selectedCode}_pinout.${fmt}`, {
        method: "POST",
        body: JSON.stringify({
          mcu_code: selectedCode,
          assignments,
          options: { wifi_enabled: wifiEnabled, swd_enabled: swdEnabled, usb_enabled: usbEnabled },
        }),
      });
      toast(`Exported ${fmt.toUpperCase()} pinout`, "success");
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const statusByPin = new Map<number, any>();
  (validation?.assignments || []).forEach((a: any) => {
    const prev = statusByPin.get(a.pin_number);
    if (!prev || a.status === "RED" || (a.status === "YELLOW" && prev.status === "GREEN")) {
      statusByPin.set(a.pin_number, a);
    }
  });

  const selectedPinObj = mcuData?.pins?.find((p: any) => p.pin_number === Number(formPin));
  const pins = mcuData?.pins || [];
  const half = Math.ceil(pins.length / 2);
  const leftPins = pins.slice(0, half);
  const rightPins = pins.slice(half);

  const pinPillColor = (pin: any) => {
    const st = statusByPin.get(pin.pin_number);
    if (st) {
      if (st.status === "RED") return "border-rose-500 bg-rose-500/20 text-rose-300";
      if (st.status === "YELLOW") return "border-amber-500 bg-amber-500/20 text-amber-300";
      return "border-emerald-500 bg-emerald-500/20 text-emerald-300";
    }
    if (pin.is_reserved) return "border-slate-700 bg-slate-800/40 text-slate-500";
    if (Number(formPin) === pin.pin_number) return "border-sky-500 bg-sky-500/15 text-sky-300";
    return "border-border bg-background hover:border-sky-500/50";
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">MCU Pin Planner</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Interactive peripheral allocation with verified hardware mux constraints, strapping/flash/ADC2 conflict detection &amp; exports.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["csv", "xlsx", "pdf", "json"] as const).map((fmt) => (
            <Button key={fmt} size="sm" variant="outline" onClick={() => handleExport(fmt)} disabled={assignments.length === 0}>
              <Download className="h-3.5 w-3.5" /> {fmt.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>

      {/* MCU Selector + Constraints */}
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center gap-4">
          <div className="w-64">
            <label className="text-[11px] text-muted-foreground">Microcontroller Model</label>
            <Select value={selectedCode} onChange={(e) => setSelectedCode(e.target.value)} className="mt-1">
              {models.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs pt-4">
            {(selectedCode === "ESP32" || selectedCode === "ESP32-S3") && (
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={wifiEnabled} onChange={(e) => setWifiEnabled(e.target.checked)} />
                Wi-Fi Active (Blocks ADC2)
              </label>
            )}
            {(selectedCode === "STM32F103" || selectedCode === "STM32F4") && (
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={swdEnabled} onChange={(e) => setSwdEnabled(e.target.checked)} />
                SWD Debug (PA13/PA14)
              </label>
            )}
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={usbEnabled} onChange={(e) => setUsbEnabled(e.target.checked)} />
              USB Peripheral Enabled
            </label>
          </div>

          {mcuData?.mcu && (
            <div className="ml-auto text-right text-[11px] text-muted-foreground">
              <div className="font-semibold text-foreground">{mcuData.mcu.architecture}</div>
              <div>
                {mcuData.mcu.package} &bull; IO: {mcuData.mcu.io_voltage}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {mcuData?.mcu?.notes && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 px-4 py-2.5 text-xs text-sky-300">
          <strong>MCU Reference Notes:</strong> {mcuData.mcu.notes}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Interactive Chip Diagram */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-sky-400" /> Interactive MCU Pinout (Click a pin)
              </span>
              <div className="flex gap-1.5 text-[10px]">
                <Badge tone="green">Valid</Badge>
                <Badge tone="yellow">Warning</Badge>
                <Badge tone="red">Conflict</Badge>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/20 p-3">
              <div className="space-y-1">
                {leftPins.map((pin: any) => {
                  const st = statusByPin.get(pin.pin_number);
                  return (
                    <button
                      key={pin.pin_number}
                      onClick={() => handlePinSelect(pin.pin_number)}
                      className={`w-full flex items-center justify-between rounded border px-2 py-1 text-[11px] font-mono transition-colors ${pinPillColor(pin)}`}
                    >
                      <span className="truncate">
                        #{pin.pin_number} {pin.pin_name}
                      </span>
                      <span className="truncate ml-1 text-[10px] opacity-80">
                        {st ? st.signal_name || st.peripheral_type : pin.is_reserved ? "RSVD" : pin.gpio_name}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="space-y-1">
                {rightPins.map((pin: any) => {
                  const st = statusByPin.get(pin.pin_number);
                  return (
                    <button
                      key={pin.pin_number}
                      onClick={() => handlePinSelect(pin.pin_number)}
                      className={`w-full flex items-center justify-between rounded border px-2 py-1 text-[11px] font-mono transition-colors ${pinPillColor(pin)}`}
                    >
                      <span className="truncate text-[10px] opacity-80">
                        {st ? st.signal_name || st.peripheral_type : pin.is_reserved ? "RSVD" : pin.gpio_name}
                      </span>
                      <span className="truncate ml-1">
                        {pin.pin_name} #{pin.pin_number}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right: Pin Assignment Form & Conflict Table */}
        <div className="lg:col-span-6 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                Assign Peripheral {selectedPinObj ? `— Pin #${selectedPinObj.pin_number} (${selectedPinObj.pin_name})` : ""}
              </CardTitle>
              {selectedPinObj?.notes && (
                <p className="text-[11px] text-amber-400">{selectedPinObj.notes}</p>
              )}
              {selectedPinObj?.is_reserved && (
                <p className="text-[11px] text-rose-400">Reserved: {selectedPinObj.reserved_reason}</p>
              )}
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddAssignment} className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground">Physical Pin</label>
                  <Select
                    value={formPin}
                    onChange={(e) => handlePinSelect(Number(e.target.value))}
                    className="mt-1 text-xs"
                  >
                    {pins.map((p: any) => (
                      <option key={p.pin_number} value={p.pin_number}>
                        Pin {p.pin_number}: {p.pin_name} ({p.default_function})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Peripheral Type</label>
                  <Select value={formType} onChange={(e) => setFormType(e.target.value)} className="mt-1 text-xs">
                    {["GPIO", "UART", "SPI", "I2C", "PWM", "ADC", "EXTI", "TIMER", "CAN", "USB", "BOOT"].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Instance (e.g. UART1, I2C0, SPI1)</label>
                  <Input value={formInst} onChange={(e) => setFormInst(e.target.value)} className="mt-1 text-xs" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Signal Name (e.g. I2C0_SDA, ADC1_CH4)</label>
                  <Input value={formSignal} onChange={(e) => setFormSignal(e.target.value)} className="mt-1 text-xs" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Direction</label>
                  <Select value={formDir} onChange={(e) => setFormDir(e.target.value)} className="mt-1 text-xs">
                    <option value="BIDIR">BIDIR</option>
                    <option value="OUTPUT">OUTPUT</option>
                    <option value="INPUT">INPUT</option>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">External Signal Voltage (V, optional)</label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 3.3 or 5.0"
                    value={formVoltage}
                    onChange={(e) => setFormVoltage(e.target.value)}
                    className="mt-1 text-xs"
                  />
                </div>
                <div className="sm:col-span-2 flex gap-2">
                  <Button type="submit" size="sm">
                    <Plus className="h-3.5 w-3.5" /> Assign Pin
                  </Button>
                </div>
              </form>

              {selectedPinObj?.peripherals?.length > 0 && (
                <div className="mt-3 pt-3 border-t border-border">
                  <div className="text-[11px] text-muted-foreground mb-1.5">
                    Verified Hardware Mux Options for {selectedPinObj.pin_name} (click to fill):
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {selectedPinObj.peripherals.map((pm: any, i: number) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setFormType(pm.peripheral_type);
                          setFormInst(pm.peripheral_instance);
                          setFormSignal(pm.signal_name);
                        }}
                        className="rounded border border-border px-2 py-0.5 text-[10px] font-mono hover:border-sky-500/50"
                      >
                        {pm.peripheral_type}: {pm.signal_name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Validation Output Table */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">Assigned Pins &amp; Conflict Analysis</CardTitle>
                {validation && (
                  <div className="flex gap-1.5">
                    <Badge tone="green">{validation.summary.green} Valid</Badge>
                    <Badge tone="yellow">{validation.summary.yellow} Warning</Badge>
                    <Badge tone="red">{validation.summary.red} Conflict</Badge>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {!validation?.assignments?.length ? (
                <div className="text-xs text-muted-foreground py-4 text-center">
                  Assign peripherals above to validate pin constraints.
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {validation.assignments.map((a: any, idx: number) => (
                    <div
                      key={idx}
                      className={`rounded-lg border p-2.5 text-xs ${
                        a.status === "RED"
                          ? "border-rose-500/40 bg-rose-500/10"
                          : a.status === "YELLOW"
                          ? "border-amber-500/40 bg-amber-500/10"
                          : "border-emerald-500/30 bg-emerald-500/5"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-mono font-semibold">
                          {a.status === "RED" ? (
                            <XCircle className="h-3.5 w-3.5 text-rose-400" />
                          ) : a.status === "YELLOW" ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          )}
                          <span>
                            Pin #{a.pin_number} ({a.pin_name}) &rarr; {a.peripheral_type} {a.signal_name} [{a.direction}]
                          </span>
                        </div>
                        <button onClick={() => removeRow(idx)} className="text-muted-foreground hover:text-rose-400">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {a.issues?.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 text-[11px]">
                          {a.issues.map((iss: string, ii: number) => (
                            <li key={ii}>&bull; {iss}</li>
                          ))}
                        </ul>
                      )}
                      {a.suggestions?.length > 0 && (
                        <div className="mt-1 text-[11px] text-sky-400">
                          Suggested alternatives: {a.suggestions.join(", ")}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Save Plan */}
              <div className="pt-3 border-t border-border flex flex-wrap gap-2">
                <Input
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="Pinout config name"
                  className="w-44 text-xs"
                />
                <Select
                  value={saveProjectId}
                  onChange={(e) => setSaveProjectId(e.target.value)}
                  className="w-44 text-xs"
                >
                  <option value="">No Project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </Select>
                <Button size="sm" variant="secondary" onClick={handleSavePlan}>
                  <Save className="h-3.5 w-3.5" /> Save Pin Plan
                </Button>
              </div>
            </CardContent>
          </Card>

          {savedPlans.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Saved Pin Plans ({savedPlans.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {savedPlans.map((sp) => (
                  <div key={sp.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                    <div>
                      <span className="font-semibold">{sp.name}</span>{" "}
                      <Badge tone="blue" className="ml-1">{sp.mcu_code}</Badge>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const loadedRows: AssignmentRow[] = (sp.assignments || []).map((a: any) => ({
                          pin_number: a.pin_number,
                          peripheral_type: a.peripheral_type,
                          peripheral_instance: a.peripheral_instance || "",
                          signal_name: a.signal_name || "",
                          direction: a.direction || "BIDIR",
                          external_voltage_v: a.external_voltage_v ?? null,
                        }));
                        if (sp.mcu_code === selectedCode) {
                          setAssignments(loadedRows);
                          validateForCode(selectedCode, loadedRows);
                        } else {
                          pendingLoadRef.current = { code: sp.mcu_code, assignments: loadedRows };
                          setSelectedCode(sp.mcu_code);
                        }
                      }}
                    >
                      Load
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
