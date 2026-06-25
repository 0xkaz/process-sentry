use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("process not found: {0}")]
    ProcessNotFound(u32),
    #[error("cannot terminate the application itself")]
    SelfKill,
    #[error("LLM request failed: {0}")]
    LlmRequestFailed(String),
    #[error("failed to parse LLM response: {0}")]
    LlmParseFailed(String),
    #[error("settings error: {0}")]
    Settings(String),
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),
}

impl serde::Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

pub type Result<T> = std::result::Result<T, AppError>;
