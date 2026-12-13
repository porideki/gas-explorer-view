import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// 作業ディレクトリに依存せず、リポジトリ内の出力先を確定します。
const root = new URL('../', import.meta.url);
const output = new URL('dist/', root);
const compiler = fileURLToPath(
  new URL('node_modules/typescript/bin/tsc', root),
);

// 古い生成物を削除し、GAS が認識するグローバル関数としてコンパイルします。
await rm(output, { recursive: true, force: true });
execFileSync(
  process.execPath,
  [compiler, '-p', fileURLToPath(new URL('tsconfig.json', root))],
  {
    cwd: fileURLToPath(root),
    stdio: 'inherit',
  },
);

// マニフェストと HTML を GAS のフラットなファイル構成に揃えます。
await mkdir(output, { recursive: true });
await copyFile(
  new URL('src/appsscript.json', root),
  new URL('appsscript.json', output),
);

// 複数の TypeScript から出力したグローバル関数を、GAS 用の1ファイルにまとめます。
const serverFiles = ['types', 'storage', 'state', 'folders', 'sheets', 'Code'];
const serverCode = (
  await Promise.all(
    serverFiles.map((name) => readFile(new URL(`${name}.js`, output), 'utf8')),
  )
).join('\n');
await writeFile(new URL('Code.js', output), serverCode);
for (const name of serverFiles.filter((name) => name !== 'Code')) {
  await rm(new URL(`${name}.js`, output));
}
const client = new URL('src/client/', root);
for (const entry of await readdir(client, { withFileTypes: true })) {
  if (
    entry.isFile() &&
    entry.name.endsWith('.html') &&
    entry.name !== 'Sidebar.html'
  ) {
    await copyFile(new URL(entry.name, client), new URL(entry.name, output));
  }
}

// 分割した画面コードを順番に連結し、GAS へ渡す HTML に埋め込みます。
const sidebarScripts = [
  'state.js',
  'colors.js',
  'dialog.js',
  'status.js',
  'menu.js',
  'sheet.js',
  'drag.js',
  'search.js',
  'view.js',
  'communication.js',
  'events.js',
];
const script = (
  await Promise.all(
    sidebarScripts.map((name) => readFile(new URL(name, client), 'utf8')),
  )
).join('\n');
const style = await readFile(new URL('styles.css', client), 'utf8');
const sidebar = await readFile(new URL('Sidebar.html', client), 'utf8');
if (
  !sidebar.includes('<!-- SIDEBAR_STYLE -->') ||
  !sidebar.includes('<!-- SIDEBAR_SCRIPT -->')
) {
  throw new Error('サイドバーの挿入位置が見つかりません。');
}
await writeFile(
  new URL('Sidebar.html', output),
  sidebar
    .replace('<!-- SIDEBAR_STYLE -->', `<style>\n${style}</style>`)
    .replace('<!-- SIDEBAR_SCRIPT -->', `<script>\n${script}</script>`),
);
