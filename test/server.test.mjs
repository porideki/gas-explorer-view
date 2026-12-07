import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/** GAS の API を最小限再現し、生成したサーバーコードを実行します。 */
function createContext() {
  // 保存先とシートをテストごとに初期化します。
  const properties = new Map();
  const sheets = [
    { id: 10, name: '概要', hidden: false },
    { id: 20, name: '非表示', hidden: true },
    { id: 30, name: '明細', hidden: false },
  ];
  let active = sheets[0];
  const spreadsheet = {
    getSheets: () =>
      sheets.map((sheet) => ({
        getSheetId: () => sheet.id,
        getName: () => sheet.name,
        isSheetHidden: () => sheet.hidden,
      })),
    getActiveSheet: () => ({ getSheetId: () => active.id }),
    setActiveSheet: (sheet) => {
      active = sheets.find((item) => item.id === sheet.getSheetId());
    },
    deleteSheet: (sheet) => {
      const index = sheets.findIndex((item) => item.id === sheet.getSheetId());
      if (index < 0 || sheets.length === 1)
        throw new Error('シートを削除できません。');
      sheets.splice(index, 1);
      if (active.id === sheet.getSheetId()) active = sheets[0];
    },
  };

  // ドキュメントプロパティとロックの呼び出し結果を記録します。
  let lockCount = 0;
  const context = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet },
    PropertiesService: {
      getDocumentProperties: () => ({
        getProperty: (key) => properties.get(key) ?? null,
        setProperty: (key, value) => properties.set(key, value),
      }),
    },
    LockService: {
      getDocumentLock: () => ({
        waitLock: () => {
          lockCount += 1;
        },
        releaseLock: () => {
          lockCount -= 1;
        },
      }),
    },
    Utilities: { getUuid: () => 'folder-1' },
  });
  vm.runInContext(
    readFileSync(new URL('../dist/Code.js', import.meta.url), 'utf8'),
    context,
  );
  return { context, sheets, properties, getLockCount: () => lockCount };
}

test('フォルダへの追加、移動、除外とシートへの移動', () => {
  const { context, getLockCount } = createContext();

  // 新規フォルダにシートを追加し、未分類から消える構成を確認します。
  const created = context.createExplorerFolder('  業務  ');
  assert.equal(created.folders[0].name, '業務');
  assert.equal(created.folders[0].id, 'folder-1');
  const added = context.addExplorerSheetToFolder('folder-1', 30);
  assert.deepEqual(Array.from(added.folders[0].sheetIds), [30]);

  // シートの選択とフォルダからの除外を確認します。
  assert.equal(context.activateExplorerSheet(30).activeSheetId, 30);
  assert.equal(
    context.removeExplorerSheetFromFolder(30).folders[0].sheetIds.length,
    0,
  );
  assert.equal(getLockCount(), 0);
});

test('無効な入力、削除済みシート、非表示シートを処理する', () => {
  const { context, sheets } = createContext();

  // 存在しない ID と不正な名前は保存しません。
  assert.throws(() => context.createExplorerFolder('   '), /フォルダ名/);
  context.createExplorerFolder('分類');
  assert.throws(
    () => context.addExplorerSheetToFolder('missing', 10),
    /フォルダ/,
  );
  assert.throws(
    () => context.addExplorerSheetToFolder('folder-1', 999),
    /シート/,
  );
  assert.throws(() => context.activateExplorerSheet(20), /移動できるシート/);

  // 削除されたシートは表示から除き、保存した所属は維持します。
  context.addExplorerSheetToFolder('folder-1', 30);
  sheets.pop();
  assert.equal(context.getExplorerState().folders[0].sheetIds.length, 0);
});

test('フォルダ間の並べ替えと削除を保存する', () => {
  const { context, sheets, getLockCount } = createContext();

  // 同じフォルダ内、未分類、別フォルダへの移動順を確認します。
  context.createExplorerFolder('分類');
  context.addExplorerSheetToFolder('folder-1', 10);
  context.addExplorerSheetToFolder('folder-1', 30);
  assert.deepEqual(
    Array.from(
      context.moveExplorerSheet(30, 'folder-1', 0).folders[0].sheetIds,
    ),
    [30, 10],
  );
  assert.deepEqual(
    Array.from(context.moveExplorerSheet(10, null, 0).unassignedSheetIds),
    [10, 20],
  );

  // フォルダ削除ではシート実体を維持し、シート削除では実体を取り除きます。
  const deletedFolder = context.deleteExplorerFolder('folder-1');
  assert.equal(deletedFolder.folders.length, 0);
  assert.deepEqual(Array.from(deletedFolder.unassignedSheetIds), [10, 20, 30]);
  context.deleteExplorerSheet(20);
  assert.deepEqual(
    sheets.map((sheet) => sheet.id),
    [10, 30],
  );
  assert.equal(getLockCount(), 0);
});

test('外部で削除されたシートを挟むフォルダでも表示順に並べ替える', () => {
  const { context, sheets, properties } = createContext();

  // フォルダの中央にあったシートだけを、Explorer 以外から削除します。
  context.createExplorerFolder('分類');
  [10, 20, 30].forEach((id) =>
    context.addExplorerSheetToFolder('folder-1', id),
  );
  sheets.splice(1, 1);
  assert.deepEqual(
    Array.from(context.getExplorerState().folders[0].sheetIds),
    [10, 30],
  );

  // 画面上の末尾へ移動した結果と保存した順序が一致することを確認します。
  const moved = context.moveExplorerSheet(10, 'folder-1', 1);
  assert.deepEqual(Array.from(moved.folders[0].sheetIds), [30, 10]);
  assert.deepEqual(
    JSON.parse(properties.get('explorerFolders'))[0].sheetIds,
    [30, 10],
  );
});
