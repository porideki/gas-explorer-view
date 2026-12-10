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
