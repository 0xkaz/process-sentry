use crate::analyzer::AnalysisResult;
use crate::process_collector::ProcessInfo;
use crate::settings::{LlmProvider, Settings};
use crate::Result;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;

fn http_client() -> Result<Client> {
    Client::builder()
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| crate::AppError::LlmRequestFailed(e.to_string()))
}

const SYSTEM_PROMPT: &str = r#"You are a macOS security classifier. Read the provided process facts and output a JSON risk assessment in Japanese.

Output rules:
1. Output MUST be valid JSON only. No markdown, no comments, no text outside JSON.
2. All summary, evidence, and explanation text MUST be in Japanese. MITRE IDs may remain as IDs.
3. Use ONLY the provided facts. Do not invent information.
4. Do NOT write generic error sentences such as "エラーが発生しています", "system unavailable", or "分析できません".

Classification rules:
- If path starts with /System/Library, /usr/bin, /bin, /sbin, /usr/sbin, /usr/libexec, /System/Library/PrivateFrameworks, or /AppleInternal AND is_signed is true AND signing authority contains "Apple" or "Software Signing": risk_level = "safe", recommended_action = "ignore".
- If is_signed is true and authority contains "Apple" or "Software Signing": the binary is legitimate Apple or developer-signed software. Mention this as evidence.
- Use "high" or "critical" only when there is strong evidence: unsigned binary + suspicious path + unusual network connection, or masquerading as Apple, or known malware behavior.
- Use "medium" for unsigned binaries from unusual paths or with suspicious network connections.
- Use "low" or "safe" for signed Apple/system processes with no suspicious flags.

Contradiction rule:
- If is_signed is true, you MUST NOT write "コード署名がない", "署名が確認できない", or "署名が確認できていません". Instead, state that the code signature is valid.

Required JSON schema (replace placeholders with real Japanese content):
{
  "risk_level": "critical|high|medium|low|safe",
  "confidence": 0.0 to 1.0,
  "summary": "<one-sentence Japanese verdict>",
  "evidence": ["<specific evidence 1>", "<specific evidence 2>"],
  "mitre_techniques": ["<MITRE technique ID or empty>"],
  "recommended_action": "kill|investigate|monitor|ignore",
  "explanation": "<detailed Japanese explanation for administrators>"
}

Remember: use ONLY the provided facts and do not contradict them."#;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LlmReport {
    #[serde(default)]
    pub risk_level: String,
    #[serde(default)]
    pub confidence: f64,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub evidence: Vec<String>,
    #[serde(default)]
    pub mitre_techniques: Vec<String>,
    #[serde(default)]
    pub recommended_action: String,
    #[serde(default)]
    pub explanation: String,
}

impl Default for LlmReport {
    fn default() -> Self {
        Self {
            risk_level: "unknown".to_string(),
            confidence: 0.0,
            summary: "analysis unavailable".to_string(),
            evidence: Vec::new(),
            mitre_techniques: Vec::new(),
            recommended_action: "monitor".to_string(),
            explanation: "LLM レポートを取得できませんでした。".to_string(),
        }
    }
}

fn fmt_opt<T: std::fmt::Display>(opt: &Option<T>) -> String {
    match opt {
        Some(v) => v.to_string(),
        None => "none".to_string(),
    }
}

