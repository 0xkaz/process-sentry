import { t } from "i18next";
import { ProcessInfo } from "../types";

const knownProcesses: Record<string, string> = {
  kernel_task: "macOS kernel task. Core system process that manages CPU, memory, and hardware resources.",
  launchd: "System launcher and service manager. Starts other system processes at boot.",
  WindowServer: "Manages windows, displays, and compositing for the macOS graphical interface.",
  loginwindow: "Handles user login session and presents the login screen / menu bar.",
  Dock: "Manages the Dock, Mission Control, and app launch gestures.",
  Finder: "Default macOS file manager and desktop shell.",
  SystemUIServer: "Controls system menu bar extras and status icons.",
  configd: "Maintains system configuration state, network settings, and dynamic store.",
  mds: "Spotlight metadata server. Indexes files for system-wide search.",
  mdworker: "Spotlight metadata worker. Extracts indexable content from files.",
  coreaudiod: "Core audio daemon. Handles audio input/output routing.",
  coreauthd: "LocalAuthentication daemon. Handles Touch ID / password prompts.",
  cfprefsd: "Preferences daemon. Reads and writes user/system preference files.",
  distnoted: "Distributed notification server. Routes notifications between processes.",
  opendirectoryd: "Open Directory daemon. Handles user authentication and directory services.",
  securityd: "Security daemon. Manages keychain, certificates, and code signing verification.",
  taskgated: "Gatekeeper / code signature verification daemon.",
  sandboxd: "Enforces app sandbox policies and resource access restrictions.",
  blued: "Bluetooth daemon. Manages Bluetooth connections and devices.",
  wifi_agent: "Wi-Fi configuration and connectivity agent.",
 timed: "System time synchronization daemon.",
  powerd: "Power management daemon. Handles sleep, wake, and energy settings.",
  fontd: "Font registration and management daemon.",
  hidd: "Human Interface Device daemon. Processes input from keyboard, mouse, trackpad.",
  trustd: "Certificate trust evaluation daemon.",
  nsurlsessiond: "Manages background URL sessions and downloads for apps.",
  cloudd: "iCloud daemon. Syncs iCloud Drive and CloudKit data.",
  akd: "AuthKit daemon. Handles Apple ID authentication.",
  photoanalysisd: "Analyzes Photos library for faces, scenes, and object recognition.",
  bird: "iCloud Drive sync daemon.",
  suggestd: "Spotlight suggestions and Siri knowledge integration daemon.",
  siriinferenced: "Siri on-device inference daemon.",
  "com.apple.WebKit.WebContent":
    "WebKit web content process. Renders web pages for Safari and other apps.",
  "com.apple.Safari.WebKit.ExtensionHost":
    "Safari extension host process.",
  Safari: "Apple Safari web browser.",
  Chrome: "Google Chrome web browser.",
  "Google Chrome Helper": "Chrome helper/renderer process.",
  Firefox: "Mozilla Firefox web browser.",
  Code: "Visual Studio Code editor.",
  Cursor: "Cursor AI code editor (VS Code fork).",
  node: "Node.js JavaScript runtime process.",
  python: "Python interpreter process.",
  python3: "Python 3 interpreter process.",
  ruby: "Ruby interpreter process.",
  java: "Java virtual machine process.",
  docker: "Docker Desktop or Docker CLI process.",
  "Docker Desktop": "Docker Desktop application for running containers.",
  kubectl: "Kubernetes command-line tool.",
  ssh: "Secure Shell client for remote connections.",
  sshd: "OpenSSH server daemon for incoming remote connections.",
  curl: "Command-line HTTP client.",
  wget: "Command-line file download utility.",
  git: "Git version control command.",
  npm: "Node Package Manager CLI.",
  yarn: "Yarn package manager CLI.",
  pnpm: "pnpm package manager CLI.",
  cargo: "Rust package manager and build tool.",
  go: "Go compiler/runtime process.",
  ollama: "Ollama local LLM server.",
  tauri: "Tauri CLI or runtime process.",
};

export function describeProcess(p: ProcessInfo): string {
  const exact = knownProcesses[p.name];
  if (exact) return exact;

  // Heuristic fallback based on path/name patterns.
  const lowerName = p.name.toLowerCase();
  const lowerPath = p.path.toLowerCase();

  if (lowerPath.includes("/system/library/") || lowerPath.startsWith("/usr/sbin/")) {
    return t("processInfo.systemDaemon");
  }
  if (lowerPath.startsWith("/usr/bin/")) {
    return t("processInfo.unixUtility");
  }
  if (lowerPath.includes("/applications/")) {
    return t("processInfo.userApp");
  }
  if (lowerPath.includes("/contents/macos/")) {
    return t("processInfo.appBundle");
  }
  if (lowerPath.includes("/users/") && lowerPath.includes("/library/")) {
    return t("processInfo.userAgent");
  }
  if (lowerName.includes("helper") || lowerName.includes("agent")) {
    return t("processInfo.helperAgent");
  }
  if (p.connections.length > 0) {
    return t("processInfo.hasNetwork");
  }
  if (p.is_signed === false) {
    return t("processInfo.unsigned");
  }
  return t("processInfo.unknown");
}
