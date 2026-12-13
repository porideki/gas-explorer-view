/** 入力中のシート名を、大小文字を区別しない部分一致で判定します。 */
function matchesSheetSearch(sheet) {
  const query = searchInput.value.trim().toLocaleLowerCase();
  return !query || sheet.name.toLocaleLowerCase().includes(query);
}

/** 検索語があるときだけ、並びに影響する操作を停止します。 */
function isSheetSearchActive() {
  return searchInput.value.trim().length > 0;
}

/** 検索件数と操作制限を、描画済みの一覧に合わせて更新します。 */
function updateSearchControls(matchCount) {
  const active = isSheetSearchActive();
  searchCount.hidden = !active;
  searchCount.textContent = active ? `(${matchCount})` : '';
  searchHint.hidden = !active;
  showCreateFolderButton.disabled = active || busy;
  menuDuplicateButton.disabled = active;
  menuCopyToButton.disabled = active;
  menuFolderAddSheetButton.disabled = active;
}
