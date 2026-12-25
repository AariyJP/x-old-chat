# AGENTS.md

このプロジェクトは、X公式チャットの入力中通知と既読通知を送信しない Chromium 拡張機能です。

- esbuild + TypeScript、Manifest V3。独自UI・暗号鍵管理・外部サーバーは使用しない。
- `lib/install.ts` は package.json の manifest で静的に登録し、`document_start`、`MAIN` world で動作する。X公式UIのDOM・ルーティングは変更しない。
- 入力中通知は `chat-ws.x.com/ws` への Thrift Binary の Message / MessageEvent / MessageEventDetail (フィールド 1 / 7 / 6) のみ遮断する。
- 既読通知は `SendMessageEventMutation` の Base64 エンコード済み MessageEvent の detail (7) / markConversationReadEvent (12) のみ遮断する。
- `lib/read-state.ts` は既知の `LastSeenSendHandlerImpl` の自動既読処理のみを止め、未読表示を維持する。内部構造が一致しない場合は変更しない。
- 未知・破損データや他のイベントはそのまま通す。サイズのみで判定しない。
- メッセージ送受信、暗号化、相手側の入力中・既読表示、未読にする操作は変更しない。
- 拡張機能の権限は `https://x.com/*` の content script のみに限定する。
- `pnpm test`、`pnpm typecheck`、`pnpm build` で検証する。
