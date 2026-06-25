import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  FileCode2,
  FolderOpen,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  Network,
  Parentheses,
  RefreshCw,
  ScanLine,
  Settings,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { describeProcess } from "./lib/process-info";
import { explainFlag } from "./lib/flag-explanations";
import { invoke } from "@tauri-apps/api/core";
import { useScanResult } from "./hooks/useScanResult";
import AnalysisHelpDialog from "./components/AnalysisHelpDialog";
import KillConfirmDialog from "./components/KillConfirmDialog";
import ProcessTable from "./components/ProcessTable";
import RiskBadge from "./components/RiskBadge";
import SettingsModal from "./components/SettingsModal";

export default function App() {
  const { t } = useTranslation();
  const {
    processes,
    results,
    selectedPid,
    selectedResult,
    selectedProcess,
    loading,
    isAnalyzing,
    isNew,
    hasScanned,
    setSelectedPid,
    refreshProcesses,
    runScan,
    analyzeOne,
  } = useScanResult();

  const [settingsOpen, setSettingsOpen] = useState(false);

  const avgRisk =
    results.length > 0
      ? results.reduce((acc, r) => acc + r.analysis.risk_score, 0) / results.length
      : 0;

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <header className="flex items-center justify-between border-b px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold leading-none tracking-tight">
              {t("app.title")}
            </h1>
            <span className="text-xs text-muted-foreground">{t("app.subtitle")}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <ScanStatus hasScanned={hasScanned} loading={loading} resultCount={results.length} />

          <Tooltip>
            <TooltipTrigger>
              <Card className="hidden cursor-help border-0 shadow-none sm:block">
                <CardContent className="flex items-center gap-2 py-1.5 pr-4 pl-2">
                  <Cpu className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">{t("status.avgRisk")}</span>
                  <span className="font-mono text-sm font-medium">
                    {hasScanned ? `${(avgRisk * 100).toFixed(0)}%` : "—"}
                  </span>
                </CardContent>
              </Card>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {hasScanned
                ? t("status.avgRiskTooltip.scanned")
                : t("status.avgRiskTooltip.notScanned")}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button variant="outline" size="icon" disabled={loading}>
                  <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
                </Button>
              }
              onClick={refreshProcesses}
            />
            <TooltipContent>{t("actions.refresh")}</TooltipContent>
          </Tooltip>

          <Button onClick={runScan} disabled={loading} className="gap-2">
            <ScanLine className="h-4 w-4" />
            {loading ? t("actions.scanning") : t("actions.scan")}
          </Button>

          <AnalysisHelpDialog />

          <Tooltip>
            <TooltipTrigger
              render={
                <Button variant="outline" size="icon">
                  <Settings className="h-4 w-4" />
                </Button>
              }
              onClick={() => setSettingsOpen(true)}
            />
            <TooltipContent>{t("actions.settings")}</TooltipContent>
          </Tooltip>
        </div>
      </header>

      <main className="flex flex-1 gap-4 overflow-hidden p-4">
        <Card className="flex w-2/3 flex-col">
          <CardContent className="flex-1 overflow-hidden p-4">
            <ProcessTable
              processes={processes}
              selectedPid={selectedPid}
              loading={loading}
              isNew={isNew}
              onSelect={setSelectedPid}
              onScan={runScan}
            />
          </CardContent>
        </Card>

        <div className="flex w-1/3 flex-col">
          <Card className="flex flex-1 flex-col overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between gap-2 px-5 pb-3 pt-5">
              <div className="flex items-center gap-2">
                <LayoutDashboard className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-sm font-medium">{t("details.title")}</CardTitle>
              </div>
              {selectedPid !== null && (
                <span className="font-mono text-xs text-muted-foreground">
                  PID: {selectedPid}
                </span>
              )}
            </CardHeader>
            <CardContent className="flex-1 overflow-hidden p-5 pt-2">
              <ScrollArea className="h-full pr-3">
                {isAnalyzing(selectedPid) ? (
                  <AnalyzingView />
                ) : selectedResult ? (
                  <DetailsView result={selectedResult} onKill={refreshProcesses} />
                ) : selectedProcess ? (
                  <ProcessPreview
                    process={selectedProcess}
                    onAnalyze={() => analyzeOne(selectedProcess.pid)}
                    loading={loading}
                    onKill={refreshProcesses}
                  />
                ) : (
                  <UnselectedState
                    hasScanned={hasScanned}
                    results={results}
                    loading={loading}
                    onSelect={setSelectedPid}
                    onScan={runScan}
                  />
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </div>
      </main>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

function ScanStatus({
  hasScanned,
  loading,
  resultCount,
}: {
  hasScanned: boolean;
  loading: boolean;
  resultCount: number;
}) {
  const { t } = useTranslation();
  if (loading && !hasScanned) {
    return (
      <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        {t("status.firstScan")}
      </div>
    );
  }
  if (!hasScanned) {
    return (
      <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
        <span className="h-2 w-2 rounded-full bg-amber-500" />
        {t("status.notScanned")}
      </div>
    );
  }
  return (
    <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
      <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
      {t("status.flagged", { count: resultCount })}
    </div>
  );
}

function DetailsView({
  result,
  onKill,
}: {
  result: import("./types").ScanResult;
  onKill?: () => void;
}) {
  const { t } = useTranslation();
  const p = result.process;
  const llmReviewed = result.analysis.should_llm_check;

  return (
    <div className="space-y-5 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-base font-semibold">{p.name}</span>
        <div className="flex shrink-0 items-center gap-2">
          {llmReviewed ? (
            <Badge variant="secondary" className="text-xs font-normal">
              {t("analysisSource.llmReviewed")}
            </Badge>
          ) : (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Badge variant="outline" className="cursor-help text-xs font-normal">
                    {t("analysisSource.heuristicOnly")}
                  </Badge>
                }
              />
              <TooltipContent className="max-w-xs">
                {t("analysisSource.heuristicOnlyTooltip")}
              </TooltipContent>
            </Tooltip>
          )}
          <RiskBadge level={result.llm_report.risk_level} score={result.analysis.risk_score} />
        </div>
      </div>

      <ProcessActions process={p} result={result} onKill={onKill} />

      <Separator />

      <InfoGrid
        items={[
          { label: t("details.fields.pid"), value: p.pid.toString(), mono: true },
          { label: t("details.fields.cpu"), value: `${p.cpu_percent.toFixed(1)}%` },
          { label: t("details.fields.memory"), value: `${p.mem_mb} MB` },
          { label: t("details.fields.user"), value: p.user || "—" },
          {
            label: t("details.fields.parent"),
            value: p.parent_pid
              ? `${p.parent_name} (${p.parent_pid})`
              : "—",
          },
        ]}
      />

      <DetailSection icon={<FolderOpen className="h-3.5 w-3.5" />} label={t("details.fields.executablePath")}>
        <p className="break-all font-mono text-xs">{p.path || "—"}</p>
      </DetailSection>

      <DetailSection icon={<FileCode2 className="h-3.5 w-3.5" />} label={t("details.fields.commandLine")}>
        <p className="break-all font-mono text-xs">{p.cmdline || "—"}</p>
      </DetailSection>

      <DetailSection icon={<HelpCircle className="h-3.5 w-3.5" />} label={t("details.fields.about")}>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {describeProcess(p)}
        </p>
      </DetailSection>

      <DetailSection icon={<CheckCircle2 className="h-3.5 w-3.5" />} label={t("details.fields.codeSignature")}>
        <p className="text-xs">
          {p.is_signed === true
            ? t("processTable.signature.signed")
            : p.is_signed === false
              ? t("processTable.signature.unsigned")
              : t("processTable.signature.unknown")}
          {p.sign_authority && (
            <span className="text-muted-foreground"> — {p.sign_authority}</span>
          )}
        </p>
      </DetailSection>

      {p.launch_agent_path && (
        <DetailSection icon={<Parentheses className="h-3.5 w-3.5" />} label={t("details.fields.launchAgent")}>
          <p className="break-all font-mono text-xs">{p.launch_agent_path}</p>
        </DetailSection>
      )}

      <DetailSection icon={<Network className="h-3.5 w-3.5" />} label={t("details.fields.networkConnections")}>
        {p.connections.length > 0 ? (
          <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
            {p.connections.map((c, i) => (
              <li key={i}>
                {c.remote_ip}:{c.remote_port} <span className="text-xs">({c.status})</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">{t("details.fields.noConnections")}</p>
        )}
      </DetailSection>

      <Separator />

      <div>
        <span className="text-xs font-medium text-muted-foreground">{t("details.fields.heuristicFlags")}</span>
        {result.analysis.flags.length > 0 ? (
          <ul className="mt-1 space-y-2 text-xs">
            {result.analysis.flags.map((f, i) => {
              const explanation = explainFlag(f);
              return (
                <li key={i} className="rounded-md bg-muted p-2">
                  <p className="font-medium text-foreground">{f}</p>
                  {explanation && (
                    <p className="mt-0.5 text-muted-foreground">{explanation}</p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">{t("details.fields.none")}</p>
        )}
      </div>

      <div>
        <span className="text-xs font-medium text-muted-foreground">{t("details.fields.llmReport")}</span>
        <p className="mt-1 text-sm text-foreground">{result.llm_report.summary}</p>
        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
          {result.llm_report.explanation}
        </p>
      </div>
    </div>
  );
}

function ProcessActions({
  process,
  result,
  onKill,
}: {
  process: import("./types").ProcessInfo;
  result?: import("./types").ScanResult;
  onKill?: () => void;
}) {
  const { t } = useTranslation();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleOpenFinder = async () => {
    if (!process.path) return;
    try {
      await invoke("open_process_in_finder", { path: process.path });
    } catch (e) {
      console.error("failed to open Finder", e);
    }
  };

  const handleCopyDetails = async () => {
    const lines = [
      `Name: ${process.name}`,
      `PID: ${process.pid}`,
      `Path: ${process.path || "—"}`,
      `Command: ${process.cmdline || "—"}`,
      `User: ${process.user}`,
      `CPU: ${process.cpu_percent.toFixed(1)}%`,
      `Memory: ${process.mem_mb} MB`,
      `Signed: ${process.is_signed === true ? "yes" : process.is_signed === false ? "no" : "unknown"}`,
      `Authority: ${process.sign_authority || "—"}`,
    ];
    if (result) {
      lines.push(
        `Risk score: ${result.analysis.risk_score.toFixed(2)}`,
        `Risk level: ${result.llm_report.risk_level}`,
        `Summary: ${result.llm_report.summary}`,
        `Explanation: ${result.llm_report.explanation}`
      );
    }
    await navigator.clipboard.writeText(lines.join("\n"));
    alert(t("actions.copied"));
  };

  const handleKill = async () => {
    try {
      await invoke("kill_process", {
        pid: process.pid,
        name: process.name,
        path: process.path,
      });
      setConfirmOpen(false);
      onKill?.();
      alert(t("actions.killSuccess", { name: process.name, pid: process.pid }));
    } catch (e) {
      console.error("failed to kill process", e);
      const message = e instanceof Error ? e.message : String(e);
      alert(message ? `${t("actions.killFailed")}: ${message}` : t("actions.killFailed"));
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {process.path && (
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handleOpenFinder}>
            <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
            {t("actions.openInFinder")}
          </Button>
        )}
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handleCopyDetails}>
          <Copy className="mr-1.5 h-3.5 w-3.5" />
          {t("actions.copyDetails")}
        </Button>
        <Button
          variant="destructive"
          size="sm"
          className="h-8 gap-1.5 text-xs font-semibold"
          onClick={() => setConfirmOpen(true)}
        >
          <XCircle className="h-3.5 w-3.5" />
          {t("actions.killProcess")}
        </Button>
      </div>
      <KillConfirmDialog
        open={confirmOpen}
        name={process.name}
        pid={process.pid}
        onConfirm={handleKill}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}

function ProcessPreview({
  process,
  onAnalyze,
  loading,
  onKill,
}: {
  process: import("./types").ProcessInfo;
  onAnalyze: () => void;
  loading: boolean;
  onKill?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-5 text-sm">
      <div className="text-base font-semibold">{process.name}</div>
      <ProcessActions process={process} onKill={onKill} />
      <InfoGrid
        items={[
          { label: t("details.fields.pid"), value: process.pid.toString(), mono: true },
          { label: t("details.fields.cpu"), value: `${process.cpu_percent.toFixed(1)}%` },
          { label: t("details.fields.memory"), value: `${process.mem_mb} MB` },
          {
            label: t("details.fields.parent"),
            value: process.parent_pid
              ? `${process.parent_name} (${process.parent_pid})`
              : "—",
          },
        ]}
      />
      <DetailSection icon={<FolderOpen className="h-3.5 w-3.5" />} label={t("details.fields.executablePath")}>
        <p className="break-all font-mono text-xs">{process.path || "—"}</p>
      </DetailSection>
      <DetailSection icon={<FileCode2 className="h-3.5 w-3.5" />} label={t("details.fields.commandLine")}>
        <p className="break-all font-mono text-xs">{process.cmdline || "—"}</p>
      </DetailSection>
      <DetailSection icon={<HelpCircle className="h-3.5 w-3.5" />} label={t("details.fields.about")}>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {describeProcess(process)}
        </p>
      </DetailSection>
      <div className="rounded-md border border-dashed p-3">
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("details.previewNote")}
        </p>
      </div>
      <Button onClick={onAnalyze} disabled={loading} className="gap-2">
        <ScanLine className="h-4 w-4" />
        {t("actions.analyze")}
      </Button>
    </div>
  );
}

function AnalyzingView() {
  const { t } = useTranslation();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 py-8 text-center text-muted-foreground">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{t("details.analyzingTitle")}</p>
        <p className="max-w-xs text-xs">{t("details.analyzingHint")}</p>
      </div>
    </div>
  );
}

function InfoGrid({
  items,
}: {
  items: { label: string; value: string; mono?: boolean }[];
}) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-muted-foreground">
      {items.map((item) => (
        <div key={item.label} className="contents">
          <span className="flex items-center gap-1.5 text-xs">{item.label}</span>
          <span
            className={`text-right text-foreground ${item.mono ? "font-mono" : ""}`}
          >
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function DetailSection({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icon}
        {label}
      </span>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function UnselectedState({
  hasScanned,
  results,
  loading,
  onSelect,
  onScan,
}: {
  hasScanned: boolean;
  results: import("./types").ScanResult[];
  loading?: boolean;
  onSelect: (pid: number) => void;
  onScan?: () => void;
}) {
  const { t } = useTranslation();
  const sorted = [...results].sort(
    (a, b) => riskOrder(a.llm_report.risk_level) - riskOrder(b.llm_report.risk_level)
  );

  if (loading && results.length === 0) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (!hasScanned) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center text-muted-foreground">
        <Clock className="h-8 w-8 opacity-50" />
        <p className="text-sm">{t("alerts.empty.notScanned")}</p>
        {onScan && (
          <Button onClick={onScan} size="sm" className="gap-2">
            <AlertTriangle className="h-4 w-4" />
            {t("actions.scanNow")}
          </Button>
        )}
      </div>
    );
  }

  if (sorted.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center text-muted-foreground">
        <ShieldCheck className="h-8 w-8 text-green-500" />
        <p className="text-sm font-medium text-foreground">{t("alerts.empty.noSuspicious")}</p>
        <p className="text-xs">{t("alerts.empty.subtitle")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-medium">
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          {t("alerts.title")}
        </span>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      </div>
      <ul className="space-y-2">
        {sorted.map((r) => (
          <li
            key={r.process.pid}
            onClick={() => onSelect(r.process.pid)}
            className="cursor-pointer rounded-lg border p-4 transition-colors hover:bg-accent"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{r.process.name}</span>
              <RiskBadge level={r.llm_report.risk_level} score={r.analysis.risk_score} />
            </div>
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {r.llm_report.summary}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function riskOrder(level: string): number {
  switch (level.toLowerCase()) {
    case "critical":
      return 0;
    case "high":
      return 1;
    case "medium":
      return 2;
    case "low":
      return 3;
    case "safe":
      return 4;
    default:
      return 5;
  }
}


