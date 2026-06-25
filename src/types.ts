export interface NetworkConnection {
  remote_ip: string;
  remote_port: number;
  status: string;
  protocol: string;
}

export interface ProcessInfo {
  pid: number;
  name: string;
  path: string;
  cmdline: string;
  cpu_percent: number;
  mem_mb: number;
  user: string;
  parent_pid: number | null;
  parent_name: string;
  connections: NetworkConnection[];
  is_signed: boolean | null;
  sign_authority: string | null;
  launch_agent_path: string | null;
}

export interface AnalysisResult {
  pid: number;
  name: string;
  risk_score: number;
  flags: string[];
  should_llm_check: boolean;
}

export interface LlmReport {
  risk_level: string;
  confidence: number;
  summary: string;
  evidence: string[];
  mitre_techniques: string[];
  recommended_action: string;
  explanation: string;
}

export interface ScanResult {
  timestamp: string;
  process: ProcessInfo;
  analysis: AnalysisResult;
  llm_report: LlmReport;
}

export type LlmProvider = "ollama" | "claude" | "mock";
export type Language = "en" | "ja" | "zh";

export interface OllamaModel {
  name: string;
  model: string;
  size: number;
}

export interface Settings {
  llm_provider: LlmProvider;
  ollama_url: string;
  ollama_model: string;
  claude_api_key: string | null;
  claude_model: string;
  scan_interval_seconds: number;
  notifications_enabled: boolean;
  scheduled_scans_enabled: boolean;
  language: Language;
  ignored_processes: string[];
}
