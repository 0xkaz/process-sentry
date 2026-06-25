# Process Sentry for macOS

> **実験的なプロジェクト / proof-of-concept**
>
> Process Sentry は学習・実験を目的としたプロジェクトです。検知能力は意図的に限定されており、ヒューリスティックベースのため**誤検出（false positive）と見逃し（false negative）の両方が発生する可能性があります**。本ツールは **EDR、アンチウイルス、マルウェア解析ツールなどのプロフェッショナルなセキュリティ製品の代替ではありません**。手動調査の出発点として利用し、最終判断は必ず他の情報源と組み合わせて行ってください。

**Tauri 2** + **Rust** + **React** で構築された、**ローカル LLM を使ってマルウェアチェックができるかを実験する macOS アプリ**です。macOS の実プロセスデータを収集し、軽量なヒューリスティックで前段絞り込みを行った上で、ローカル **Ollama** LLM（またはオプションの Claude API）に構造化されたリスクレポートを生成させます。本リポジトリの目的は、小規模なローカルモデルがトリアージ支援としてどこまで使えるかを探求することにあり、本番のセキュリティ製品を提供することではありません。

**ポジショニング:** このリポジトリは「LLM を使ったマルウェアチェック」の実験プロジェクトです。Process Sentry は**最終的なマルウェア判定ツールでも、EDR やアンチウイルスの代替でもありません**。「まずどのプロセスを確認すべきか」の優先順位付け支援に留まり、実際のマルウェアを検知できることを保証するものではありません。判断材料の一つとして利用し、必要に応じて専用のセキュリティ製品と併用してください。

## 機能

- リアルタイムプロセス一覧（PID、実行パス、CPU、メモリ、コード署名、ネットワーク接続、LaunchAgent）
- 実行パス・署名・リソース使用量・通信先ポート・LaunchAgent 登録に基づくヒューリスティックリスクスコアリング
- Ollama（`http://localhost:11434`）を使ったローカル LLM 判定と構造化 JSON レポート
- オプションで Claude API 連携
- ローカルモデルなしで動作確認できる Mock LLM プロバイダー
- 高リスクプロセスに対する macOS ネイティブ通知
- ダークモードの React UI（プロセステーブル、アラートパネル、詳細表示、設定）

## スクリーンショット

![Process Sentry メイン画面](screenshot.png)

## アーキテクチャ

```
React + Vite フロントエンド
        │ Tauri IPC
        ▼
Rust バックエンド
  ├── process_collector   sysinfo + codesign + lsof
  ├── analyzer            ヒューリスティックスコアリング
  ├── llm_client          Ollama / Claude API
  ├── scanner             スキャンループ
  └── notification        macOS 通知
```

## 必要条件

- macOS（Apple Silicon で動作確認）
- Node.js 18+
- Rust 1.70+
- Ollama（ローカル LLM レポート用）

## セットアップ

```bash
# 依存関係のインストール
make install

# 軽量なローカルモデルを取得（任意）
ollama pull qwen2.5:1.5b   # 高速・日本語に強い
ollama pull llama3.2:1b    # 非常に軽量
ollama pull gemma3:1b      # 新世代 Gemma
```

## 開発

```bash
# Tauri アプリを開発モードで起動
make dev
```

## ビルド

```bash
# 本番ビルド
make build
```

## テスト

```bash
make test
```

## リント

```bash
make lint
```

## 設定

設定は `~/.config/process-sentry/settings.json` に保存されます。アプリ内の Settings パネルからも変更できます。

| 設定 | 説明 |
|------|------|
| `language` | UI 言語: `en`、`ja`、`zh` |
| `llm_provider` | `ollama`（デフォルト）、`claude`、または `mock` |
| `ollama_url` | Ollama API のベース URL |
| `ollama_model` | モデル名（例: `gemma3:270m`） |
| `claude_api_key` | Claude API キー（オプション） |
| `claude_model` | Claude モデル名 |
| `scheduled_scans_enabled` | バックグラウンドで自動スキャンを実行 |
| `scan_interval_seconds` | 定期スキャンの間隔 |
| `notifications_enabled` | スキャン時の macOS 通知 ON/OFF |

Claude API キーを環境変数で管理したい場合は、`.env.example` を `.env` にコピーして利用してください。

## ロードマップ / 既知の制限

- **実験的な精度**: ヒューリスティックルールと LLM レポートは意図的に単純なものです。良性プロセスを誤って警告したり、悪性プロセスを見逃したりする可能性があります。Process Sentry を主要なセキュリティ対策として依存しないでください。
- **LLM の信頼性**: 小規模なローカルモデル（例: `gemma3:270m`）は一貫性のない、矛盾した、意味をなさないレポートを返すことがあります。大規模なモデルでも幻覚（hallucination）が発生することがあります。すべての LLM レポートは参考情報として扱ってください。
- **限定的な脅威カバレッジ**: 本ツールは動的解析、サンドボックス化、メモリフォレンジック、署名ベースのマルウェア検知、`lsof` で取得できる接続先情報を超えたネットワークトラフィック解析を行いません。
- **自己保護**: UI から任意のユーザー所有プロセスを終了できます。Process Sentry 自身の終了はブロックしていますが、システムプロセスやその他重要なアプリを終了するとシステムが不安定になる可能性があります。

## アイコンについて

