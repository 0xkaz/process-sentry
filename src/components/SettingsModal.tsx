import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { RefreshCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import i18n, { isLanguage } from "../i18n";
import { OllamaModel, Settings } from "../types";

function isSmallModel(model: string): boolean {
  const name = model.toLowerCase();
  return name.includes("270m") || name.includes("0.5b") || name.includes(":0.5") || name.includes("smollm");
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function SettingsModal({ open, onClose }: Props) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saved, setSaved] = useState(false);
  const [ollamaModels, setOllamaModels] = useState<OllamaModel[]>([]);
  const [ollamaError, setOllamaError] = useState<string | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [version, setVersion] = useState<string>("");
  const [ignoredInput, setIgnoredInput] = useState("");

  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => setVersion(""));
  }, []);

  const fetchOllamaModels = async (url: string) => {
    setLoadingModels(true);
    setOllamaError(null);
    try {
      const models = await invoke<OllamaModel[]>("list_ollama_models_command", { baseUrl: url });
      setOllamaModels(models);
    } catch (e) {
      console.error("failed to list Ollama models", e);
      setOllamaModels([]);
      setOllamaError(t("settings.ollamaUnavailable"));
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    if (open) {
      invoke<Settings>("load_app_settings")
        .then((s) => {
          setSettings(s);
          if (s.llm_provider === "ollama") {
            fetchOllamaModels(s.ollama_url);
          }
        })
        .catch((e) => console.error("failed to load settings", e));
    }
  }, [open]);

  if (!settings) {
    return (
      <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("settings.title")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t("settings.loading")}</p>
        </DialogContent>
      </Dialog>
    );
  }

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((s) => (s ? { ...s, [key]: value } : s));
    setSaved(false);
  };

  const updateLanguage = (value: string | null) => {
    if (value && isLanguage(value)) {
      update("language", value);
      i18n.changeLanguage(value);
    }
  };

  const handleSave = async () => {
    try {
      await invoke("save_app_settings", { settings });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      onClose();
    } catch (e) {
      console.error("failed to save settings", e);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("settings.title")}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 overflow-y-auto py-4 pr-1">
          <div className="grid gap-2">
            <Label htmlFor="language">{t("settings.language")}</Label>
            <Select value={settings.language} onValueChange={updateLanguage}>
              <SelectTrigger id="language">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="ja">日本語</SelectItem>
                <SelectItem value="zh">中文</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="provider">{t("settings.provider")}</Label>
            <Select
              value={settings.llm_provider}
              onValueChange={(v) => update("llm_provider", v as Settings["llm_provider"])}
            >
              <SelectTrigger id="provider">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ollama">{t("settings.providers.ollama")}</SelectItem>
                <SelectItem value="claude">{t("settings.providers.claude")}</SelectItem>
                <SelectItem value="mock">{t("settings.providers.mock")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {settings.llm_provider === "ollama" && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="ollama-url">{t("settings.ollamaUrl")}</Label>
                <Input
                  id="ollama-url"
                  value={settings.ollama_url}
                  onChange={(e) => update("ollama_url", e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="ollama-model">{t("settings.ollamaModel")}</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 gap-1 px-2 text-xs"
                    onClick={() => fetchOllamaModels(settings.ollama_url)}
                    disabled={loadingModels}
                  >
                    <RefreshCw className={cn("h-3 w-3", loadingModels && "animate-spin")} />
                    {t("actions.refresh")}
                  </Button>
                </div>
                {ollamaModels.length > 0 ? (
                  <Select
                    value={settings.ollama_model}
                    onValueChange={(v) => v && update("ollama_model", v)}
                  >
                    <SelectTrigger id="ollama-model">
                      <SelectValue placeholder={t("settings.selectModel")} />
                    </SelectTrigger>
                    <SelectContent>
                      {ollamaModels.map((m) => (
                        <SelectItem key={m.name} value={m.name}>
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="ollama-model"
                    value={settings.ollama_model}
                    onChange={(e) => update("ollama_model", e.target.value)}
                    placeholder="e.g. qwen2.5:1.5b, gemma3:270m"
                  />
                )}
                {ollamaError && (
                  <p className="text-xs text-amber-500">{ollamaError}</p>
                )}
                {isSmallModel(settings.ollama_model) && (
                  <div className="flex items-start gap-2 rounded-md bg-amber-500/10 p-2 text-xs text-amber-600">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{t("settings.smallModelWarning")}</span>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">{t("settings.ollamaHint")}</p>
              </div>
            </>
          )}

          {settings.llm_provider === "claude" && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="claude-key">{t("settings.claudeKey")}</Label>
                <Input
                  id="claude-key"
                  type="password"
                  value={settings.claude_api_key ?? ""}
                  onChange={(e) => update("claude_api_key", e.target.value || null)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="claude-model">{t("settings.claudeModel")}</Label>
                <Input
                  id="claude-model"
                  value={settings.claude_model}
                  onChange={(e) => update("claude_model", e.target.value)}
                />
              </div>
            </>
          )}

          <div className="flex items-center gap-2">
            <Checkbox
              id="scheduled-scans"
              checked={settings.scheduled_scans_enabled}
              onCheckedChange={(v) => update("scheduled_scans_enabled", Boolean(v))}
            />
            <Label htmlFor="scheduled-scans" className="font-normal">
              {t("settings.scheduledScans")}
            </Label>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="scan-interval">{t("settings.scanInterval")}</Label>
            <Input
              id="scan-interval"
              type="number"
              min={10}
              value={settings.scan_interval_seconds}
              onChange={(e) =>
                update("scan_interval_seconds", Math.max(10, Number(e.target.value)))
              }
            />
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="notifications"
              checked={settings.notifications_enabled}
              onCheckedChange={(v) => update("notifications_enabled", Boolean(v))}
            />
            <Label htmlFor="notifications" className="font-normal">
              {t("settings.notifications")}
            </Label>
          </div>

          <div className="grid gap-2 pt-2">
            <Label>{t("settings.ignoredProcesses")}</Label>
            <p className="text-xs text-muted-foreground">{t("settings.ignoredProcessesHint")}</p>
            <div className="flex gap-2">
              <Input
                value={ignoredInput}
                onChange={(e) => setIgnoredInput(e.target.value)}
                placeholder="e.g. Google Chrome Helper"
                className="flex-1"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const trimmed = ignoredInput.trim();
                  if (!trimmed) return;
                  if (settings.ignored_processes.includes(trimmed)) return;
                  update("ignored_processes", [...settings.ignored_processes, trimmed]);
                  setIgnoredInput("");
                }}
              >
                {t("settings.addIgnored")}
              </Button>
            </div>
            {settings.ignored_processes.length > 0 ? (
              <ul className="max-h-32 space-y-1 overflow-y-auto rounded-md border p-2 text-xs">
                {settings.ignored_processes.map((name) => (
                  <li key={name} className="flex items-center justify-between gap-2">
                    <span className="truncate">{name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 shrink-0"
                      onClick={() =>
                        update(
                          "ignored_processes",
                          settings.ignored_processes.filter((n) => n !== name)
                        )
                      }
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">{t("settings.noIgnored")}</p>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <div className="flex w-full items-center justify-between">
            <div className="flex flex-col gap-0.5">
              <span className="min-h-[1.25rem] text-sm text-green-500">
                {saved ? t("settings.saved") : ""}
              </span>
              {version && (
                <span className="text-xs text-muted-foreground">
                  {t("settings.version")}: {version}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose}>
                {t("actions.close")}
              </Button>
              <Button onClick={handleSave}>{t("actions.save")}</Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
