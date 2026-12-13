import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

test('シート保護に必要なユーザー情報の権限を明示する', () => {
  // 実行ユーザーの取得に必要な権限がマニフェストから抜けないよう確認します。
  const manifest = JSON.parse(
    readFileSync(new URL('../src/appsscript.json', import.meta.url), 'utf8'),
  );
  assert.ok(
    manifest.oauthScopes.includes(
      'https://www.googleapis.com/auth/userinfo.email',
    ),
  );
});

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
  const copiedTargets = [];
  const sheetApi = (sheet) => ({
    getSheetId: () => sheet.id,
    getName: () => sheet.name,
    setName: (name) => {
      if (sheets.some((item) => item !== sheet && item.name === name))
        throw new Error('同じ名前のシートが存在します。');
      sheet.name = name;
    },
    getIndex: () => sheets.indexOf(sheet) + 1,
    isSheetHidden: () => sheet.hidden,
    hideSheet: () => {
      sheet.hidden = true;
    },
    showSheet: () => {
      sheet.hidden = false;
    },
    getProtections: () =>
      sheet.protected
        ? [
            {
              canEdit: () => true,
              remove: () => {
                sheet.protected = false;
              },
            },
          ]
        : [],
    protect: () => {
      sheet.protected = true;
      return {
        addEditor() {},
        getEditors: () => [],
        removeEditors() {},
        canDomainEdit: () => false,
      };
    },
    copyTo: (target) => {
      if (target !== spreadsheet) {
        copiedTargets.push({ sourceId: sheet.id, target });
        return sheetApi({ ...sheet, id: nextSheetId++ });
      }
      const copy = {
        ...sheet,
        id: nextSheetId++,
        name: `Copy of ${sheet.name}`,
      };
      sheets.push(copy);
      return sheetApi(copy);
    },
    getTabColor: () => (sheet.themeColor ? '#654321' : sheet.color),
    getTabColorObject: () => {
      throw new Error('オブジェクトのタイプが「RgbColor」ではありません。');
    },
    setTabColorObject: (color) => {
      sheet.color = color?.asRgbColor().asHexString() ?? null;
      sheet.themeColor = false;
    },
  });
  const spreadsheet = {
    getId: () => 'current-spreadsheet-id',
    getSheets: () => sheets.map(sheetApi),
    getActiveSheet: () => sheetApi(active),
    setActiveSheet: (sheet) => {
      active = sheets.find((item) => item.id === sheet.getSheetId());
    },
    moveActiveSheet: (index) => {
      sheets.splice(sheets.indexOf(active), 1);
      sheets.splice(index - 1, 0, active);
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
      openById: (id) => ({ id }),
      ProtectionType: { SHEET: 'SHEET' },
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
    Session: {
      getEffectiveUser: () => ({ getEmail: () => 'current@example.com' }),
    },
  });
  vm.runInContext(
    readFileSync(new URL('../dist/Code.js', import.meta.url), 'utf8'),
    context,
  );
  return {
    context,
    sheets,
    properties,
    copiedTargets,
    getLockCount: () => lockCount,
  };
}

test('シートの複製と名前変更をフォルダの表示順に反映する', () => {
  const { context, sheets } = createContext();

  // 元のシートの直後へ複製し、複製後の名前を変更できることを確認します。
  context.createExplorerFolder('業務');
  context.addExplorerSheetToFolder('folder-1', 10);
  const copied = context.duplicateExplorerSheet(10);
  assert.equal(copied.folders[0].sheetIds.length, 2);
  assert.equal(copied.folders[0].sheetIds[0], 10);
  const copyId = copied.folders[0].sheetIds[1];
  assert.equal(copied.sheets[1].id, copyId);
  assert.equal(copied.activeSheetId, 10);
  assert.equal(
    sheets.find((sheet) => sheet.id === copyId).name,
    'Copy of 概要',
  );
  assert.equal(
    context
      .renameExplorerSheet(copyId, '概要の控え')
      .sheets.find((sheet) => sheet.id === copyId).name,
    '概要の控え',
  );
  assert.throws(() => context.renameExplorerSheet(copyId, '概要'));
});

test('シートの保護と非表示を反映する', () => {
  const { context, sheets } = createContext();

  // 保護と再表示を変更します。
  assert.equal(
    context.setExplorerSheetProtected(10, true).sheets[0].protected,
    true,
  );
  assert.equal(
    context.setExplorerSheetProtected(10, false).sheets[0].protected,
    false,
  );
  assert.equal(
    context
      .setExplorerSheetHidden(30, true)
      .sheets.find((sheet) => sheet.id === 30).hidden,
    true,
  );
  assert.equal(
    context
      .setExplorerSheetHidden(30, false)
      .sheets.find((sheet) => sheet.id === 30).hidden,
    false,
  );
  assert.equal(context.getExplorerState().activeSheetId, 10);
  assert.deepEqual(
    sheets.map((sheet) => sheet.id),
    [10, 20, 30],
  );
});

