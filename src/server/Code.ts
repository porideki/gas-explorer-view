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
