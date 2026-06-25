import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import i18n, { isLanguage } from "../i18n";
import { ProcessInfo, ScanResult, Settings } from "../types";

export function useScanResult() {
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [results, setResults] = useState<ScanResult[]>([]);
  const [selectedPid, setSelectedPid] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [analyzingPids, setAnalyzingPids] = useState<Set<number>>(new Set());
  const [hasScanned, setHasScanned] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [previousPids, setPreviousPids] = useState<Set<number>>(new Set());

  const loadSettings = useCallback(async () => {
    try {
      const s = await invoke<Settings>("load_app_settings");
      setSettings(s);
      if (isLanguage(s.language)) {
        i18n.changeLanguage(s.language);
      }
    } catch (e) {
      console.error("failed to load settings", e);
    }
  }, []);

  const loadPreviousScan = useCallback(async () => {
    try {
      const pids = await invoke<number[]>("load_previous_scan_pids_command");
      setPreviousPids(new Set(pids));
    } catch (e) {
      console.error("failed to load previous scan", e);
    }
  }, []);

  const refreshProcesses = useCallback(async () => {
    try {
      const list = await invoke<ProcessInfo[]>("list_processes");
      setProcesses(list);
    } catch (e) {
      console.error("failed to list processes", e);
    }
  }, []);

  const isIgnored = useCallback(
    (name: string) =>
      settings?.ignored_processes.some((pattern) =>
        name.toLowerCase().includes(pattern.toLowerCase())
      ) ?? false,
    [settings]
  );

  const runScan = useCallback(async () => {
    setLoading(true);
    try {
      const scan = await invoke<ScanResult[]>("scan_processes");
      setResults(scan.filter((r) => !isIgnored(r.process.name)));
      setHasScanned(true);
      await loadPreviousScan();
    } catch (e) {
      console.error("failed to scan processes", e);
    } finally {
      setLoading(false);
    }
  }, [isIgnored, loadPreviousScan]);

  const analyzeOne = useCallback(
    async (pid: number) => {
      setAnalyzingPids((prev) => new Set(prev).add(pid));
      try {
        const result = await invoke<ScanResult>("analyze_process", { pid });
        if (isIgnored(result.process.name)) return;
        setResults((prev) => {
          const filtered = prev.filter((r) => r.process.pid !== pid);
          return [result, ...filtered];
        });
        setHasScanned(true);
        setSelectedPid(pid);
      } catch (e) {
        console.error("failed to analyze process", e);
      } finally {
        setAnalyzingPids((prev) => {
          const next = new Set(prev);
          next.delete(pid);
          return next;
        });
      }
    },
    [isIgnored]
  );

  useEffect(() => {
    loadSettings();
    loadPreviousScan();
    refreshProcesses();

    const unlisten = listen<{ results: ScanResult[] }>("scan:completed", (event) => {
      setResults((prev) => {
        const merged = new Map<number, ScanResult>();
        for (const r of prev) merged.set(r.process.pid, r);
        for (const r of event.payload.results) {
          if (!isIgnored(r.process.name)) {
            merged.set(r.process.pid, r);
          }
        }
        return Array.from(merged.values());
      });
      setHasScanned(true);
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [loadSettings, refreshProcesses]);

  const filteredProcesses = processes.filter((p) => !isIgnored(p.name));
  const selectedResult = results.find((r) => r.process.pid === selectedPid);
  const selectedProcess = filteredProcesses.find((p) => p.pid === selectedPid);

  const isAnalyzing = useCallback(
    (pid: number | null) => pid !== null && analyzingPids.has(pid),
    [analyzingPids]
  );

  const isNew = useCallback(
    (pid: number) => hasScanned && !previousPids.has(pid),
    [hasScanned, previousPids]
  );

  return {
    processes: filteredProcesses,
    results,
    selectedPid,
    selectedResult,
    selectedProcess,
    loading,
    analyzingPids,
    isAnalyzing,
    isNew,
    hasScanned,
    settings,
    setSelectedPid,
    refreshProcesses,
    runScan,
    analyzeOne,
  };
}
