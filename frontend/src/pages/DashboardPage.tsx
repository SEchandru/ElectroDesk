import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Calculator,
  Cpu,
  FileText,
  FolderKanban,
  GitCompare,
  Layers,
  Search,
  ArrowRight,
} from "lucide-react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../lib/api";
import { Badge, Card, CardContent, CardHeader, CardTitle, Skeleton } from "../components/ui";

export const DashboardPage: React.FC = () => {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest("/api/dashboard/stats")
      .then(setStats)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const riskData = stats
    ? [
        { name: "Active", count: stats.bom_risk_summary.green, color: "#10b981" },
        { name: "Limited/Unverified", count: stats.bom_risk_summary.yellow, color: "#f59e0b" },
        { name: "NRND", count: stats.bom_risk_summary.orange, color: "#f97316" },
        { name: "Obsolete", count: stats.bom_risk_summary.red, color: "#f43f5e" },
        { name: "Unknown", count: stats.bom_risk_summary.gray, color: "#64748b" },
      ]
    : [];

  const quickTools = [
    { to: "/datasheets", title: "AI Datasheet Reader", desc: "Upload PDFs & ask page-cited questions", icon: FileText },
    { to: "/calculators", title: "Electronics Calculator", desc: "Ohm's law, resistors, batteries, power", icon: Calculator },
    { to: "/pcb", title: "PCB Design Assistant", desc: "IPC-2221 trace width & impedance", icon: Layers },
    { to: "/components", title: "Component Finder (IN)", desc: "Search MPNs & India distributor links", icon: Search },
    { to: "/replacements", title: "IC Replacement Finder", desc: "Pin-to-pin & electrical compatibility", icon: GitCompare },
    { to: "/mcu-planner", title: "MCU Pin Planner", desc: "ESP32, STM32, ATmega328P, RP2040", icon: Cpu },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Engineering Workspace</h1>
        <p className="text-xs text-muted-foreground mt-1">
          ElectroDesk — Unified hardware intelligence, deterministic design math, and supply-chain verification.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)
        ) : (
          <>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Active Projects</div>
                <div className="mt-1 text-2xl font-bold">{stats?.counts?.active_projects ?? 0}</div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {stats?.counts?.total_projects ?? 0} total workspace projects
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Datasheets Indexed</div>
                <div className="mt-1 text-2xl font-bold">{stats?.counts?.datasheets ?? 0}</div>
                <div className="mt-1 text-[11px] text-muted-foreground">Page-grounded RAG chunks</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">BOM Health Audits</div>
                <div className="mt-1 text-2xl font-bold">{stats?.counts?.bom_analyses ?? 0}</div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {stats?.bom_risk_summary?.red ?? 0} obsolete / {stats?.bom_risk_summary?.orange ?? 0} NRND flagged
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Saved Calculations &amp; Pin Plans</div>
                <div className="mt-1 text-2xl font-bold">
                  {(stats?.counts?.saved_calculations ?? 0) + (stats?.counts?.pin_configurations ?? 0)}
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {stats?.counts?.saved_components ?? 0} library components saved
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Quick Launch Tools */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {quickTools.map((t) => {
          const Icon = t.icon;
          return (
            <Link key={t.to} to={t.to}>
              <Card className="h-full hover:border-sky-500/50 transition-colors">
                <CardContent className="p-4 flex items-start gap-3">
                  <div className="rounded-lg bg-sky-500/15 p-2 text-sky-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{t.title}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{t.desc}</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* BOM Chart & Recent Activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-400" /> Aggregate BOM Lifecycle Risk
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {riskData.every((d) => d.count === 0) ? (
              <div className="flex h-full flex-col items-center justify-center text-xs text-muted-foreground">
                No BOM files analyzed yet.{" "}
                <Link to="/bom" className="mt-2 text-sky-400 hover:underline">
                  Upload a CSV/XLSX BOM &rarr;
                </Link>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={riskData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      border: "1px solid #334155",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {riskData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-sky-400" /> Recent Projects
            </CardTitle>
            <Link to="/projects" className="text-xs text-sky-400 hover:underline">
              Manage all
            </Link>
          </CardHeader>
          <CardContent>
            {!stats?.recent_projects?.length ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No projects yet. Create your first hardware project (e.g., Mini UPS, Solar Wall Light).
              </div>
            ) : (
              <div className="space-y-2.5">
                {stats.recent_projects.map((p: any) => (
                  <Link
                    key={p.id}
                    to="/projects"
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5 hover:bg-secondary/40"
                  >
                    <div>
                      <div className="text-sm font-medium">{p.name}</div>
                      <div className="text-[11px] text-muted-foreground">{p.category}</div>
                    </div>
                    <Badge tone={p.status === "active" ? "green" : "gray"}>{p.status}</Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
