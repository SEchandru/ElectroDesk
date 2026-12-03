import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bookmark, ExternalLink, Search, AlertCircle } from "lucide-react";
import { apiRequest } from "../lib/api";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select, useToast } from "../components/ui";

const QUICK_PARTS = ["ESP32-WROOM-32", "AMS1117-3.3", "LM2596", "IRLZ44N", "STM32F103C8T6", "SPX1117M3-L-3-3"];

export const ComponentFinderPage: React.FC = () => {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") || "ESP32-WROOM-32");
  const [category, setCategory] = useState("");
  const [lifecycle, setLifecycle] = useState("");
  const [minVoltage, setMinVoltage] = useState("");
  const [minCurrentMa, setMinCurrentMa] = useState("");
  const [selectedMatchIdx, setSelectedMatchIdx] = useState(0);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const runSearch = async (term: string, opts?: { cat?: string; lc?: string; minV?: string; minI?: string }) => {
    const q = term.trim();
    const cat = opts?.cat ?? category;
    const lc = opts?.lc ?? lifecycle;
    const mv = opts?.minV ?? minVoltage;
    const mi = opts?.minI ?? minCurrentMa;
    if (!q && !cat && !lc && !mv && !mi) return;
    setLoading(true);
    setSelectedMatchIdx(0);
    if (q) setSearchParams({ q });
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (cat) params.set("category", cat);
    if (lc) params.set("lifecycle_status", lc);
    if (mv) params.set("min_voltage_v", mv);
    if (mi) params.set("min_current_ma", mi);
    try {
      const res = await apiRequest(`/api/components/search?${params.toString()}`);
      setData(res);
    } catch (err: any) {
      toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initial = searchParams.get("q") || "ESP32-WROOM-32";
    setQuery(initial);
    runSearch(initial);
  }, []);

  const handleSave = async (c: any) => {
    try {
      await apiRequest("/api/saved-components", {
        method: "POST",
        body: JSON.stringify({
          component_id: c.id,
          part_number: c.part_number,
          manufacturer: c.manufacturer,
          category: c.category,
          package: c.package,
          datasheet_url: c.datasheet_url,
          specs: c.specs,
        }),
      });
      toast(`Saved ${c.part_number} to your Component Library`, "success");
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const matches = data?.matches || [];
  const primary = matches[selectedMatchIdx] || matches[0];

  const lifecycleTone = (s?: string) => {
    const low = (s || "").toLowerCase();
    if (low === "active") return "green";
    if (low === "nrnd") return "orange";
    if (low.includes("obsolete") || low.includes("eol")) return "red";
    return "gray";
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Component Finder &amp; India Availability</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Search verified datasheet specifications, Indian electronics distributors, and technical alternatives.
        </p>
      </div>

      <Card>
        <CardContent className="p-4 space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query);
            }}
            className="flex gap-2"
          >
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter MPN or keyword (e.g. ESP32-WROOM-32, AMS1117-3.3, LM2596, IRLZ44N)"
            />
            <Button type="submit" disabled={loading}>
              <Search className="h-4 w-4" /> {loading ? "Searching..." : "Search"}
            </Button>
          </form>

          <div className="grid gap-2 sm:grid-cols-4">
            <Select value={category} onChange={(e) => setCategory(e.target.value)} className="text-xs">
              <option value="">All Categories</option>
              <option value="Voltage Regulator">Voltage Regulator</option>
              <option value="Microcontroller">Microcontroller</option>
              <option value="Wireless MCU Module">Wireless MCU Module</option>
              <option value="MOSFET">MOSFET</option>
              <option value="Interface IC">Interface IC</option>
              <option value="Battery Management">Battery Management</option>
            </Select>
            <Select value={lifecycle} onChange={(e) => setLifecycle(e.target.value)} className="text-xs">
              <option value="">Any Lifecycle</option>
              <option value="Active">Active</option>
              <option value="NRND">NRND</option>
              <option value="Obsolete">Obsolete</option>
            </Select>
            <Input
              type="number"
              step="any"
              value={minVoltage}
              onChange={(e) => setMinVoltage(e.target.value)}
              placeholder="Min Max-Voltage (V)"
              className="text-xs"
            />
            <Input
              type="number"
              step="any"
              value={minCurrentMa}
              onChange={(e) => setMinCurrentMa(e.target.value)}
              placeholder="Min Current (mA)"
              className="text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Examples:</span>
            {QUICK_PARTS.map((p) => (
              <button
                key={p}
                onClick={() => {
                  setQuery(p);
                  runSearch(p);
                }}
                className="rounded-md border border-border px-2.5 py-1 text-[11px] font-mono hover:border-sky-500/50 hover:bg-secondary/60"
              >
                {p}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {data && (
        <div className="space-y-5">
          {matches.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Matches ({matches.length}):</span>
              {matches.map((m: any, idx: number) => (
                <button
                  key={m.id || m.part_number}
                  onClick={() => setSelectedMatchIdx(idx)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-mono transition-colors ${
                    selectedMatchIdx === idx
                      ? "border-sky-500 bg-sky-500/15 text-sky-300"
                      : "border-border hover:bg-secondary/50"
                  }`}
                >
                  {m.part_number}
                </button>
              ))}
            </div>
          )}

          {primary ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="font-mono text-lg">{primary.part_number}</CardTitle>
                      <Badge tone={lifecycleTone(primary.lifecycle_status)}>
                        {primary.lifecycle_status}
                      </Badge>
                      <Badge tone="blue">{primary.category}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {primary.name} &bull; {primary.manufacturer} &bull; Package: {primary.package}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {primary.datasheet_url && (
                      <a
                        href={primary.datasheet_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-secondary"
                      >
                        Official Datasheet <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => handleSave(primary)}>
                      <Bookmark className="h-3.5 w-3.5" /> Save Component
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">{primary.description}</p>
                <div className="grid sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {Object.entries(primary.specs || {}).map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-border bg-background/60 p-2.5 text-xs">
                      <div className="text-[10px] text-muted-foreground uppercase">{k.replace(/_/g, " ")}</div>
                      <div className="mt-0.5 font-mono font-medium">
                        {Array.isArray(v) ? v.join(", ") : String(v ?? "—")}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Source: {primary.source_name}
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <strong>{data.query}</strong> was not found in the local verified specification catalog. Direct Indian supplier search links are provided below to verify availability and download manufacturer datasheets.
              </div>
            </div>
          )}

          {/* India Suppliers Table */}
          <Card>
            <CardHeader>
              <CardTitle>India &amp; Global Distributor Availability</CardTitle>
              <p className="text-xs text-muted-foreground">
                Live stock is shown only when verified via official Mouser/DigiKey APIs; otherwise marked Unknown availability with direct storefront links.
              </p>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 pr-3">Distributor</th>
                    <th className="py-2 px-3">Stock Status</th>
                    <th className="py-2 px-3">Qty</th>
                    <th className="py-2 px-3">Price</th>
                    <th className="py-2 px-3">Source / Notes</th>
                    <th className="py-2 pl-3 text-right">Link</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.supplier_listings || []).map((l: any, idx: number) => (
                    <tr key={idx} className="border-b border-border/60">
                      <td className="py-2.5 pr-3 font-medium">{l.supplier_name}</td>
                      <td className="py-2.5 px-3">
                        <Badge
                          tone={
                            l.stock_status === "In stock"
                              ? "green"
                              : l.stock_status === "Out of stock"
                              ? "red"
                              : "gray"
                          }
                        >
                          {l.stock_status}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {l.quantity_available !== null && l.quantity_available !== undefined
                          ? l.quantity_available
                          : "—"}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {l.unit_price ? `${l.currency} ${l.unit_price}` : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-muted-foreground max-w-xs">
                        {l.source_note}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <a
                          href={l.product_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                        >
                          Verify <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Alternative recommendations */}
          {data.alternatives?.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Alternative Component Candidates</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.alternatives.map((alt: any, idx: number) => (
                  <div key={idx} className="rounded-lg border border-border p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-semibold text-sm">{alt.suggested_replacement}</div>
                      <div className="text-muted-foreground">
                        {alt.manufacturer} &bull; {alt.package} &bull; {alt.design_considerations}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={alt.classification.includes("Exact") || alt.classification.includes("Pin-compatible") ? "green" : "yellow"}>
                        {alt.classification}
                      </Badge>
                      <Badge>{alt.confidence_level} confidence</Badge>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
};
