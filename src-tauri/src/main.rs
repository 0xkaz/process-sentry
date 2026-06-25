#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    process_sentry_lib::run();
}
