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
