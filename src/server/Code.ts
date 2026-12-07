/** スプレッドシートを開いたときに Explorer のメニューを追加します。 */
function onOpen(): void {
  // サイドバーの起動操作をメニューに登録します。
  SpreadsheetApp.getUi()
    .createMenu('Explorer')
    .addItem('Explorer を開く', 'showExplorer')
    .addToUi();
}

/** Explorer の HTML をスプレッドシートのサイドバーに表示します。 */
function showExplorer(): void {
  // コンテナに紐づく UI としてサイドバーを表示します。
  const html =
    HtmlService.createHtmlOutputFromFile('Sidebar').setTitle('Explorer');
  SpreadsheetApp.getUi().showSidebar(html);
}

type ExplorerFolder = {
  id: string;
  name: string;
  sheetIds: number[];
  color?: string | null;
};
type ExplorerSheet = {
  id: number;
  name: string;
  hidden: boolean;
  color: string | null;
};
type ExplorerState = {
  folders: ExplorerFolder[];
  sheets: ExplorerSheet[];
  unassignedSheetIds: number[];
  activeSheetId: number;
};

const EXPLORER_FOLDERS_KEY = 'explorerFolders';
const EXPLORER_UNASSIGNED_KEY = 'explorerUnassignedSheetIds';

/** ドキュメントに保存したフォルダ構成を読み取ります。 */
function readExplorerFolders(): ExplorerFolder[] {
  // コンテナバインドのドキュメントプロパティを使用します。
  const properties = PropertiesService.getDocumentProperties();
  if (!properties) {
    throw new Error('スプレッドシートの設定を開けません。');
  }
  const saved = properties.getProperty(EXPLORER_FOLDERS_KEY);
  return saved ? (JSON.parse(saved) as ExplorerFolder[]) : [];
}

/** フォルダ構成をドキュメントプロパティに保存します。 */
function writeExplorerFolders(folders: ExplorerFolder[]): void {
  // 読み取り時と同じ保存先を使い、編集結果を全利用者に共有します。
  const properties = PropertiesService.getDocumentProperties();
  if (!properties) {
    throw new Error('スプレッドシートの設定を開けません。');
  }
  properties.setProperty(EXPLORER_FOLDERS_KEY, JSON.stringify(folders));
}

/** 未分類シートの表示順を読み取ります。 */
function readUnassignedOrder(): number[] {
  // 保存がなければ、シートのタブ順を表示時に補完します。
  const properties = PropertiesService.getDocumentProperties();
  if (!properties) {
    throw new Error('スプレッドシートの設定を開けません。');
  }
  const saved = properties.getProperty(EXPLORER_UNASSIGNED_KEY);
  return saved ? (JSON.parse(saved) as number[]) : [];
}

/** 未分類シートの表示順を保存します。 */
function writeUnassignedOrder(sheetIds: number[]): void {
  // フォルダの所属と同じドキュメントへ順序を保存します。
  const properties = PropertiesService.getDocumentProperties();
  if (!properties) {
    throw new Error('スプレッドシートの設定を開けません。');
  }
  properties.setProperty(EXPLORER_UNASSIGNED_KEY, JSON.stringify(sheetIds));
}

/** シートのタブ色を、色選択欄で扱える RGB 文字列へ変換します。 */
function getExplorerTabColor(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): string | null {
  // タブ色がテーマ色の場合は、現在のテーマに対応する実際の色を取得します。
  const color = sheet.getTabColorObject();
  if (!color) return null;
  if (color.getColorType() === SpreadsheetApp.ColorType.THEME) {
    const theme = spreadsheet.getSpreadsheetTheme();
    if (!theme) return null;
    return theme
      .getConcreteColor(color.asThemeColor().getThemeColorType())
      .asRgbColor()
      .asHexString();
  }
  return color.asRgbColor().asHexString();
}

