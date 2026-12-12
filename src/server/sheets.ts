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

/** ID から現在のブックにあるシートを取得します。 */
function findExplorerSheet(
  sheetId: number,
): GoogleAppsScript.Spreadsheet.Sheet {
  const sheet = SpreadsheetApp.getActiveSpreadsheet()
    .getSheets()
    .find((item) => item.getSheetId() === sheetId);
  if (!sheet) throw new Error('シートが見つかりません。');
  return sheet;
}

/** シート名を変更します。 */
function renameExplorerSheet(sheetId: number, name: string): ExplorerState {
  // 空白のみの入力と長すぎる名前を弾き、実際の重複判定は Sheets に任せます。
  const normalized = typeof name === 'string' ? name.trim() : '';
  if (!normalized || normalized.length > 100) {
    throw new Error('シート名は1～100文字で入力してください。');
  }
  findExplorerSheet(sheetId).setName(normalized);
  return getExplorerState();
}

/** シートを現在のブックに複製し、元と同じフォルダへ配置します。 */
function duplicateExplorerSheet(sheetId: number): ExplorerState {
  // 複製と分類保存を直列化し、複製を元のシートの直後へ置きます。
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const source = findExplorerSheet(sheetId);
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const copied = source.copyTo(spreadsheet);
    const previous = spreadsheet.getActiveSheet();
    spreadsheet.setActiveSheet(copied);
    try {
      spreadsheet.moveActiveSheet(source.getIndex() + 1);
    } finally {
      if (previous.getSheetId() !== copied.getSheetId())
        spreadsheet.setActiveSheet(previous);
    }
    const state = getExplorerState();
    const folder = state.folders.find((item) =>
      item.sheetIds.includes(sheetId),
    );
    if (folder) {
      folder.sheetIds = folder.sheetIds.filter(
        (id) => id !== copied.getSheetId(),
      );
      folder.sheetIds.splice(
        folder.sheetIds.indexOf(sheetId) + 1,
        0,
        copied.getSheetId(),
      );
      writeExplorerFolders(state.folders);
    } else {
      const unassigned = state.unassignedSheetIds.filter(
        (id) => id !== copied.getSheetId(),
      );
      unassigned.splice(
        unassigned.indexOf(sheetId) + 1,
        0,
        copied.getSheetId(),
      );
      writeUnassignedOrder(unassigned);
    }
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** 指定した別のスプレッドシートへシートをコピーします。 */
function copyExplorerSheetToSpreadsheet(
  sheetId: number,
  targetUrl: string,
): ExplorerState {
  // ID と URL のどちらでも受け取り、コピー先を開ける権限を確認します。
  const input = typeof targetUrl === 'string' ? targetUrl.trim() : '';
  const match = input.match(/\/spreadsheets\/d\/([\w-]+)/);
  const targetId = match ? match[1] : /^[\w-]{25,}$/.test(input) ? input : '';
  if (!targetId)
    throw new Error(
      'コピー先のスプレッドシートの URL または ID を入力してください。',
    );
  const current = SpreadsheetApp.getActiveSpreadsheet();
  if (targetId === current.getId())
    throw new Error(
      '同じブックへのコピーには「コピーを作成」を使用してください。',
    );
  findExplorerSheet(sheetId).copyTo(SpreadsheetApp.openById(targetId));
  return getExplorerState();
}

/** シート保護を追加または解除します。 */
function setExplorerSheetProtected(
  sheetId: number,
  protectedState: boolean,
): ExplorerState {
  // 新規保護では現在の利用者だけに編集を許し、既存保護は編集権限がある場合だけ解除します。
  const sheet = findExplorerSheet(sheetId);
  const protections = sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET);
  if (protectedState && protections.length === 0) {
    const protection = sheet.protect();
    protection.addEditor(Session.getEffectiveUser());
    protection.removeEditors(
      protection
        .getEditors()
        .filter(
          (editor) =>
            editor.getEmail() !== Session.getEffectiveUser().getEmail(),
        ),
    );
    if (protection.canDomainEdit()) protection.setDomainEdit(false);
  } else if (!protectedState) {
    protections.forEach((protection) => {
      if (!protection.canEdit())
        throw new Error('このシートの保護を解除する権限がありません。');
      protection.remove();
    });
  }
  return getExplorerState();
}

/** シートの表示状態を変更します。 */
function setExplorerSheetHidden(
  sheetId: number,
  hidden: boolean,
): ExplorerState {
  // 最後の表示シートなど、Sheets 側が許可しない状態はそのまま例外として返します。
  const sheet = findExplorerSheet(sheetId);
  if (hidden) sheet.hideSheet();
  else sheet.showSheet();
  return getExplorerState();
}

/** メインビューのタブ順でシートを左右に一つ動かします。 */
function moveExplorerSheetTab(
  sheetId: number,
  direction: number,
): ExplorerState {
  // 移動対象を一時的にアクティブにし、元の選択シートを戻します。
  if (direction !== -1 && direction !== 1)
    throw new Error('移動方向が正しくありません。');
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = findExplorerSheet(sheetId);
  const targetIndex = sheet.getIndex() + direction;
  if (targetIndex < 1 || targetIndex > spreadsheet.getSheets().length) {
    throw new Error('これ以上移動できません。');
  }
  const previous = spreadsheet.getActiveSheet();
  spreadsheet.setActiveSheet(sheet);
  try {
    spreadsheet.moveActiveSheet(targetIndex);
  } finally {
    if (previous.getSheetId() !== sheetId) spreadsheet.setActiveSheet(previous);
  }
  return getExplorerState();
}
