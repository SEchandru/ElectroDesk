import React, { useEffect, useState } from "react";
import { Save, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select, useToast } from "../components/ui";

export const SettingsPage: React.FC = () => {
  const { settings, refreshSettings, setThemeLocal } = useAuth();
  const { toast } = useToast();

  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [unitSystem, setUnitSystem] = useState<"SI" | "Imperial">("SI");
  const [currency, setCurrency] = useState("INR");
  const [llmProvider, setLlmProvider] = useState("auto");
  const [llmModel, setLlmModel] = useState("");
  const [llmApiKey, setLlmApiKey] = useState("");
  const [mouserKey, setMouserKey] = useState("");
  const [digikeyId, setDigikeyId] = useState("");
  const [digikeySecret, setDigikeySecret] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setTheme(settings.theme);
      setUnitSystem(settings.unit_system);
      setCurrency(settings.default_currency);
      setLlmProvider(settings.llm_provider);
      setLlmModel(settings.llm_model);
    }
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest("/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          theme,
          unit_system: unitSystem,
          default_currency: currency,
          llm_provider: llmProvider,
          llm_model: llmModel,
          llm_api_key: llmApiKey || undefined,
          mouser_api_key: mouserKey || undefined,
          digikey_client_id: digikeyId || undefined,
          digikey_client_secret: digikeySecret || undefined,
        }),
      });
      setThemeLocal(theme);
      setLlmApiKey("");
      setMouserKey("");
      setDigikeyId("");
      setDigikeySecret("");
      await refreshSettings();
      toast("Workspace settings saved securely", "success");
    } catch (err: any) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings &amp; Integrations</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Configure workspace theme, SI engineering units, AI provider credentials, and authorized distributor APIs.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Workspace Preferences</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs text-muted-foreground">Theme</label>
              <Select value={theme} onChange={(e) => setTheme(e.target.value as "dark" | "light")} className="mt-1">
                <option value="dark">Dark (Default)</option>
                <option value="light">Light</option>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Default Unit System</label>
              <Select value={unitSystem} onChange={(e) => setUnitSystem(e.target.value as "SI" | "Imperial")} className="mt-1">
                <option value="SI">SI Units (Default)</option>
                <option value="Imperial">Imperial (mil / inch)</option>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Default Pricing Currency</label>
              <Select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1">
                <option value="INR">INR (India Primary)</option>
                <option value="USD">USD (International)</option>
                <option value="EUR">EUR</option>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">AI / LLM Provider Abstraction</CardTitle>
              <Badge tone={settings?.llm_api_key_configured ? "green" : "gray"}>
                {settings?.llm_api_key_configured ? "LLM Key Configured" : "Offline RAG Mode"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs text-muted-foreground">Provider</label>
              <Select value={llmProvider} onChange={(e) => setLlmProvider(e.target.value)} className="mt-1">
                <option value="auto">Auto-detect</option>
                <option value="openai">OpenAI</option>
                <option value="gemini">Google Gemini</option>
                <option value="anthropic">Anthropic Claude</option>
                <option value="none">Deterministic Offline Only</option>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Model Override (Optional)</label>
              <Input
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                placeholder="e.g. gpt-4o-mini or gemini-2.0-flash"
                className="mt-1"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground">
                API Key (encrypted at rest; leave blank to keep existing {settings?.llm_api_key_masked || "none"})
              </label>
              <Input
                type="password"
                value={llmApiKey}
                onChange={(e) => setLlmApiKey(e.target.value)}
                placeholder="Paste new OpenAI / Gemini / Anthropic API key"
                className="mt-1"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Authorized Distributor APIs (India Stock &amp; Lead Time)</CardTitle>
              <ShieldCheck className="h-4 w-4 text-sky-400" />
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Mouser Search API Key</span>
                <Badge tone={settings?.mouser_configured ? "green" : "gray"}>
                  {settings?.mouser_configured ? `Configured (${settings.mouser_masked || "env"})` : "Not configured"}
                </Badge>
              </div>
              <Input
                type="password"
                value={mouserKey}
                onChange={(e) => setMouserKey(e.target.value)}
                placeholder="Leave blank to keep current Mouser API key"
                className="mt-1"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>DigiKey Client ID</span>
                <Badge tone={settings?.digikey_configured ? "green" : "gray"}>
                  {settings?.digikey_configured ? "Configured" : "Not configured"}
                </Badge>
              </div>
              <Input
                type="password"
                value={digikeyId}
                onChange={(e) => setDigikeyId(e.target.value)}
                placeholder="DigiKey OAuth2 Client ID"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">DigiKey Client Secret</label>
              <Input
                type="password"
                value={digikeySecret}
                onChange={(e) => setDigikeySecret(e.target.value)}
                placeholder="DigiKey OAuth2 Client Secret"
                className="mt-1"
              />
            </div>
          </CardContent>
        </Card>

        <Button type="submit" disabled={saving}>
          <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Settings"}
        </Button>
      </form>
    </div>
  );
};
