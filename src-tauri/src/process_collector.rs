use rayon::prelude::*;
use serde::Serialize;
use std::path::Path;
use std::process::Command;
use sysinfo::{ProcessRefreshKind, RefreshKind, System};

#[derive(Debug, Clone, Serialize)]
pub struct NetworkConnection {
    pub remote_ip: String,
    pub remote_port: u16,
    pub status: String,
    pub protocol: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
    pub path: String,
    pub cmdline: String,
    pub cpu_percent: f32,
    pub mem_mb: u64,
    pub user: String,
    pub parent_pid: Option<u32>,
    pub parent_name: String,
    pub connections: Vec<NetworkConnection>,
    pub is_signed: Option<bool>,
    pub sign_authority: Option<String>,
    pub launch_agent_path: Option<String>,
}

/// Collect a snapshot of currently running processes.
pub fn collect_processes() -> Vec<ProcessInfo> {
    let mut sys = System::new_with_specifics(
        RefreshKind::new().with_processes(ProcessRefreshKind::everything()),
    );
    sys.refresh_all();

    // Pre-compute network connections once per scan.
    let connections = collect_network_connections();

    // Build a serializable intermediate Vec first because `sys` cannot be shared across threads.
    let raw: Vec<RawProcessInfo> = sys
        .processes()
        .iter()
        .map(|(pid, proc)| {
            let parent = proc.parent().and_then(|ppid| sys.process(ppid));
            RawProcessInfo {
                pid: pid.as_u32(),
                name: proc.name().to_string(),
                path: proc
                    .exe()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default(),
                cmdline: proc.cmd().join(" "),
                cpu_percent: proc.cpu_usage(),
                mem_mb: proc.memory() / 1024 / 1024,
                user: proc.user_id().map(|u| u.to_string()).unwrap_or_default(),
                parent_pid: proc.parent().map(|p| p.as_u32()),
                parent_name: parent.map(|p| p.name().to_string()).unwrap_or_default(),
                connections: connections.get(&pid.as_u32()).cloned().unwrap_or_default(),
            }
        })
        .collect();

    // Parallelize codesign checks: subprocess-per-process is the main bottleneck.
    let signatures: Vec<(Option<bool>, Option<String>)> =
        raw.par_iter().map(|r| check_codesign(&r.path)).collect();

    raw.into_iter()
        .zip(signatures)
        .map(|(r, (is_signed, sign_authority))| ProcessInfo {
            pid: r.pid,
            name: r.name.clone(),
            launch_agent_path: find_launch_agent(&r.name),
            path: r.path,
            cmdline: r.cmdline,
            cpu_percent: r.cpu_percent,
            mem_mb: r.mem_mb,
            user: r.user,
            parent_pid: r.parent_pid,
            parent_name: r.parent_name,
            connections: r.connections,
            is_signed,
            sign_authority,
        })
        .collect()
}

#[derive(Debug)]
struct RawProcessInfo {
    pid: u32,
    name: String,
    path: String,
    cmdline: String,
    cpu_percent: f32,
    mem_mb: u64,
    user: String,
    parent_pid: Option<u32>,
    parent_name: String,
    connections: Vec<NetworkConnection>,
}

/// Query `codesign` for the executable signature.
pub fn check_codesign(path: &str) -> (Option<bool>, Option<String>) {
    if path.is_empty() || !Path::new(path).exists() {
        return (None, None);
    }

    let output = Command::new("codesign")
        .args(["-dv", "--verbose=2", path])
        .output();

    match output {
        Ok(output) => {
            let stderr = String::from_utf8_lossy(&output.stderr);
            if !output.status.success() {
                return (Some(false), None);
            }
            let authority = stderr
                .lines()
                .find(|l| l.starts_with("Authority="))
                .map(|l| l.trim_start_matches("Authority=").to_string());
            (Some(true), authority)
        }
        Err(_) => (None, None),
    }
}

