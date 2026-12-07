import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/** GAS の API を最小限再現し、生成したサーバーコードを実行します。 */
function createContext() {
  // 保存先とシートをテストごとに初期化します。
  const properties = new Map();
  const sheets = [
    { id: 10, name: '概要', hidden: false, color: null },
    { id: 20, name: '非表示', hidden: true, color: null },
    { id: 30, name: '明細', hidden: false, color: null },
  ];
  let active = sheets[0];
  let nextSheetId = 40;
  const spreadsheet = {
    getSheets: () =>
      sheets.map((sheet) => ({
        getSheetId: () => sheet.id,
        getName: () => sheet.name,
        isSheetHidden: () => sheet.hidden,
        getTabColorObject: () =>
          sheet.color === null
            ? null
            : sheet.themeColor
              ? {
                  getColorType: () => 'THEME',
                  asThemeColor: () => ({ getThemeColorType: () => 'ACCENT1' }),
                }
              : {
                  getColorType: () => 'RGB',
                  asRgbColor: () => ({ asHexString: () => sheet.color }),
                },
        setTabColorObject: (color) => {
          sheet.color = color?.asRgbColor().asHexString() ?? null;
          sheet.themeColor = false;
        },
      })),
    getActiveSheet: () => ({ getSheetId: () => active.id }),
    getSpreadsheetTheme: () => ({
      getConcreteColor: () => ({
        asRgbColor: () => ({ asHexString: () => '#654321' }),
      }),
    }),
    setActiveSheet: (sheet) => {
      active = sheets.find((item) => item.id === sheet.getSheetId());
    },
    insertSheet: (name) => {
      if (sheets.some((sheet) => sheet.name === name)) {
        throw new Error('同じ名前のシートが存在します。');
      }
      const sheet = { id: nextSheetId++, name, hidden: false, color: null };
      sheets.push(sheet);
      active = sheet;
      return { getSheetId: () => sheet.id };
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
    SpreadsheetApp: {
      getActiveSpreadsheet: () => spreadsheet,
      ColorType: { RGB: 'RGB', THEME: 'THEME' },
      newColor: () => ({
        setRgbColor(color) {
          this.color = color;
          return this;
        },
        build() {
          return {
            asRgbColor: () => ({ asHexString: () => this.color }),
          };
        },
      }),
    },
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

test('フォルダ内に新規シートを作成して所属を保存する', () => {
  const { context, sheets, properties, getLockCount } = createContext();

  // 作成したシートが実体とフォルダの両方に存在し、未分類には現れないことを確認します。
  context.createExplorerFolder('業務');
  const created = context.createExplorerSheetInFolder(
    'folder-1',
    '  新規シート  ',
  );
  assert.equal(sheets.at(-1).name, '新規シート');
  assert.deepEqual(Array.from(created.folders[0].sheetIds), [40]);
  assert.equal(created.unassignedSheetIds.includes(40), false);
  assert.equal(created.activeSheetId, 40);
  assert.deepEqual(
    JSON.parse(properties.get('explorerFolders'))[0].sheetIds,
    [40],
  );

  // 不正な名前、存在しないフォルダ、重複名ではシートを増やしません。
  assert.throws(
    () => context.createExplorerSheetInFolder('folder-1', '  '),
    /シート名/,
  );
  assert.throws(
    () => context.createExplorerSheetInFolder('missing', '別シート'),
    /フォルダ/,
  );
  assert.throws(
    () => context.createExplorerSheetInFolder('folder-1', '新規シート'),
    /同じ名前/,
  );
  assert.equal(sheets.length, 4);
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

test('フォルダ色を保存し、シート色をタブと双方向に同期する', () => {
  const { context, sheets, properties, getLockCount } = createContext();

  // フォルダ色は保存設定から、シート色はタブの実体から読み取ります。
  context.createExplorerFolder('分類');
  assert.equal(
    context.setExplorerFolderColor('folder-1', '#aBc123').folders[0].color,
    '#aBc123',
  );
  assert.equal(
    JSON.parse(properties.get('explorerFolders'))[0].color,
    '#aBc123',
  );
  assert.equal(
    context.setExplorerSheetColor(10, '#123456').sheets[0].color,
    '#123456',
  );
  assert.equal(sheets[0].color, '#123456');
  sheets[0].color = '#abcdef';
  assert.equal(context.getExplorerState().sheets[0].color, '#abcdef');
  sheets[0].themeColor = true;
  assert.equal(context.getExplorerState().sheets[0].color, '#654321');

  // 色の解除と無効な入力の拒否を確認します。
  assert.equal(context.setExplorerSheetColor(10, null).sheets[0].color, null);
  assert.equal(
    context.setExplorerFolderColor('folder-1', null).folders[0].color,
    null,
  );
  assert.throws(() => context.setExplorerSheetColor(10, 'red'), /色/);
  assert.throws(
    () => context.setExplorerFolderColor('missing', '#123456'),
    /フォルダ/,
  );
  assert.equal(getLockCount(), 0);
});
