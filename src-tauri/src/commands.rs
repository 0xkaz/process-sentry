use crate::llm_client::list_ollama_models;
use crate::process_collector::{collect_processes, get_process_by_pid, ProcessInfo};
use crate::scan_history::load_previous_scan_pids;
use crate::scanner::{analyze_single_pid, run_scan, ScanResult};
use crate::settings::{load_settings, save_settings, Settings, SettingsState};
use crate::Result;
use tauri::State;

#[tauri::command]
pub async fn list_processes() -> Result<Vec<ProcessInfo>> {
    Ok(collect_processes())
}

#[tauri::command]
pub async fn get_process(pid: u32) -> Result<ProcessInfo> {
    get_process_by_pid(pid).ok_or(crate::AppError::ProcessNotFound(pid))
}

#[tauri::command]
pub async fn scan_processes(state: State<'_, SettingsState>) -> Result<Vec<ScanResult>> {
    let settings = {
        let guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
        guard.clone()
    };
    run_scan(&settings).await
}

#[tauri::command]
pub async fn analyze_process(pid: u32, state: State<'_, SettingsState>) -> Result<ScanResult> {
    let settings = {
        let guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
        guard.clone()
    };
    analyze_single_pid(pid, &settings).await
}

#[tauri::command]
pub fn load_app_settings() -> Result<Settings> {
    Ok(load_settings())
}

#[tauri::command]
pub fn save_app_settings(settings: Settings, state: State<'_, SettingsState>) -> Result<()> {
    save_settings(&settings)?;
    let mut current = state.0.lock().unwrap_or_else(|e| e.into_inner());
    *current = settings;
    Ok(())
}

#[tauri::command]
pub async fn list_ollama_models_command(
    base_url: String,
) -> Result<Vec<crate::llm_client::OllamaModel>> {
    list_ollama_models(&base_url).await
}

#[tauri::command]
pub async fn load_previous_scan_pids_command() -> Result<Vec<u32>> {
    Ok(load_previous_scan_pids().into_iter().collect())
}

#[tauri::command]
pub async fn open_process_in_finder(path: String) -> Result<()> {
    use std::path::PathBuf;

    if path.is_empty() || path == "—" {
        return Err(crate::AppError::ProcessNotFound(0));
    }

    let parent = PathBuf::from(&path)
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from(&path));

    // Use `open -R` to reveal the file in Finder.
    let _ = std::process::Command::new("open")
        .arg("-R")
        .arg(&path)
        .spawn();

    // Fallback: open parent directory.
    let _ = std::process::Command::new("open")
        .arg(parent.as_os_str())
        .spawn();

    Ok(())
}

#[tauri::command]
pub async fn kill_process(pid: u32, name: String, path: Option<String>) -> Result<()> {
    if pid == 0 {
        return Err(crate::AppError::ProcessNotFound(pid));
    }

    // Prevent users from accidentally terminating Process Sentry itself.
    if pid == std::process::id() {
        return Err(crate::AppError::SelfKill);
    }

    // Verify the process still matches the expected name/path to avoid killing a
    // recycled PID that now belongs to a different process.
    if let Some(current) = crate::process_collector::get_process_by_pid(pid) {
        if current.name != name {
            return Err(crate::AppError::LlmRequestFailed(format!(
                "process name mismatch for PID {}: expected '{}', found '{}'",
                pid, name, current.name
            )));
        }
        if let Some(ref expected_path) = path {
            if current.path != *expected_path {
                return Err(crate::AppError::LlmRequestFailed(format!(
                    "process path mismatch for PID {}: expected '{}', found '{}'",
                    pid, expected_path, current.path
                )));
            }
        }
    } else {
        return Err(crate::AppError::ProcessNotFound(pid));
    }

    // Send SIGTERM first to allow graceful shutdown.
    let ret = unsafe { libc::kill(pid as i32, libc::SIGTERM) };
    if ret != 0 {
        let err = std::io::Error::last_os_error();
        return Err(crate::AppError::LlmRequestFailed(format!(
            "failed to terminate process {}: {} ({})",
            pid,
            err,
            err.raw_os_error().unwrap_or(-1)
        )));
    }

    // Wait briefly for the process to exit; if it ignores SIGTERM, escalate to SIGKILL.
    for _ in 0..20 {
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
        if unsafe { libc::kill(pid as i32, 0) } != 0 {
            return Ok(());
        }
    }

    let ret = unsafe { libc::kill(pid as i32, libc::SIGKILL) };
    if ret != 0 {
        let err = std::io::Error::last_os_error();
        return Err(crate::AppError::LlmRequestFailed(format!(
            "failed to force-kill process {}: {} ({})",
            pid,
            err,
            err.raw_os_error().unwrap_or(-1)
        )));
    }

    Ok(())
}
