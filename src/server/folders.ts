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
    const unassignedIndex = readUnassignedIndex(folders.length);
    folders.push({ id: Utilities.getUuid(), name: normalized, sheetIds: [] });
    writeExplorerFolders(folders);
    // 未分類が末尾にある場合は、新規フォルダもその前へ追加します。
    if (unassignedIndex === folders.length - 1) {
      writeUnassignedIndex(folders.length);
    }
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** フォルダ名を変更し、所属シートと表示順を維持します。 */
function renameExplorerFolder(folderId: string, name: string): ExplorerState {
  // 作成時と同じ条件で名前を検証し、対象のフォルダだけを書き換えます。
  const normalized = typeof name === 'string' ? name.trim() : '';
  if (!normalized || normalized.length > 100) {
    throw new Error('フォルダ名は1～100文字で入力してください。');
  }
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const folders = readExplorerFolders();
    const folder = folders.find((item) => item.id === folderId);
    if (!folder) throw new Error('フォルダが見つかりません。');
    folder.name = normalized;
    writeExplorerFolders(folders);
  } finally {
    lock.releaseLock();
  }
  return getExplorerState();
}

/** 通常フォルダまたは未分類を指定位置へ移します。 */
function moveExplorerFolder(
  folderId: string | null,
  targetIndex: number,
): ExplorerState {
  // 不正な位置を拒否し、未分類を含む表示順をロック内で並べ替えます。
  if (!Number.isInteger(targetIndex) || targetIndex < 0) {
    throw new Error('移動先の位置が正しくありません。');
  }
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const folders = readExplorerFolders();
    const order: (string | null)[] = folders.map((folder) => folder.id);
    order.splice(readUnassignedIndex(folders.length), 0, null);
    const sourceIndex = order.indexOf(folderId);
    if (sourceIndex < 0) throw new Error('フォルダが見つかりません。');
    const [movedId] = order.splice(sourceIndex, 1);
    order.splice(Math.min(targetIndex, order.length), 0, movedId);
    writeUnassignedIndex(order.indexOf(null));
    writeExplorerFolders(
      order
        .filter((id) => id !== null)
        .map((id) => folders.find((folder) => folder.id === id)!),
    );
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
    const unassignedIndex = readUnassignedIndex(folders.length);
    const [removed] = folders.splice(index, 1);
    const unassigned = getExplorerState().unassignedSheetIds;
    removed.sheetIds.forEach((id) => {
      if (!unassigned.includes(id)) unassigned.push(id);
    });
    writeExplorerFolders(folders);
    writeUnassignedIndex(unassignedIndex - Number(index < unassignedIndex));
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
