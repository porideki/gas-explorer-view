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

type ExplorerFolder = { id: string; name: string; sheetIds: number[] };
type ExplorerSheet = { id: number; name: string; hidden: boolean };
type ExplorerState = {
  folders: ExplorerFolder[];
  sheets: ExplorerSheet[];
  activeSheetId: number;
};

const EXPLORER_FOLDERS_KEY = 'explorerFolders';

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

/** サイドバーに表示するシート一覧とフォルダ構成を返します。 */
function getExplorerState(): ExplorerState {
  // アクティブなスプレッドシートから、タブ順のシート情報を取得します。
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = spreadsheet.getSheets().map((sheet) => ({
    id: sheet.getSheetId(),
    name: sheet.getName(),
    hidden: sheet.isSheetHidden(),
  }));
  const sheetIds = new Set(sheets.map((sheet) => sheet.id));

  // 削除済みのシート ID を画面から除き、保存済みの構成は変更しません。
  const folders = readExplorerFolders().map((folder) => ({
    ...folder,
    sheetIds: folder.sheetIds.filter((id) => sheetIds.has(id)),
  }));
  return {
    folders,
    sheets,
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
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** シートをフォルダから外して一覧へ戻します。 */
function removeExplorerSheetFromFolder(sheetId: number): ExplorerState {
  // フォルダ構成の更新を直列化し、対象の ID のみを除外します。
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const folders = readExplorerFolders();
    folders.forEach((folder) => {
      folder.sheetIds = folder.sheetIds.filter((id) => id !== sheetId);
    });
    writeExplorerFolders(folders);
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
