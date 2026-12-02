import React, { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Bot,
  Bookmark,
  Calculator,
  Cpu,
  FileText,
  FolderKanban,
  GitCompare,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { GlobalAssistantDrawer } from "./GlobalAssistantDrawer";
import { Button, Input } from "./ui";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/datasheets", label: "AI Datasheet Reader", icon: FileText },
  { to: "/calculators", label: "Electronics Calculator", icon: Calculator },
  { to: "/pcb", label: "PCB Design Assistant", icon: Layers },
  { to: "/components", label: "Component Finder", icon: Search },
  { to: "/replacements", label: "IC Replacement Finder", icon: GitCompare },
  { to: "/mcu-planner", label: "MCU Pin Planner", icon: Cpu },
  { to: "/bom", label: "BOM Health Analyzer", icon: Activity },
  { to: "/projects", label: "My Projects", icon: FolderKanban },
  { to: "/saved-components", label: "Saved Components", icon: Bookmark },
  { to: "/settings", label: "Settings", icon: Settings },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, theme, setThemeLocal } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickQuery.trim()) {
      navigate(`/components?q=${encodeURIComponent(quickQuery.trim())}`);
    }
  };

  const currentModule =
    NAV_ITEMS.find((n) => n.to === location.pathname)?.label || "Workspace";

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-card transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500 text-white shadow-sm">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight">ElectroDesk</div>
              <div className="text-[10px] text-muted-foreground leading-tight">
                Electronics Engineering Workspace
              </div>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1 text-muted-foreground hover:bg-secondary lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-sky-500/15 text-sky-400 border border-sky-500/30"
                      : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground border border-transparent"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-border p-3 space-y-2">
          <div className="flex items-center justify-between px-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">{user?.full_name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
            </div>
            <button
              onClick={logout}
              title="Sign Out"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-card/85 backdrop-blur-md px-4 py-2.5">
          <div className="flex items-center gap-2.5 flex-1 max-w-xl">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <form onSubmit={handleQuickSearch} className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search components, MPNs (e.g. ESP32-WROOM-32, AMS1117-3.3, IRLZ44N)..."
                className="pl-8 h-9 text-xs bg-background/80"
              />
            </form>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setThemeLocal(theme === "dark" ? "light" : "dark")}
              title="Toggle Theme"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </Button>
            <Button size="sm" onClick={() => setAssistantOpen(true)}>
              <Bot className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Assistant</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      <GlobalAssistantDrawer
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        contextModule={currentModule}
      />
    </div>
  );
};
