use crate::ioc::is_malicious_ip;
use crate::process_collector::ProcessInfo;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct AnalysisResult {
    pub pid: u32,
    pub name: String,
    pub risk_score: f64,
    pub flags: Vec<String>,
    pub should_llm_check: bool,
}

const SUSPICIOUS_PATHS: &[&str] = &["/tmp/", "/var/tmp/", "/private/tmp/", "/Users/Shared/tmp"];

const SUSPICIOUS_PORTS: &[u16] = &[4444, 4445, 1337, 31337, 8080, 9999];

pub fn analyze_process(proc: &ProcessInfo) -> AnalysisResult {
    let mut flags: Vec<String> = Vec::new();
    let mut score: f64 = 0.0;

    if SUSPICIOUS_PATHS.iter().any(|p| proc.path.starts_with(p)) {
        flags.push(format!("suspicious execution path: {}", proc.path));
        score += 0.4;
    }

    if proc.is_signed == Some(false) {
        flags.push("code signature missing".to_string());
        score += 0.25;
    }

    if proc.name.starts_with("com.apple.") && proc.is_signed == Some(true) {
        let authority = proc.sign_authority.as_deref().unwrap_or("");
        if !authority.contains("Software Signing") && !authority.contains("Apple Code Signing") {
            flags.push(format!(
                "masquerading as Apple process with authority: {}",
                authority
            ));
            score += 0.5;
        }
    }

    if proc.cpu_percent > 80.0 {
        flags.push(format!("abnormal CPU usage: {:.1}%", proc.cpu_percent));
        score += 0.15;
    }

    if proc.mem_mb > 2048 {
        flags.push(format!("abnormal memory usage: {} MB", proc.mem_mb));
        score += 0.1;
    }

    for conn in &proc.connections {
        if SUSPICIOUS_PORTS.contains(&conn.remote_port) {
            flags.push(format!(
                "suspicious remote port: {}:{}",
                conn.remote_ip, conn.remote_port
            ));
            score += 0.35;
        }
        if is_malicious_ip(&conn.remote_ip) {
            flags.push(format!(
                "known malicious remote host: {}:{}",
                conn.remote_ip, conn.remote_port
            ));
            score += 0.55;
        }
    }

    if proc.launch_agent_path.is_some() {
        flags.push(format!(
            "registered as LaunchAgent: {:?}",
            proc.launch_agent_path
        ));
        score += 0.2;
    }

    // Process with no executable path running under a normal user context is unusual.
    if proc.path.is_empty() && !proc.user.is_empty() {
        flags.push("process has no executable path".to_string());
        score += 0.15;
    }

    let risk_score = score.min(1.0);
    let should_llm_check = risk_score >= 0.3 || flags.len() >= 2;
    AnalysisResult {
        pid: proc.pid,
        name: proc.name.clone(),
        risk_score,
        flags,
        should_llm_check,
    }
}

/// Analyze all processes and return those flagged for further review.
pub fn analyze_all(processes: &[ProcessInfo]) -> Vec<AnalysisResult> {
    processes.iter().map(analyze_process).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_process() -> ProcessInfo {
        ProcessInfo {
            pid: 1234,
            name: "test".to_string(),
            path: "/usr/bin/test".to_string(),
            cmdline: "test".to_string(),
            cpu_percent: 10.0,
            mem_mb: 100,
            user: "user".to_string(),
            parent_pid: Some(1),
            parent_name: "launchd".to_string(),
            connections: vec![],
            is_signed: Some(true),
            sign_authority: Some("Software Signing".to_string()),
            launch_agent_path: None,
        }
    }

    #[test]
    fn safe_process_has_low_score() {
        let proc = sample_process();
        let result = analyze_process(&proc);
        assert!(result.risk_score < 0.3);
        assert!(!result.should_llm_check);
    }

    #[test]
    fn suspicious_path_increases_score() {
        let mut proc = sample_process();
        proc.path = "/tmp/evil".to_string();
        let result = analyze_process(&proc);
        assert!(result.risk_score >= 0.3);
        assert!(result.should_llm_check);
        assert!(result.flags.iter().any(|f| f.contains("suspicious")));
    }

    #[test]
    fn unsigned_binary_flagged() {
        let mut proc = sample_process();
        proc.is_signed = Some(false);
        let result = analyze_process(&proc);
        assert!(result.flags.iter().any(|f| f.contains("signature")));
    }

    #[test]
    fn masquerading_apple_process_flagged() {
        let mut proc = sample_process();
        proc.name = "com.apple.fake".to_string();
        proc.sign_authority = Some("Developer ID Application: Evil Corp".to_string());
        let result = analyze_process(&proc);
        assert!(result
            .flags
            .iter()
            .any(|f| f.contains("masquerading") || f.contains("Apple")));
    }

    #[test]
    fn suspicious_port_flagged() {
        let mut proc = sample_process();
        proc.connections = vec![crate::process_collector::NetworkConnection {
            remote_ip: "1.2.3.4".to_string(),
            remote_port: 4444,
            status: "ESTABLISHED".to_string(),
            protocol: "TCP".to_string(),
        }];
        let result = analyze_process(&proc);
        assert!(result
            .flags
            .iter()
            .any(|f| f.contains("4444") || f.contains("suspicious remote port")));
    }
}
