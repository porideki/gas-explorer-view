/** サイドバーに表示するシート一覧とフォルダ構成を返します。 */
function getExplorerState(): ExplorerState {
  // タブ色は CSS 文字列で取得し、テーマ色の RGB 型変換による例外を避けます。
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = spreadsheet.getSheets().map((sheet) => ({
    id: sheet.getSheetId(),
    name: sheet.getName(),
    hidden: sheet.isSheetHidden(),
    color: sheet.getTabColor(),
    protected:
      sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET).length > 0,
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
    unassignedIndex: readUnassignedIndex(folders.length),
    activeSheetId: spreadsheet.getActiveSheet().getSheetId(),
  };
}
