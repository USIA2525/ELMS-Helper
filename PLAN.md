# Moodle / ELMS Helper — 設計書

## 1. コンセプト
任意の Moodle 系 LMS（学習管理システム）の課題確認・締切管理の使いにくさを、ブラウザ拡張機能で安全かつ軽量に改善する。
インストール時はホスト権限を一切要求せず、ユーザーが許可した Moodle サイトのみで `optional_host_permissions` を使って動作する。

## 2. アーキテクチャ
1. **API + DOM のハイブリッド取得方式**
   - Moodle 標準 AJAX（`core_calendar_get_action_events_by_timesort` + `core_calendar_get_calendar_upcoming_view` フォールバック）と、セレクタ非依存 DOM スキャナを統合。
   - `sesskey` は DOM 内の `input[name="sesskey"]` やログアウトリンクから安全に抽出し、`MAIN` ワールド注入を回避。
2. **ゼロ権限 Google カレンダー連携**
   - Google Calendar API（OAuth）を使わず、テンプレート URL 方式と RFC 5545 準拠 `.ics` 一括エクスポートを採用。「外部送信ゼロ」方針を完全に維持。
3. **完全汎用 Moodle 対応（`optional_host_permissions`）**
   - ポップアップのワンクリック有効化ボタン（`activeTab`）または設定画面から任意の Moodle URL を登録し、`chrome.scripting.registerContentScripts` で動的登録。
4. **ローカルキャッシュ駆動の締切通知**
   - LMS 閲覧時に課題メタデータ（タイトル・科目・締切日時・URL のみ）を `chrome.storage.local` にキャッシュし、`chrome.alarms`（15分周期）で 24h / 6h / 1h 前の通知とバッジ件数を更新。
5. **Shadow DOM 隔離＋早期テーマ適用**
   - ダッシュボード集約ウィジェットは Shadow DOM 内に構築し、Moodle の Bootstrap CSS と隔離。
   - ダークモードは `document_start` の軽量スクリプトでクラスを先行付与し、ライト／ダーク／自動を即時切替可能。

## 3. セキュリティ・プライバシー原則
- 外部サーバー通信なし（`chrome.storage.local` のみ使用）
- 自動提出・自動ログイン・フォーム操作は一切実装しない
- 成績・提出本文・認証情報には一切アクセス・保存しない
- 全機能に独立した `try/catch`（Fail-Open）を設け、元ページを壊さない
