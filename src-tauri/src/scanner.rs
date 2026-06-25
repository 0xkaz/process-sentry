use crate::analyzer::{analyze_process, AnalysisResult};
use crate::llm_client::{analyze_process_with_llm, LlmReport};
use crate::notification::notify_user;
use crate::process_collector::{collect_processes, ProcessInfo};
use crate::scan_history::save_scan_history;
use crate::settings::Settings;
use crate::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use std::sync::Arc;
use tokio::sync::Semaphore;

#[derive(Debug, Clone, Serialize)]
pub struct ScanResult {
    pub timestamp: DateTime<Utc>,
    pub process: ProcessInfo,
    pub analysis: AnalysisResult,
    pub llm_report: LlmReport,
}

pub async fn run_scan(settings: &Settings) -> Result<Vec<ScanResult>> {
    const MAX_LLM_CHECKS: usize = 50;
    const MAX_CONCURRENT_LLM: usize = 3;

    let processes = collect_processes();
    let all_pids: Vec<u32> = processes.iter().map(|p| p.pid).collect();

    let mut analyses: Vec<(ProcessInfo, AnalysisResult)> = processes
        .into_iter()
        .filter(|p| !is_ignored_process(&p.name, &settings.ignored_processes))
        .map(|p| {
            let a = analyze_process(&p);
            (p, a)
        })
        .filter(|(_, a)| a.should_llm_check)
        .collect();

    // Prioritize higher-risk processes so the most suspicious ones are analyzed first.
    analyses.sort_by(|a, b| b.1.risk_score.total_cmp(&a.1.risk_score));
    analyses.truncate(MAX_LLM_CHECKS);

    let semaphore = Arc::new(Semaphore::new(MAX_CONCURRENT_LLM));
    let mut tasks = tokio::task::JoinSet::new();

    for (process, analysis) in analyses {
        let settings = settings.clone();
        let permit = semaphore
            .clone()
            .acquire_owned()
            .await
            .expect("semaphore is never closed");
        tasks.spawn(async move {
            let _permit = permit;
            let llm_report = match analyze_process_with_llm(&process, &analysis, &settings).await {
                Ok(report) => report,
                Err(e) => {
                    eprintln!("LLM analysis failed for PID {}: {}", process.pid, e);
                    LlmReport::default()
                }
            };
            ScanResult {
                timestamp: Utc::now(),
                process,
                analysis,
                llm_report,
            }
        });
    }

    let mut results = Vec::with_capacity(tasks.len());
    while let Some(res) = tasks.join_next().await {
        let result = res.map_err(|e| crate::AppError::LlmRequestFailed(e.to_string()))?;
        if settings.notifications_enabled
            && matches!(
                result.llm_report.risk_level.as_str(),
                "critical" | "high" | "medium"
            )
        {
            notify_user(&result.process, &result.llm_report);
        }
        results.push(result);
    }

    let _ = save_scan_history(&all_pids);

    Ok(results)
}

fn is_ignored_process(name: &str, patterns: &[String]) -> bool {
    let lower = name.to_lowercase();
    patterns
        .iter()
        .any(|p| !p.is_empty() && lower.contains(&p.to_lowercase()))
}

pub async fn analyze_single_pid(pid: u32, settings: &Settings) -> Result<ScanResult> {
    let process = crate::process_collector::get_process_by_pid(pid)
        .ok_or(crate::AppError::ProcessNotFound(pid))?;

    if is_ignored_process(&process.name, &settings.ignored_processes) {
        return Ok(ScanResult {
            timestamp: Utc::now(),
            process: process.clone(),
            analysis: analyze_process(&process),
            llm_report: LlmReport {
                risk_level: "safe".to_string(),
                confidence: 0.9,
                summary: "Ignored by user settings.".to_string(),
                evidence: vec!["process is on the ignored list".to_string()],
                mitre_techniques: Vec::new(),
                recommended_action: "ignore".to_string(),
                explanation: "This process is on the user-defined ignored-processes list."
                    .to_string(),
            },
        });
    }

    let analysis = analyze_process(&process);

    let llm_report = if analysis.should_llm_check {
        analyze_process_with_llm(&process, &analysis, settings).await?
    } else {
        LlmReport {
            risk_level: "safe".to_string(),
            confidence: 0.9,
            summary: "ヒューリスティック解析で特に不審な点は検出されませんでした。".to_string(),
            evidence: vec!["no heuristic flags".to_string()],
            mitre_techniques: Vec::new(),
            recommended_action: "ignore".to_string(),
            explanation: "実行パス、コード署名、CPU/メモリ使用量、ネットワーク接続、LaunchAgent 登録のいずれからも、ヒューリスティック解析でフラグ付けされる要素がありませんでした。".to_string(),
        }
    };

    Ok(ScanResult {
        timestamp: Utc::now(),
        process,
        analysis,
        llm_report,
    })
}
