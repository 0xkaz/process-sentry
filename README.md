# Process Sentry for macOS

> **Experimental / proof-of-concept project**
>
> Process Sentry is a learning and experimentation project. Its detection capabilities are intentionally limited, heuristic-based, and may produce both false positives and false negatives. It is **not a replacement for professional security software** such as EDR, antivirus, or malware analysis tools. Use it as a starting point for manual investigation, not as a definitive verdict system.

An experimental macOS app for researching whether **local LLMs can help detect suspicious processes**. Built with **Tauri 2**, **Rust**, and **React**. It collects real process data on macOS, applies lightweight heuristic pre-filtering, and asks a local **Ollama** LLM (or optional Claude API) to produce structured risk reports. The goal is to explore how far a small local model can go as a triage assistant, not to ship a production security product.

**Positioning:** This repository is an experiment in using LLMs for malware-check triage. Process Sentry is not a final malware verdict tool, EDR, or antivirus replacement. It helps you decide which processes to look at first; always combine its output with your own judgment and, when needed, a dedicated security product. No detection mechanism here guarantees identification of real malware.

## Features

- Real-time process list (PID, path, CPU, memory, code signature, network connections, LaunchAgent)
- Heuristic risk scoring based on execution path, signature, resource usage, remote ports, and LaunchAgent registration
- Local LLM analysis via Ollama (`http://localhost:11434`) with structured JSON reports
- Optional Claude API integration
- Mock LLM provider for smoke testing without a local model
- macOS native notifications for high-risk processes
- Dark-mode React UI with process table, alert panel, details view, and settings

## Screenshot

![Process Sentry main window](screenshot.png)

## Icon note

The custom icon is applied to the bundled `.app` (`make build`). `make dev` runs the raw Rust binary directly, so the Dock may show a generic executable icon during development. To see the custom icon, launch the built app from `src-tauri/target/release/bundle/macos/Process Sentry.app`. If the old icon still appears, clear the macOS icon cache:

```bash
sudo rm -rf /Library/Caches/com.apple.iconservices.store
sudo find /private/var/folders -name com.apple.dock.iconcache -delete
killall Dock Finder
```

## Architecture

```
React + Vite frontend
        │ Tauri IPC
        ▼
Rust backend
  ├── process_collector   sysinfo + codesign + lsof
  ├── analyzer            heuristic scoring
  ├── llm_client          Ollama / Claude API
  ├── scanner             scan loop
  └── notification        macOS notifications
```

## Requirements

- macOS (tested on Apple Silicon)
- Node.js 18+
- Rust 1.70+
- Ollama (for local LLM reports)

## Setup

```bash
# Install dependencies
make install

# Optional: pull a small local model (lightweight options)
ollama pull qwen2.5:1.5b   # fast, good Japanese support
ollama pull llama3.2:1b    # very small
ollama pull gemma3:1b      # newer Gemma generation
```

## Development

```bash
# Run the Tauri app in dev mode
make dev
```

## Build

```bash
# Production build
make build
```

## Test

```bash
make test
```

## Lint

```bash
make lint
```

## Configuration

Settings are stored in `~/.config/process-sentry/settings.json`. You can also edit them from the in-app Settings panel.

| Setting | Description |
|---------|-------------|
| `language` | UI language: `en`, `ja`, or `zh` |
| `llm_provider` | `ollama` (default), `claude`, or `mock` |
| `ollama_url` | Base URL of the Ollama API |
| `ollama_model` | Model name, e.g. `gemma3:270m` |
| `claude_api_key` | API key for Claude (optional) |
| `claude_model` | Claude model name |
| `scheduled_scans_enabled` | Run scans automatically in the background |
| `scan_interval_seconds` | Interval between scheduled scans |
| `notifications_enabled` | Show macOS notifications during scans |

## Roadmap / known limitations

