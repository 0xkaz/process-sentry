use crate::llm_client::LlmReport;
use crate::process_collector::ProcessInfo;
use notify_rust::Notification;

pub fn notify_user(process: &ProcessInfo, report: &LlmReport) {
    let title = format!(
        "Process Sentry: {} risk detected",
        report.risk_level.to_uppercase()
    );
    let body = format!(
        "{} (PID {}) - {}",
        process.name, process.pid, report.summary
    );

    if let Err(e) = Notification::new()
        .summary(&title)
        .body(&body)
        .appname("Process Sentry")
        .show()
    {
        eprintln!("Failed to show notification: {}", e);
    }
}