pub fn build_prompt(process: &ProcessInfo, analysis: &AnalysisResult) -> String {
    let parent = if process.parent_name.is_empty() {
        fmt_opt(&process.parent_pid)
    } else {
        format!(
            "{} (PID: {})",
            process.parent_name,
            fmt_opt(&process.parent_pid)
        )
    };
    let signed = match process.is_signed {
        Some(true) => "yes",
        Some(false) => "no",
        None => "unknown",
    };

    format!(
        "Process name: {}\nPID: {}\nPath: {}\nCommand line: {}\nCPU: {:.1}%\nMemory: {} MB\nUser: {}\nParent: {}\nCode signature: {}\nSigning authority: {}\nNetwork connections: {}\nLaunchAgent path: {}\nHeuristic risk score: {:.2}\nFlags: {}\n",
        process.name,
        process.pid,
        process.path,
        process.cmdline,
        process.cpu_percent,
        process.mem_mb,
        process.user,
        parent,
        signed,
        fmt_opt(&process.sign_authority),
        if process.connections.is_empty() {
            "none".to_string()
        } else {
            process
                .connections
                .iter()
                .map(|c| format!("{}:{}/{} ({})", c.remote_ip, c.remote_port, c.protocol, c.status))
                .collect::<Vec<_>>()
                .join(", ")
        },
        fmt_opt(&process.launch_agent_path),
        analysis.risk_score,
        if analysis.flags.is_empty() {
            "none".to_string()
        } else {
            analysis.flags.join(", ")
        }
    )
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OllamaModel {
    pub name: String,
    pub model: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OllamaModelList {
    pub models: Vec<OllamaModel>,
}

pub async fn list_ollama_models(base_url: &str) -> Result<Vec<OllamaModel>> {
    let client = http_client()?;
    let url = format!("{}/api/tags", base_url.trim_end_matches('/'));

    let res = client
        .get(&url)
        .send()
        .await
        .map_err(|e| crate::AppError::LlmRequestFailed(e.to_string()))?;

    if !res.status().is_success() {
        return Err(crate::AppError::LlmRequestFailed(format!(
            "Ollama returned HTTP {}",
            res.status()
        )));
    }

    let body = res
        .text()
        .await
        .map_err(|e| crate::AppError::LlmRequestFailed(e.to_string()))?;
    let list: OllamaModelList = serde_json::from_str(&body)
        .map_err(|e| crate::AppError::LlmParseFailed(format!("{}: {}", e, body)))?;

    Ok(list.models)
}

pub async fn analyze_process_with_llm(
    process: &ProcessInfo,
    analysis: &AnalysisResult,
    settings: &Settings,
) -> Result<LlmReport> {
    let prompt = build_prompt(process, analysis);

    let value = match settings.llm_provider {
        LlmProvider::Ollama => {
            analyze_with_ollama(prompt, &settings.ollama_url, &settings.ollama_model).await?
        }
        LlmProvider::Claude => {
            let api_key = settings.claude_api_key.as_deref().ok_or_else(|| {
                crate::AppError::LlmRequestFailed("Claude API key not set".to_string())
            })?;
            analyze_with_claude(prompt, api_key, &settings.claude_model).await?
        }
        LlmProvider::Mock => mock_llm_response(process, analysis),
    };

    parse_llm_report(value)
}

fn mock_llm_response(process: &ProcessInfo, analysis: &AnalysisResult) -> Value {
    let risk_level = if analysis.risk_score >= 0.7 {
        "high"
    } else if analysis.risk_score >= 0.4 {
        "medium"
    } else if analysis.risk_score >= 0.1 {
        "low"
    } else {
        "safe"
    };
    let action = match risk_level {
        "high" => "investigate",
        "medium" => "monitor",
        _ => "ignore",
    };
    json!({
        "risk_level": risk_level,
        "confidence": 0.75,
        "summary": format!("[MOCK] {} analyzed with score {:.0}%", process.name, analysis.risk_score * 100.0),
        "evidence": analysis.flags,
        "mitre_techniques": ["T1543.001"],
        "recommended_action": action,
        "explanation": format!(
            "これはモック LLM レポートです。実際のローカル LLM を使用するには、Settings で Ollama プロバイダーに切り替えてください。\n\nプロセス名: {}\nリスクスコア: {:.0}%\nフラグ数: {}",
            process.name,
            analysis.risk_score * 100.0,
            analysis.flags.len()
        )
    })
}

async fn analyze_with_ollama(prompt: String, base_url: &str, model: &str) -> Result<Value> {
    let client = http_client()?;
    let url = format!("{}/api/chat", base_url.trim_end_matches('/'));

    let res = client
        .post(&url)
        .json(&json!({
            "model": model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": prompt}
            ],
            "stream": false,
            "format": "json"
        }))
        .send()
        .await
        .map_err(|e| crate::AppError::LlmRequestFailed(e.to_string()))?;

    if !res.status().is_success() {
        return Err(crate::AppError::LlmRequestFailed(format!(
            "Ollama returned HTTP {}",
            res.status()
        )));
    }

    let body = res
        .text()
        .await
        .map_err(|e| crate::AppError::LlmRequestFailed(e.to_string()))?;
    let v: Value = serde_json::from_str(&body)
        .map_err(|e| crate::AppError::LlmParseFailed(format!("{}: {}", e, body)))?;

    let content = v["message"]["content"]
        .as_str()
        .ok_or_else(|| crate::AppError::LlmParseFailed("missing message.content".to_string()))?;

    serde_json::from_str(content)
        .map_err(|e| crate::AppError::LlmParseFailed(format!("{}: {}", e, content)))
}

async fn analyze_with_claude(prompt: String, api_key: &str, model: &str) -> Result<Value> {
    let client = http_client()?;
    let res = client
        .post("https://api.anthropic.com/v1/messages")
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .header("content-type", "application/json")
        .json(&json!({
            "model": model,
            "max_tokens": 1024,
            "system": SYSTEM_PROMPT,
            "messages": [{"role": "user", "content": prompt}]
        }))
        .send()
        .await
        .map_err(|e| crate::AppError::LlmRequestFailed(e.to_string()))?;

    if !res.status().is_success() {
        return Err(crate::AppError::LlmRequestFailed(format!(
            "Claude returned HTTP {}",
            res.status()
        )));
    }

    let body = res
        .text()
        .await
        .map_err(|e| crate::AppError::LlmRequestFailed(e.to_string()))?;
    let v: Value = serde_json::from_str(&body)
        .map_err(|e| crate::AppError::LlmParseFailed(format!("{}: {}", e, body)))?;

    let content = v["content"][0]["text"]
        .as_str()
        .ok_or_else(|| crate::AppError::LlmParseFailed("missing content.0.text".to_string()))?;

    serde_json::from_str(content)
        .map_err(|e| crate::AppError::LlmParseFailed(format!("{}: {}", e, content)))
}

fn parse_llm_report(value: Value) -> Result<LlmReport> {
    let report: LlmReport = serde_json::from_value(value)
        .map_err(|e| crate::AppError::LlmParseFailed(e.to_string()))?;
    Ok(validate_llm_report(report))
}

/// Detect placeholder, template, or incoherent output from very small models.
/// Returns a fallback report when the output does not look reliable.
fn validate_llm_report(report: LlmReport) -> LlmReport {
    let placeholder_fragments: &[&str] = &[
        // Angle-bracket placeholders from the schema
        "<one-sentence Japanese verdict>",
        "<specific evidence",
        "<MITRE technique ID",
        "<detailed Japanese explanation",
        "<evidence description",
        // Old Japanese example copied by small models
        "一時ディレクトリから実行されており、コード署名がないプロセスです",
        "このプロセスは /tmp 配下のパスから実行されており",
        // English example sentences from the prompt
        "This is an example summary in Japanese",
        "This is an example explanation in Japanese",
        // Fictional example process from the prompt
        "ExampleAnalyzer",
        "/opt/example/bin/analyzer",
        "198.51.100.10:4444",
    ];
    let nonsense_fragments: &[&str] = &[
        "エラーが発生しています",
        "利用できないため",
        "system unavailable",
        "analysis unavailable",
        "署名が確認できない",
        "署名が確認できていません",
        "署名は確認されていません",
        "分析できません",
    ];

    let summary_lower = report.summary.to_lowercase();
    let explanation_lower = report.explanation.to_lowercase();
    let combined = format!("{} {}", summary_lower, explanation_lower);

    let looks_like_placeholder = placeholder_fragments
        .iter()
        .any(|frag| combined.contains(&frag.to_lowercase()));
    let looks_like_nonsense = nonsense_fragments
        .iter()
        .any(|frag| combined.contains(&frag.to_lowercase()));
    let empty_or_trivial = report.summary.trim().is_empty()
        || report.explanation.trim().is_empty()
        || report.summary.trim().len() < 5
        || report.explanation.trim().len() < 10;

    if looks_like_placeholder || looks_like_nonsense || empty_or_trivial {
        return LlmReport {
            risk_level: "unknown".to_string(),
            confidence: 0.0,
            summary: "分析結果が信頼できません".to_string(),
            evidence: vec!["LLM output looks like a placeholder or incoherent text".to_string()],
            mitre_techniques: Vec::new(),
            recommended_action: "monitor".to_string(),
            explanation: "選択中のモデルが小さすぎて一貫性のある分析が得られませんでした。より大きなモデル（例: qwen2.5:1.5b、gemma3:1b、llama3.2:1b）を使用するか、Claude API を利用してください。".to_string(),
        };
    }

    report
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parse_valid_llm_report() {
        let value = json!({
            "risk_level": "high",
            "confidence": 0.85,
            "summary": "suspicious process",
            "evidence": ["runs from /tmp"],
            "mitre_techniques": ["T1543.001"],
            "recommended_action": "investigate",
            "explanation": "詳細な説明"
        });
        let report = parse_llm_report(value).unwrap();
        assert_eq!(report.risk_level, "high");
        assert_eq!(report.recommended_action, "investigate");
    }

    #[test]
    fn parse_invalid_llm_report_fails() {
        // Wrong type for confidence should still fail.
        let value = json!({
            "risk_level": "high",
            "confidence": "not-a-number"
        });
        assert!(parse_llm_report(value).is_err());
    }

    #[test]
    fn fallback_for_placeholder_output() {
        let value = json!({
            "risk_level": "high",
            "confidence": 0.95,
            "summary": "<one-sentence Japanese verdict>",
            "evidence": [],
            "mitre_techniques": [],
            "recommended_action": "investigate",
            "explanation": "detailed explanation for administrators"
        });
        let report = parse_llm_report(value).unwrap();
        assert_eq!(report.risk_level, "unknown");
        assert_eq!(report.confidence, 0.0);
        assert!(report.summary.contains("信頼"));
    }

    #[test]
    fn fallback_for_nonsense_output() {
        let value = json!({
            "risk_level": "high",
            "confidence": 0.8,
            "summary": "システムが利用できないため、エラーが発生しています。",
            "evidence": [],
            "mitre_techniques": [],
            "recommended_action": "investigate",
            "explanation": "原因を特定できません。"
        });
        let report = parse_llm_report(value).unwrap();
        assert_eq!(report.risk_level, "unknown");
        assert_eq!(report.confidence, 0.0);
    }

    #[test]
    fn build_prompt_includes_pid_and_path() {
        let proc = crate::process_collector::ProcessInfo {
            pid: 42,
            name: "test".to_string(),
            path: "/tmp/test".to_string(),
            cmdline: "test -x".to_string(),
            cpu_percent: 5.0,
            mem_mb: 64,
            user: "user".to_string(),
            parent_pid: None,
            parent_name: "".to_string(),
            connections: vec![],
            is_signed: Some(false),
            sign_authority: None,
            launch_agent_path: None,
        };
        let analysis = crate::analyzer::AnalysisResult {
            pid: 42,
            name: "test".to_string(),
            risk_score: 0.5,
            flags: vec!["suspicious path".to_string()],
            should_llm_check: true,
        };
        let prompt = build_prompt(&proc, &analysis);
        assert!(prompt.contains("PID: 42"));
        assert!(prompt.contains("/tmp/test"));
        assert!(prompt.contains("suspicious path"));
    }

    fn notification_center_process() -> (
        crate::process_collector::ProcessInfo,
        crate::analyzer::AnalysisResult,
    ) {
        let proc = crate::process_collector::ProcessInfo {
            pid: 12345,
            name: "NotificationCenter".to_string(),
            path: "/System/Library/CoreServices/NotificationCenter.app/Contents/MacOS/NotificationCenter".to_string(),
            cmdline: "/System/Library/CoreServices/NotificationCenter.app/Contents/MacOS/NotificationCenter".to_string(),
            cpu_percent: 0.5,
            mem_mb: 32,
            user: "kaz".to_string(),
            parent_pid: Some(1),
            parent_name: "launchd".to_string(),
            connections: vec![],
            is_signed: Some(true),
            sign_authority: Some("Software Signing".to_string()),
            launch_agent_path: None,
        };
        let analysis = crate::analyzer::AnalysisResult {
            pid: 12345,
            name: "NotificationCenter".to_string(),
            risk_score: 0.05,
            flags: vec!["Apple system path".to_string()],
            should_llm_check: true,
        };
        (proc, analysis)
    }

    #[tokio::test]
    #[ignore = "requires local Ollama server"]
    async fn real_ollama_gemma270m_notification_center() {
        let (proc, analysis) = notification_center_process();
        let settings = crate::settings::Settings {
            ollama_model: "gemma3:270m".to_string(),
            ..Default::default()
        };
        let report = analyze_process_with_llm(&proc, &analysis, &settings)
            .await
            .unwrap();
        println!("gemma3:270m summary: {}", report.summary);
        println!("gemma3:270m explanation: {}", report.explanation);
        // The report should parse without crashing. With a 270m model it may be the fallback.
        assert!(!report.summary.is_empty());
    }

    #[tokio::test]
    #[ignore = "requires local Ollama server"]
    async fn real_ollama_qwen25_15b_notification_center() {
        let (proc, analysis) = notification_center_process();
        let settings = crate::settings::Settings {
            ollama_model: "qwen2.5:1.5b".to_string(),
            ..Default::default()
        };
        let report = analyze_process_with_llm(&proc, &analysis, &settings)
            .await
            .unwrap();
        println!("qwen2.5:1.5b summary: {}", report.summary);
        println!("qwen2.5:1.5b explanation: {}", report.explanation);
        assert!(!report.summary.is_empty());
        assert!(
            report.risk_level == "safe"
                || report.risk_level == "low"
                || report.risk_level == "unknown",
            "expected safe/low for NotificationCenter, got {}",
            report.risk_level
        );
    }
}
