// フォルダ構成の変更を GAS に送り、結果で一覧を更新します。
function mutate(method, ...args) {
  if (busy) return;
  const returnTarget = closeContextMenu();
  operationVersion += 1;
  pendingRemoteState = undefined;
  setStatus('保存中…');
  setBusy(true);
  google.script.run
    .withSuccessHandler((state) => {
      render(state);
      focusMenuTrigger(returnTarget);
    })
    .withFailureHandler((error) => {
      showError(error);
      focusMenuTrigger(returnTarget);
    })
    [method](...args);
}

// 自動確認は操作を止めず、古い応答や変更のない応答を描画しません。
function refresh(silent = false) {
  if (busy || refreshInFlight) return;
  refreshInFlight = true;
  refreshButton.classList.add('refreshing');
  const requestedVersion = operationVersion;
  if (!silent) setStatus('読み込み中…');
  google.script.run
    .withSuccessHandler((state) => {
      refreshInFlight = false;
      refreshButton.classList.remove('refreshing');
      if (busy || requestedVersion !== operationVersion) return;
      if (JSON.stringify(state) === JSON.stringify(currentState)) {
        pendingRemoteState = undefined;
        if (!silent) {
          setStatus('シート一覧');
        }
        return;
      }
      if (
        sidebarDialog.open ||
        draggedSheetId !== null ||
        draggedFolderId !== null ||
        (silent && !contextMenu.hidden)
      ) {
        pendingRemoteState = state;
        return;
      }
      render(state);
    })
    .withFailureHandler((error) => {
      refreshInFlight = false;
      refreshButton.classList.remove('refreshing');
      if (!silent && !busy && requestedVersion === operationVersion)
        showError(error);
    })
    .getExplorerState();
}

// 選択したシートに移動し、現在位置を更新します。
function activate(sheetId) {
  if (busy) return;
  operationVersion += 1;
  pendingRemoteState = undefined;
  setStatus('移動中…');
  setBusy(true);
  google.script.run
    .withSuccessHandler(render)
    .withFailureHandler(showError)
    .activateExplorerSheet(sheetId);
}