カスタムアイコンは `make build` で作成される `.app` バンドルに適用されます。`make dev` は生の Rust バイナリを直接実行するため、開発中は Dock に汎用の実行ファイルアイコンが表示されることがあります。カスタムアイコンを確認するには、`src-tauri/target/release/bundle/macos/Process Sentry.app` を起動してください。古いアイコンが表示される場合は、macOS のアイコンキャッシュをクリアしてください:

```bash
sudo rm -rf /Library/Caches/com.apple.iconservices.store
sudo find /private/var/folders -name com.apple.dock.iconcache -delete
killall Dock Finder
```

## 危険性検知の仕組み

1. **プロセス収集** — `sysinfo` で実行中プロセスを列挙、`codesign` で署名を確認、`lsof` でネットワーク接続を収集、LaunchAgent の plist と紐付けます。
2. **ヒューリスティックスコアリング** — 実行パス、署名、CPU/メモリ、不審な通信先ポート、LaunchAgent 登録に基づいてスコアを計算します。
3. **LLM レビュー** — ヒューリスティックでフラグ付けされたプロセスに対し、ローカルの Ollama モデル（または Claude API / Mock）で構造化されたリスクレポートを生成します。

LLM がなくてもアプリは動作します。プロセステーブル、署名、ネットワーク接続、ヒューリスティックアラートは即座に利用可能です。LLM はフラグ付けプロセスの自然言語解説を生成するためにのみ使われます。

### ヒューリスティックルールの例

| 条件 | スコア | フラグ例 |
|------|--------|----------|
| `/tmp/` などの一時ディレクトリから実行 | +0.4 | suspicious execution path |
| コード署名なし | +0.25 | code signature missing |
| `com.apple.*` を名乗るが Apple 系署名でない | +0.5 | masquerading as Apple process |
| CPU > 80% | +0.15 | abnormal CPU usage |
| メモリ > 2GB | +0.10 | abnormal memory usage |
| 不審なポート（4444 など）への接続 | +0.35 | suspicious remote port |
| LaunchAgent 登録 | +0.20 | registered as LaunchAgent |

`risk_score >= 0.3` または `flags.len() >= 2` のプロセスが LLM レビュー対象になります。全体スキャン時は最大 50 件まで、並列数 3 で LLM 判定を行います。

より詳細なスコアリングルール、閾値、プロンプト設計、ヒューリスティック拡張の限界については、`src-tauri/src/analyzer.rs` および `src-tauri/src/llm_client.rs` のソースコードとインラインコメントを参照してください。元の日本語設計書はこのリポジトリには含まれていません。

## ローカル LLM のセットアップ

[Ollama](https://ollama.com) をインストールし、軽量モデルを取得してください。一貫性のあるレポートを得るには **10 億パラメータ（1B）以上のモデル** を推奨します。それより小さいモデルは動作確認には使えますが、テンプレート出力や矛盾した文章が出やすくなります。

```bash
ollama pull qwen2.5:1.5b  # 推奨。高速で日本語も強い
ollama pull gemma3:1b     # 新世代 Gemma
ollama pull llama3.2:1b   # やや大きく性能が高い

# 動作確認のみ（信頼性の低いレポートになりがち）
ollama pull gemma3:270m
```

その後、Settings で **Ollama（local）** を選びます。Ollama が起動していれば、インストール済みモデルが自動的に一覧表示され、プルダウンから選択できます。手動でモデル名を入力することも可能です。

## 稼働負荷

- **プロセス収集**: 軽量。`sysinfo` の更新と `lsof` のパースは通常 1 秒未満で完了します。
- **コード署名チェック**: 最も重い処理。`rayon` で並列化しており、Apple Silicon で約 1,000 プロセスあたり 1〜3 秒程度です。
- **LLM 推論**: 実用上のボトルネック。フラグ付けされたプロセスごとに Ollama/Claude へ 1 リクエストずつ投げます。Apple Silicon 上の `gemma3:270m` で、プロセスあたりおおむね **0.5〜2 秒** かかります。ただし `gemma3:270m` のような極小モデルは信頼性の低いレポートを返すことがあるため、本番の分析には 1B パラメータ以上のモデルを使ってください。
- **メモリ**: フロントエンド＋バックエンドで数十〜数百 MB 程度。負荷の大半は Ollama がロードする LLM モデルです。

要するに、アプリ本体の CPU/メモリ影響は小さく、**LLM のレイテンシが実用上のボトルネック**になります。

## プライバシーとセキュリティに関する注意

- **LLM に送信されるデータ**: プロセスがフラグ付けされた場合、LLM へ送信されるプロンプトには、プロセス名、PID、実行ファイルのパス、**コマンドライン引数全文**、コード署名状態、ネットワーク接続、LaunchAgent の状態、親プロセス、CPU/メモリ使用量、ヒューリスティックフラグが含まれます。コマンドライン引数には、ファイルパス、トークン、認証情報、URL などの機密情報が含まれることがあります。クラウド LLM プロバイダーを有効化したりログを共有したりする前に、この点を考慮してください。
- **Ollama（ローカル）**: Ollama をローカルで実行している限り、すべてのプロセスデータは自分のマシンに留まり、外部サービスへ送信されることはありません。
- **Claude API（クラウド）**: Claude API プロバイダーを有効にすると、上記と同じプロセスデータが Anthropic のサーバーに送信されます。そのリスクを受け入れられる場合のみご利用ください。
- **API キーの保存**: Claude API キーは `~/.config/process-sentry/settings.json` に平文で保存されます。ローカルでの実験用途としては問題ありませんが、これは安全な保存方法ではありません。本番用の API キーは使わず、このファイルを共有しないでください。

## ライセンス

MIT