test('別ブックへのコピーは宛先を検証し、元の構成を変更しない', () => {
  const { context, copiedTargets } = createContext();

  // URL からコピー先 ID を取り出し、現在のブックや無効な入力は拒否します。
  const before = context.getExplorerState();
  context.copyExplorerSheetToSpreadsheet(
    10,
    'https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuvwxy/edit',
  );
  assert.equal(copiedTargets[0].target.id, 'abcdefghijklmnopqrstuvwxy');
  assert.deepEqual(
    JSON.parse(JSON.stringify(context.getExplorerState())),
    JSON.parse(JSON.stringify(before)),
  );
  assert.throws(() => context.copyExplorerSheetToSpreadsheet(10, 'invalid'));
  assert.throws(() =>
    context.copyExplorerSheetToSpreadsheet(10, 'current-spreadsheet-id'),
  );
});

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

test('フォルダの表示順だけを変更し、所属シートを保持する', () => {
  const { context, properties } = createContext();

  // 中間のフォルダを末尾へ移し、同じ位置への再移動も許容します。
  let nextFolderId = 0;
  context.Utilities.getUuid = () => 'reorder-' + ++nextFolderId;
  context.createExplorerFolder('一番目');
  context.createExplorerFolder('二番目');
  context.createExplorerFolder('三番目');
  const ids = context.getExplorerState().folders.map((folder) => folder.id);
  context.addExplorerSheetToFolder(ids[1], 10);
  const moved = context.moveExplorerFolder(ids[1], 2);
  assert.deepEqual(
    Array.from(moved.folders, (folder) => folder.id),
    [ids[0], ids[2], ids[1]],
  );
  assert.deepEqual(Array.from(moved.folders[2].sheetIds), [10]);
  assert.deepEqual(
    JSON.parse(properties.get('explorerFolders')).map((folder) => folder.id),
    [ids[0], ids[2], ids[1]],
  );

  // 存在しないフォルダや不正な位置は保存しません。
  assert.throws(
    () => context.moveExplorerFolder('missing', 0),
    /フォルダが見つかりません/,
  );
  assert.throws(() => context.moveExplorerFolder(ids[0], -1), /移動先の位置/);
});

test('未分類を通常フォルダの間と先頭へ移動できる', () => {
  const { context, properties } = createContext();
  let nextFolderId = 0;
  context.Utilities.getUuid = () => 'unassigned-order-' + ++nextFolderId;
  context.createExplorerFolder('一番目');
  context.createExplorerFolder('二番目');
  const ids = context.getExplorerState().folders.map((folder) => folder.id);

  // 未分類を間へ移し、その後に通常フォルダを未分類より後ろへ移します。
  assert.equal(context.getExplorerState().unassignedIndex, 2);
  assert.equal(context.moveExplorerFolder(null, 1).unassignedIndex, 1);
  const moved = context.moveExplorerFolder(ids[0], 2);
  assert.equal(moved.unassignedIndex, 0);
  assert.deepEqual(
    Array.from(moved.folders, (folder) => folder.id),
    [ids[1], ids[0]],
  );
  assert.equal(properties.get('explorerUnassignedIndex'), '0');
  assert.equal(context.moveExplorerFolder(null, 2).unassignedIndex, 2);
  assert.equal(context.deleteExplorerFolder(ids[1]).unassignedIndex, 1);
  assert.equal(context.createExplorerFolder('三番目').unassignedIndex, 2);
});

test('フォルダ名の変更で所属と表示順を維持する', () => {
  const { context, properties, getLockCount } = createContext();

  // 名前だけを前後の空白を除いて保存し、同じフォルダの所属を維持します。
  context.createExplorerFolder('業務');
  context.addExplorerSheetToFolder('folder-1', 10);
  const renamed = context.renameExplorerFolder('folder-1', '  新しい業務  ');
  assert.equal(renamed.folders[0].name, '新しい業務');
  assert.deepEqual(Array.from(renamed.folders[0].sheetIds), [10]);
  assert.equal(
    JSON.parse(properties.get('explorerFolders'))[0].name,
    '新しい業務',
  );

  // 不正な名前と削除済みフォルダは保存せず、ロックを解放します。
  assert.throws(
    () => context.renameExplorerFolder('folder-1', '  '),
    /フォルダ名/,
  );
  assert.throws(
    () => context.renameExplorerFolder('missing', '別名'),
    /フォルダ/,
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
