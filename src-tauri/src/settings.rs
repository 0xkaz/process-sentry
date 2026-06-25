use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LlmProvider {
    Ollama,
    Claude,
    Mock,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    pub llm_provider: LlmProvider,
    pub ollama_url: String,
    pub ollama_model: String,
    pub claude_api_key: Option<String>,
    pub claude_model: String,
    pub scan_interval_seconds: u64,
    pub notifications_enabled: bool,
    #[serde(default = "default_scheduled_scans_enabled")]
    pub scheduled_scans_enabled: bool,
    #[serde(default = "default_language")]
    pub language: String,
    #[serde(default)]
    pub ignored_processes: Vec<String>,
}

fn default_language() -> String {
    "en".to_string()
}

fn default_scheduled_scans_enabled() -> bool {
    true
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            llm_provider: LlmProvider::Ollama,
            ollama_url: "http://localhost:11434".to_string(),
            ollama_model: "gemma3:270m".to_string(),
            claude_api_key: None,
            claude_model: "claude-3-5-sonnet-20240620".to_string(),
            scan_interval_seconds: 60,
            notifications_enabled: true,
            scheduled_scans_enabled: default_scheduled_scans_enabled(),
            language: default_language(),
            ignored_processes: Vec::new(),
        }
    }
}

pub fn settings_path() -> crate::Result<PathBuf> {
    let dir = dirs::config_dir()
        .ok_or_else(|| crate::AppError::Settings("config dir not found".to_string()))?
        .join("process-sentry");
    std::fs::create_dir_all(&dir)?;
    Ok(dir.join("settings.json"))
}

pub fn load_settings() -> Settings {
    settings_path()
        .ok()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save_settings(settings: &Settings) -> crate::Result<()> {
    let path = settings_path()?;
    let json = serde_json::to_string_pretty(settings)?;
    std::fs::write(path, json)?;
    Ok(())
}

pub struct SettingsState(pub Mutex<Settings>);