/// Collect network connections per PID using `lsof -i -n -P`.
pub fn collect_network_connections() -> std::collections::HashMap<u32, Vec<NetworkConnection>> {
    let mut map: std::collections::HashMap<u32, Vec<NetworkConnection>> =
        std::collections::HashMap::new();

    let output = match Command::new("lsof").args(["-i", "-n", "-P"]).output() {
        Ok(o) => o,
        Err(_) => return map,
    };

    let text = String::from_utf8_lossy(&output.stdout);
    for line in text.lines().skip(1) {
        // Expected lsof -i format (space-separated):
        // COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() < 9 {
            continue;
        }
        let pid: u32 = match parts[1].parse() {
            Ok(p) => p,
            Err(_) => continue,
        };
        // NAME is the remainder of the line after the fixed columns; it may
        // contain spaces such as "host:port->host:port (ESTABLISHED)".
        let name = parts[8..].join(" ");
        // Parse "192.168.1.2:443->93.184.216.34:https (ESTABLISHED)"
        if let Some(conn) = parse_lsof_connection(&name) {
            map.entry(pid).or_default().push(conn);
        }
    }

    map
}

fn parse_lsof_connection(name: &str) -> Option<NetworkConnection> {
    if name.trim().is_empty() {
        return None;
    }
    let (local_remote, status) = if let Some(idx) = name.find(' ') {
        (
            &name[..idx],
            name[idx + 1..]
                .trim_matches(|c| c == '(' || c == ')')
                .to_string(),
        )
    } else {
        (name, "UNKNOWN".to_string())
    };

    let target = if let Some(parts) = local_remote.split_once("->") {
        parts.1
    } else {
        local_remote
    };

    let (ip, port) = match target.rsplit_once(':') {
        Some((ip, port)) => (ip.to_string(), port.to_string()),
        None => (target.to_string(), "0".to_string()),
    };
    let port = port.parse().unwrap_or(0);

    Some(NetworkConnection {
        remote_ip: ip,
        remote_port: port,
        status,
        protocol: "TCP".to_string(),
    })
}

/// Find a LaunchAgent/LaunchDaemon plist associated with the process name.
pub fn find_launch_agent(process_name: &str) -> Option<String> {
    let dirs = [
        dirs::home_dir().map(|h| h.join("Library/LaunchAgents")),
        Some(std::path::PathBuf::from("/Library/LaunchAgents")),
        Some(std::path::PathBuf::from("/Library/LaunchDaemons")),
    ];

    for dir in dirs.iter().flatten() {
        if let Ok(entries) = std::fs::read_dir(dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|e| e.to_str()) == Some("plist") {
                    if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                        if stem.to_lowercase().contains(&process_name.to_lowercase()) {
                            return Some(path.to_string_lossy().to_string());
                        }
                    }
                }
            }
        }
    }
    None
}

/// Retrieve a single process by PID.
pub fn get_process_by_pid(pid: u32) -> Option<ProcessInfo> {
    collect_processes().into_iter().find(|p| p.pid == pid)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_established_connection() {
        let conn = parse_lsof_connection("192.168.1.2:443->93.184.216.34:https (ESTABLISHED)");
        assert!(conn.is_some());
        let conn = conn.unwrap();
        assert_eq!(conn.remote_ip, "93.184.216.34");
        assert_eq!(conn.remote_port, 0); // "https" cannot be parsed as a number
        assert_eq!(conn.status, "ESTABLISHED");
    }

    #[test]
    fn parse_numeric_port_connection() {
        let conn = parse_lsof_connection("*:51346->8.8.8.8:53 (ESTABLISHED)");
        assert!(conn.is_some());
        let conn = conn.unwrap();
        assert_eq!(conn.remote_ip, "8.8.8.8");
        assert_eq!(conn.remote_port, 53);
    }

    #[test]
    fn parse_listen_connection() {
        let conn = parse_lsof_connection("*:22 (LISTEN)");
        assert!(conn.is_some());
        let conn = conn.unwrap();
        assert_eq!(conn.remote_ip, "*");
        assert_eq!(conn.remote_port, 22);
        assert_eq!(conn.status, "LISTEN");
    }

    #[test]
    fn parse_invalid_connection_returns_none() {
        assert!(parse_lsof_connection("").is_none());
        assert!(parse_lsof_connection("   ").is_none());
    }

    #[test]
    #[ignore = "runs real system commands; execute manually with cargo test -- --ignored"]
    fn smoke_test_collect_processes() {
        let start = std::time::Instant::now();
        let processes = collect_processes();
        let elapsed = start.elapsed();
        assert!(!processes.is_empty(), "expected at least one process");
        let with_paths = processes.iter().filter(|p| !p.path.is_empty()).count();
        eprintln!(
            "collected {} processes ({} with paths) in {:?}",
            processes.len(),
            with_paths,
            elapsed
        );
    }
}
