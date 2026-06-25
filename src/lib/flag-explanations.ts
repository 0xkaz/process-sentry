import i18next from "i18next";

const FLAG_PREFIXES = [
  "suspicious execution path",
  "code signature missing",
  "masquerading as Apple process",
  "abnormal CPU usage",
  "abnormal memory usage",
  "suspicious remote port",
  "registered as LaunchAgent",
  "process has no executable path",
  "known malicious remote host",
];

export function explainFlag(flag: string): string | null {
  const key = FLAG_PREFIXES.find((prefix) => flag.startsWith(prefix));
  if (!key) return null;
  return i18next.t(`flagExplanations.${key}`, { defaultValue: "" }) || null;
}

export function baseFlagType(flag: string): string | null {
  return FLAG_PREFIXES.find((prefix) => flag.startsWith(prefix)) || null;
}
