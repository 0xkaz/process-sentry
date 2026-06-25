.PHONY: help lint test build clean install dev

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

install: ## Install frontend and Rust dependencies
	npm install
	cd src-tauri && cargo fetch

dev: ## Run the Tauri app in development mode
	npm run tauri:dev

lint: ## Run linters (frontend type check + Rust clippy + fmt check)
	npx tsc --noEmit
	cd src-tauri && cargo fmt -- --check
	cd src-tauri && cargo clippy --all-targets --all-features -- -D warnings

test: ## Run tests
	cd src-tauri && cargo test

build: ## Build the Tauri app for production
	npm run tauri:build

clean: ## Remove build artifacts
	rm -rf node_modules dist
	cd src-tauri && cargo clean
