pub mod analyzer;
pub mod commands;
pub mod error;
pub mod ioc;
pub mod llm_client;
pub mod notification;
pub mod process_collector;
pub mod scan_history;
pub mod scanner;
pub mod settings;

pub use error::{AppError, Result};

use scanner::ScanResult;
use settings::{load_settings, SettingsState};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, serde::Serialize)]
struct ScanCompletedPayload {
    results: Vec<ScanResult>,
}

pub fn run() {
    std::panic::set_hook(Box::new(|info| {
        let msg = format!("Process Sentry panic: {}", info);
        eprintln!("{}", msg);
        // Also write to a log file in the temp directory for easier debugging.
        let _ = std::fs::write("/tmp/process-sentry-panic.log", msg);
    }));

    tauri::Builder::default()
        .manage(SettingsState(load_settings().into()))
        .invoke_handler(tauri::generate_handler![
            commands::list_processes,
            commands::get_process,
            commands::scan_processes,
            commands::analyze_process,
            commands::load_app_settings,
            commands::save_app_settings,
            commands::list_ollama_models_command,
            commands::load_previous_scan_pids_command,
            commands::open_process_in_finder,
            commands::kill_process,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(scheduled_scan_loop(handle));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

async fn scheduled_scan_loop(handle: AppHandle) {
    // Wait a short moment for the frontend to be ready before the first scan.
    tokio::time::sleep(Duration::from_secs(5)).await;

    loop {
        let (enabled, interval_secs) = {
            let state = handle.state::<SettingsState>();
            let settings = state.0.lock().unwrap_or_else(|e| e.into_inner());
            (
                settings.scheduled_scans_enabled,
                settings.scan_interval_seconds,
            )
        };

        if enabled && interval_secs >= 10 {
            let settings = {
                let state = handle.state::<SettingsState>();
                let s = state.0.lock().unwrap_or_else(|e| e.into_inner()).clone();
                s
            };

            match scanner::run_scan(&settings).await {
                Ok(results) => {
                    let _ = handle.emit("scan:completed", ScanCompletedPayload { results });
                }
                Err(e) => {
                    eprintln!("scheduled scan failed: {}", e);
                }
            }

            tokio::time::sleep(Duration::from_secs(interval_secs)).await;
        } else {
            tokio::time::sleep(Duration::from_secs(5)).await;
        }
    }
}