/** サイドバーに表示するシート一覧とフォルダ構成を返します。 */
function getExplorerState(): ExplorerState {
  // アクティブなスプレッドシートから、タブ順のシート情報を取得します。
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = spreadsheet.getSheets().map((sheet) => ({
    id: sheet.getSheetId(),
    name: sheet.getName(),
    hidden: sheet.isSheetHidden(),
    color: getExplorerTabColor(sheet, spreadsheet),
  }));
  const sheetIds = new Set(sheets.map((sheet) => sheet.id));

  // 削除済みのシート ID を画面から除き、保存済みの構成は変更しません。
  const folders = readExplorerFolders().map((folder) => ({
    ...folder,
    sheetIds: folder.sheetIds.filter((id) => sheetIds.has(id)),
  }));
  const assignedIds = new Set(folders.flatMap((folder) => folder.sheetIds));
  const unassignedSheetIds = readUnassignedOrder().filter(
    (id) => sheetIds.has(id) && !assignedIds.has(id),
  );
  sheets.forEach((sheet) => {
    if (!assignedIds.has(sheet.id) && !unassignedSheetIds.includes(sheet.id)) {
      unassignedSheetIds.push(sheet.id);
    }
  });
  return {
    folders,
    sheets,
    unassignedSheetIds,
    activeSheetId: spreadsheet.getActiveSheet().getSheetId(),
  };
}

