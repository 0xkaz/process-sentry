//! Scan history persistence and diff helpers.
//!
//! Currently stores only the set of PIDs from the previous scan. This is enough
//! to highlight newly appearing processes in the UI without needing to keep
//! full ScanResult history.

use crate::Result;
use std::collections::HashSet;
use std::path::PathBuf;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ScanHistory {
    pub scanned_at: String,
    pub pids: Vec<u32>,
}

pub fn history_path() -> Result<PathBuf> {
    let dir = dirs::config_dir()
        .ok_or_else(|| crate::AppError::Settings("config dir not found".to_string()))?
        .join("process-sentry");
    std::fs::create_dir_all(&dir)?;
    Ok(dir.join("scan-history.json"))
}

pub fn load_previous_scan_pids() -> HashSet<u32> {
    history_path()
        .ok()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str::<ScanHistory>(&s).ok())
        .map(|h| h.pids.into_iter().collect())
        .unwrap_or_default()
}

pub fn save_scan_history(pids: &[u32]) -> Result<()> {
    let path = history_path()?;
    let history = ScanHistory {
        scanned_at: chrono::Utc::now().to_rfc3339(),
        pids: pids.to_vec(),
    };
    let json = serde_json::to_string_pretty(&history)?;
    std::fs::write(path, json)?;
    Ok(())
}
