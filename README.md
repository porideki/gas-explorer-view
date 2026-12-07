# GAS Explorer view

Google スプレッドシートに、折りたたみ可能なナビゲーションを追加する Google Apps Script プロジェクトです。

サイドバーでシートを一覧し、フォルダへの分類とシートへの移動ができます。

## 使い方

- 見出し右の「＋」で一覧上のフォルダを作成します。フォルダ名は1～100文字です。
- フォルダ右の「＋」を押して名前を入力すると、そのフォルダ内に新しいシートを作成できます。
- シート名を押すと、そのシートへ移動します。非表示のシートは一覧に表示しますが、移動はできません。
- フォルダ左の矢印でシート一覧を折りたためます。シート左のハンドルをドラッグし、フォルダまたは未分類の一覧や見出しへドロップすると、表示順と所属を変更できます。
- フォルダの「×」は確認後にフォルダだけを削除し、中のシートを未分類へ戻します。シートの「×」は確認後にスプレッドシート上のシート自体を削除します。
- シートの追加・削除・名前変更や他の利用者の分類変更は、サイドバー表示中に約15秒ごと、またはサイドバーへ戻った際に自動で反映します。「更新」でも即時に確認できます。

自動確認中もサイドバーの操作は継続できます。新しいシート名を入力中に変更が届いた場合は、入力を閉じてから一覧に反映します。

フォルダ構成と表示順はスプレッドシートに紐づくスクリプト設定に保存し、利用者間で共有します。折りたたみ状態はサイドバーを開いている間だけ保持します。分類と並べ替えはシートの実体やタブ順を変更しません。

Google スプレッドシートの変更トリガーはシートの追加・削除を検知できますが、開いている HTML サイドバーへ直接通知できません。このため、サイドバーから最新状態を定期取得します。

## 採用ツール

| ツール                  | 用途・選定理由                                                   |
| ----------------------- | ---------------------------------------------------------------- |
| Node.js 24 / pnpm       | 開発用ランタイムと依存管理。GAS 上では V8 が実行します           |
| TypeScript / GAS 型定義 | GAS API の補完と静的な型検証                                     |
| clasp                   | Google 公式の Apps Script 同期 CLI。プロジェクト内に固定して導入 |
| Prettier / EditorConfig | TypeScript・HTML・設定・文書の書式統一                           |
| GitHub Actions          | プッシュと PR 時の型検証・書式検証・ビルド                       |

初期段階ではフレームワークやバンドラーを導入せず、TypeScript をグローバル関数へ変換します。サーバーの `import` / `export` は使わず、依存モジュールが必要になった時点でバンドラーの導入を検討します。

## ローカルセットアップ

1. `mise.toml` に指定した Node.js と pnpm を用意します。mise を利用する場合は `mise install` で両方を導入できます。手動の場合は Node.js 導入後に `npm install --global pnpm@12.26.0` を実行します。
2. `pnpm install --frozen-lockfile` で開発依存をインストールします。
3. `pnpm run check` で型・書式・ビルドを検証します。

依存関係は `pnpm-lock.yaml` で固定します。追加には `pnpm add -D <パッケージ名>` を使い、ロックファイルもコミットしてください。npm のロックファイルは併用しません。

VS Code では推奨拡張をインストールし、TypeScript のワークスペースバージョンを使用してください。

## スプレッドシートへの接続

1. 開発用スプレッドシートの「拡張機能 → Apps Script」を開き、コンテナバインドのプロジェクトを作成します。
2. Apps Script の「プロジェクトの設定」からスクリプト ID を取得します。スプレッドシート ID とは異なります。
3. `.clasp.json.example` を `.clasp.json` にコピーし、`scriptId` を設定します。`rootDir` は `dist` のままにします。
4. [Apps Script のユーザー設定](https://script.google.com/home/usersettings)で Apps Script API を有効にします。
5. `pnpm run clasp login` で Google アカウントにログインします。
6. `pnpm run build`、`pnpm run clasp show-file-status` で同期対象を確認します。
7. `pnpm run push` で同期します。既存コードを上書きするため、新規の開発用プロジェクトを使用してください。
8. スプレッドシートを再読み込みし、「Explorer → Explorer を開く」を選択します。初回は認可が必要です。

コンテナバインドのサイドバーには Web アプリのデプロイは不要です。Google アカウントの認証、プロジェクトの作成、同期は利用者が実施します。clasp の認証仕様が変わる場合は[公式の認証手順](https://github.com/google/clasp#authorization)を参照してください。

`.clasp.json` と認証情報は Git 管理対象外です。CI から Google への同期は行いません。`clasp pull` の取得先は生成物の `dist` になるため、リモート編集は自動ではソースに反映されません。通常はローカルソースを編集してください。

## コマンド

| コマンド             | 内容                                  |
| -------------------- | ------------------------------------- |
| `pnpm run build`     | `dist` を再生成                       |
| `pnpm run typecheck` | TypeScript の型検証                   |
| `pnpm run format`    | 書式の自動修正                        |
| `pnpm run check`     | 型・書式・ビルド・テストの一括検証    |
| `pnpm run push`      | 検証後に GAS へ同期                   |
| `pnpm run open`      | 接続した Apps Script エディターを開く |

## ディレクトリ

- `src/server/`: GAS 上で実行する TypeScript
- `src/client/`: サイドバーの HTML（直下の HTML をビルドでコピー）
- `src/appsscript.json`: V8・タイムゾーン・必要権限
- `scripts/`: ローカル開発スクリプト
- `dist/`: clasp で同期する生成物（編集・コミット不要）

## 動作確認

ローカルと CI では `pnpm run check` を実行します。Google 側では、メニューとサイドバーの表示、初回認可、フォルダ作成、フォルダ内への新規シート作成、シートの分類と移動を開発用スプレッドシートで確認してください。GAS API の実動作はローカルの型検証だけでは保証されません。

## 参考

- [clasp 公式リポジトリ](https://github.com/google/clasp)
- [HTML Service](https://developers.google.com/apps-script/guides/html)
- [スプレッドシートのサイドバー](https://developers.google.com/apps-script/guides/dialogs)

## ライセンス

[MIT](LICENSE)