/** 新しいフォルダを作成して一覧を返します。 */
function createExplorerFolder(name: string): ExplorerState {
  // 名前の空白と長さを検証してから、保存処理を直列化します。
  const normalized = typeof name === 'string' ? name.trim() : '';
  if (!normalized || normalized.length > 100) {
    throw new Error('フォルダ名は1～100文字で入力してください。');
  }
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const folders = readExplorerFolders();
    folders.push({ id: Utilities.getUuid(), name: normalized, sheetIds: [] });
    writeExplorerFolders(folders);
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** フォルダの彩色を保存し、全利用者に共有します。 */
function setExplorerFolderColor(
  folderId: string,
  color: string | null,
): ExplorerState {
  // 色を検証し、他の分類操作と同じロック内で保存します。
  if (color !== null && !/^#[0-9a-fA-F]{6}$/.test(color)) {
    throw new Error('色は #RRGGBB 形式で指定してください。');
  }
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const folders = readExplorerFolders();
    const folder = folders.find((item) => item.id === folderId);
    if (!folder) throw new Error('フォルダが見つかりません。');
    folder.color = color;
    writeExplorerFolders(folders);
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** シートのタブ色を更新し、サイドバーへ最新状態を返します。 */
function setExplorerSheetColor(
  sheetId: number,
  color: string | null,
): ExplorerState {
  // 色とシート ID を検証してから、タブの実体へ反映します。
  if (color !== null && !/^#[0-9a-fA-F]{6}$/.test(color)) {
    throw new Error('色は #RRGGBB 形式で指定してください。');
  }
  const sheet = SpreadsheetApp.getActiveSpreadsheet()
    .getSheets()
    .find((item) => item.getSheetId() === sheetId);
  if (!sheet) throw new Error('シートが見つかりません。');
  sheet.setTabColorObject(
    color === null
      ? null
      : SpreadsheetApp.newColor().setRgbColor(color).build(),
  );
  return getExplorerState();
}

/** 新しいシートを作成し、指定したフォルダへ追加します。 */
function createExplorerSheetInFolder(
  folderId: string,
  name: string,
): ExplorerState {
  // シート名を検証し、フォルダの確認から所属の保存まで直列化します。
  const normalized = typeof name === 'string' ? name.trim() : '';
  if (!normalized || normalized.length > 100) {
    throw new Error('シート名は1～100文字で入力してください。');
  }
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const folders = readExplorerFolders();
    const target = folders.find((folder) => folder.id === folderId);
    if (!target) throw new Error('フォルダが見つかりません。');

    // スプレッドシート上に実体を作り、その ID をフォルダの末尾に保存します。
    const sheet = SpreadsheetApp.getActiveSpreadsheet().insertSheet(normalized);
    target.sheetIds.push(sheet.getSheetId());
    writeExplorerFolders(folders);
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** 指定したシートをフォルダに追加して一覧を返します。 */
function addExplorerSheetToFolder(
  folderId: string,
  sheetId: number,
): ExplorerState {
  // 現在存在するシートと、保存済みのフォルダ ID のみを受け付けます。
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (
    !spreadsheet.getSheets().some((sheet) => sheet.getSheetId() === sheetId)
  ) {
    throw new Error('シートが見つかりません。');
  }
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const folders = readExplorerFolders();
    const target = folders.find((folder) => folder.id === folderId);
    if (!target) {
      throw new Error('フォルダが見つかりません。');
    }

    // 同じシートが複数箇所に表示されないよう、以前の所属から外します。
    folders.forEach((folder) => {
      folder.sheetIds = folder.sheetIds.filter((id) => id !== sheetId);
    });
    target.sheetIds.push(sheetId);
    writeExplorerFolders(folders);
    writeUnassignedOrder(readUnassignedOrder().filter((id) => id !== sheetId));
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** シートをフォルダから外して一覧へ戻します。 */
function removeExplorerSheetFromFolder(sheetId: number): ExplorerState {
  // 既存の操作も未分類への移動として扱います。
  return moveExplorerSheet(sheetId, null, Number.MAX_SAFE_INTEGER);
}

/** フォルダを削除し、配下のシートを未分類に戻します。 */
function deleteExplorerFolder(folderId: string): ExplorerState {
  // 所属と未分類の順序を同じロック内で更新します。
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const folders = readExplorerFolders();
    const index = folders.findIndex((folder) => folder.id === folderId);
    if (index < 0) throw new Error('フォルダが見つかりません。');
    const [removed] = folders.splice(index, 1);
    const unassigned = getExplorerState().unassignedSheetIds;
    removed.sheetIds.forEach((id) => {
      if (!unassigned.includes(id)) unassigned.push(id);
    });
    writeExplorerFolders(folders);
    writeUnassignedOrder(unassigned);
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** シートをフォルダ間または未分類へ移動し、表示順を保存します。 */
function moveExplorerSheet(
  sheetId: number,
  folderId: string | null,
  targetIndex: number,
): ExplorerState {
  // シートと移動先を照合し、表示順を同じロック内で更新します。
  if (!Number.isInteger(targetIndex) || targetIndex < 0) {
    throw new Error('移動先の位置が正しくありません。');
  }
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const state = getExplorerState();
    if (!state.sheets.some((sheet) => sheet.id === sheetId)) {
      throw new Error('シートが見つかりません。');
    }
    // 表示中の一覧と同じ配列を使い、削除済みシートを挿入位置に数えません。
    const folders = state.folders;
    const target =
      folderId === null
        ? null
        : folders.find((folder) => folder.id === folderId);
    if (folderId !== null && !target) {
      throw new Error('フォルダが見つかりません。');
    }
    folders.forEach((folder) => {
      folder.sheetIds = folder.sheetIds.filter((id) => id !== sheetId);
    });
    const unassigned = state.unassignedSheetIds.filter((id) => id !== sheetId);
    const destination = target ? target.sheetIds : unassigned;
    destination.splice(Math.min(targetIndex, destination.length), 0, sheetId);
    writeExplorerFolders(folders);
    writeUnassignedOrder(unassigned);
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** スプレッドシート上のシートを削除し、Explorer の所属を整理します。 */
function deleteExplorerSheet(sheetId: number): ExplorerState {
  // 削除対象の実在を確認し、実体を削除してから保存済みの ID を除きます。
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet
    .getSheets()
    .find((item) => item.getSheetId() === sheetId);
  if (!sheet) throw new Error('シートが見つかりません。');
  spreadsheet.deleteSheet(sheet);

  // 他の利用者による分類変更と衝突しないようロックします。
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const folders = readExplorerFolders();
    folders.forEach((folder) => {
      folder.sheetIds = folder.sheetIds.filter((id) => id !== sheetId);
    });
    writeExplorerFolders(folders);
    writeUnassignedOrder(readUnassignedOrder().filter((id) => id !== sheetId));
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** 指定されたシートへ移動し、更新後の一覧を返します。 */
function activateExplorerSheet(sheetId: number): ExplorerState {
  // リクエスト時点のシート ID を照合し、隠しシートへの移動を防ぎます。
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet
    .getSheets()
    .find((item) => item.getSheetId() === sheetId);
  if (!sheet || sheet.isSheetHidden()) {
    throw new Error('移動できるシートが見つかりません。');
  }

  // シートを選択してから、最新の状態をサイドバーへ返します。
  spreadsheet.setActiveSheet(sheet);
  return getExplorerState();
}
