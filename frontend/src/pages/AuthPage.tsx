import React, { useState } from "react";
import { Cpu, FileText, Activity, Calculator, Zap } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button, Card, CardContent, CardHeader, CardTitle, Input, useToast } from "../components/ui";

export const AuthPage: React.FC = () => {
  const { login, register } = useAuth();
  const { toast } = useToast();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setBusy(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
        toast("Signed in to ElectroDesk", "success");
      } else {
        await register(email.trim(), fullName.trim(), password);
        toast("ElectroDesk workspace created", "success");
      }
    } catch (err: any) {
      const msg = err?.message || "Authentication failed";
      setErrorMsg(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <div className="grid w-full max-w-5xl gap-8 lg:grid-cols-2 items-center">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500 text-white shadow-lg">
              <Zap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">ElectroDesk</h1>
              <p className="text-xs text-muted-foreground">
                Your Intelligent Electronics Engineering Workspace
              </p>
            </div>
          </div>
          <h2 className="text-3xl font-bold tracking-tight leading-tight">
            Datasheet intelligence, PCB design math, MCU pin planning &amp; BOM risk analysis in one place.
          </h2>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            {[
              { icon: FileText, title: "AI Datasheet Reader", desc: "Page-cited extraction, OCR support & RAG Q&A" },
              { icon: Calculator, title: "Engineering & PCB Math", desc: "Deterministic IPC-2221, impedance & circuit tools" },
              { icon: Cpu, title: "MCU Pin Planner", desc: "ESP32, STM32, ATmega328P & RP2040 conflict engine" },
              { icon: Activity, title: "BOM Health & India Sourcing", desc: "NRND/EOL risk detection & distributor links" },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="rounded-xl border border-border bg-card p-3.5">
                  <Icon className="h-4 w-4 text-sky-400 mb-1.5" />
                  <div className="font-semibold">{f.title}</div>
                  <div className="text-muted-foreground mt-0.5">{f.desc}</div>
                </div>
              );
            })}
          </div>
        </div>

        <Card className="w-full max-w-md mx-auto">
          <CardHeader>
            <CardTitle>{mode === "login" ? "Sign in to your workspace" : "Create engineering account"}</CardTitle>
            <p className="text-xs text-muted-foreground">
              Private projects, datasheets, BOM reports, and calculations are isolated per account.
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "register" && (
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Full Name</label>
                  <Input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="mt-1"
                  />
                </div>
              )}
              <div>
                <label className="text-xs font-medium text-muted-foreground">Work or Personal Email</label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="engineer@company.in"
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Password</label>
                <Input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="mt-1"
                />
              </div>
              {errorMsg && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
                  {errorMsg}
                </div>
              )}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
              </Button>
            </form>
            <div className="mt-4 text-center text-xs text-muted-foreground">
              {mode === "login" ? "New to ElectroDesk?" : "Already have an account?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg("");
                  setMode(mode === "login" ? "register" : "login");
                }}
                className="font-medium text-sky-400 hover:underline"
              >
                {mode === "login" ? "Create an account" : "Sign in"}
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
