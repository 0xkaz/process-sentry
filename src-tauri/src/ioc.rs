//! Network IOC (Indicators of Compromise) matching.
//!
//! This module provides a small, built-in set of known-malicious IP addresses
//! and a helper to check a remote IP against the list. In production, the list
//! should be loaded from an external, regularly-updated source (JSON file,
//! threat feed, etc.).

/// Set of known-malicious IPv4 addresses.
///
/// These are example IOCs for demonstration. Replace or extend this list with
/// your own threat intelligence. For a real deployment, consider loading the
/// list from `~/.config/process-sentry/ioc.json` or a threat feed.
const KNOWN_MALICIOUS_IPS: &[&str] = &[
    // Empty by default. Add real IOCs here or load them from an external file
    // such as ~/.config/process-sentry/ioc.json. Placeholder IPs like 1.2.3.4
    // are intentionally omitted to avoid false positives in real scans.
];

/// Check whether a remote IP is in the known-malicious list.
pub fn is_malicious_ip(remote_ip: &str) -> bool {
    KNOWN_MALICIOUS_IPS
        .iter()
        .any(|ip| ip.eq_ignore_ascii_case(remote_ip.trim()))
}

/// Return the list of malicious IPs currently configured.
pub fn known_malicious_ips() -> &'static [&'static str] {
    KNOWN_MALICIOUS_IPS
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_list_is_empty() {
        assert!(KNOWN_MALICIOUS_IPS.is_empty());
    }

    #[test]
    fn does_not_match_normal_ip() {
        assert!(!is_malicious_ip("8.8.8.8"));
    }

    #[test]
    fn does_not_match_placeholder_ip() {
        // Placeholder IPs are intentionally not included in the default list.
        assert!(!is_malicious_ip("1.2.3.4"));
        assert!(!is_malicious_ip("5.6.7.8"));
    }
}
