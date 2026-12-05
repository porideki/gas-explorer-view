import { copyFile, mkdir, readdir, rm } from 'node:fs/promises';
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
const client = new URL('src/client/', root);
for (const entry of await readdir(client, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.html')) {
    await copyFile(new URL(entry.name, client), new URL(entry.name, output));
  }
}