- **Experimental accuracy**: The heuristic rules and LLM reports are intentionally simple. They can flag benign processes and miss malicious ones. Do not rely on Process Sentry as a primary security control.
- **LLM reliability**: Small local models (e.g. `gemma3:270m`) may return inconsistent, contradictory, or nonsensical reports. Even larger models can hallucinate. Treat every LLM report as advisory.
- **Limited threat coverage**: The tool does not perform behavioral analysis, sandboxing, memory forensics, signature-based malware detection, or network traffic inspection beyond `lsof` connection endpoints.
- **Self-protection**: Users can terminate arbitrary user-owned processes from the UI. Process Sentry blocks terminating itself, but killing system processes or other important apps may destabilize the system.

## How detection works

1. **Process collection** — `sysinfo` lists all running processes; `codesign` checks signatures; `lsof` collects network connections; LaunchAgent plists are matched.
2. **Heuristic scoring** — Rules score processes by path, signature, CPU/memory, suspicious remote ports, and LaunchAgent registration.
3. **LLM review** — For processes flagged by heuristics, a local Ollama model (or Claude API / Mock) generates a structured risk report.

The app works without an LLM: the process table, signatures, network connections, and heuristic alerts are available immediately. LLM is only used to produce natural-language explanations for flagged processes.

For a deeper look at the scoring rules, thresholds, prompt design, and the limits of extending heuristics, see the source code in `src-tauri/src/analyzer.rs`, `src-tauri/src/llm_client.rs`, and the inline comments there. The original Japanese design documents live outside this repository and are not included in the public release.

## Local LLM setup

Install [Ollama](https://ollama.com) and pull a small model. Models with **~1B parameters or more** are recommended for coherent reports. Smaller models can be used, but they may produce placeholder, contradictory, or nonsensical output.

```bash
ollama pull qwen2.5:1.5b  # recommended; fast and good Japanese support
ollama pull gemma3:1b     # newer Gemma generation
ollama pull llama3.2:1b   # slightly larger, more capable

# Smoke-testing only (may produce unreliable reports)
ollama pull gemma3:270m
```

Then select **Ollama (local)** in Settings. The app will list installed models automatically when Ollama is running; you can also enter a model name manually.

Copy `.env.example` to `.env` if you prefer to keep the Claude API key in an environment variable for local development.

## Operational load

- **Process collection**: Lightweight. `sysinfo` refresh and `lsof` parse typically complete in well under a second.
- **Code signature checks**: The dominant CPU cost. Parallelized with `rayon`; ~1–3 seconds for ~1,000 processes on Apple Silicon.
- **LLM inference**: The main bottleneck. Each flagged process requires one Ollama/Claude request. With `gemma3:270m` on Apple Silicon, expect roughly **0.5–2 seconds per process** depending on prompt length. Note that very small models such as `gemma3:270m` may return unreliable or contradictory reports; use a model with ~1B+ parameters for serious analysis.
- **Memory**: Frontend + backend typically uses tens to low-hundreds of MB; the largest factor is the LLM model loaded in Ollama, not the app itself.

In short: CPU/memory impact of the app itself is small; LLM latency is the practical bottleneck.

## Privacy and security notes

- **Data sent to the LLM**: When a process is flagged, the prompt sent to the LLM includes the process name, PID, executable path, full command-line arguments, code-signature status, network connections, LaunchAgent status, parent process, CPU/memory usage, and heuristic flags. Command-line arguments can contain sensitive information such as file paths, tokens, credentials, or URLs. Keep this in mind before enabling cloud LLM providers or sharing logs.
- **Ollama (local)**: All process data stays on your machine as long as Ollama is running locally. No data is sent to external services.
- **Claude API (cloud)**: If you enable the Claude API provider, the same process data is sent to Anthropic's servers. Use this only when you accept that risk.
- **API key storage**: The Claude API key is stored in plain text in `~/.config/process-sentry/settings.json`. This is acceptable for local experimentation, but it is not a secure storage method. Do not use a production API key or share this file.

## License

MIT
