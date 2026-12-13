// フォルダ構成の変更を GAS に送り、結果で一覧を更新します。
function mutate(method, ...args) {
  if (busy) return;
  const returnTarget = closeContextMenu();
  operationVersion += 1;
  pendingRemoteState = undefined;
  setStatus('保存中', false, true);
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
  updateSyncAnimation();
  const requestedVersion = operationVersion;
  const previousStatus = status.textContent;
  const previousWasError = status.getAttribute('role') === 'alert';
  setStatus('更新中', false, true);
  google.script.run
    .withSuccessHandler((state) => {
      refreshInFlight = false;
      updateSyncAnimation();
      if (busy || requestedVersion !== operationVersion) return;
      const settledStatus = silent ? previousStatus : 'シート一覧';
      if (JSON.stringify(state) === JSON.stringify(currentState)) {
        pendingRemoteState = undefined;
        setStatus(settledStatus, silent && previousWasError);
        return;
      }
      if (
        sidebarDialog.open ||
        draggedSheetId !== null ||
        draggedFolderId !== null ||
        (silent && !contextMenu.hidden)
      ) {
        pendingRemoteState = state;
        setStatus(settledStatus, silent && previousWasError);
        return;
      }
      render(state);
    })
    .withFailureHandler((error) => {
      refreshInFlight = false;
      updateSyncAnimation();
      if (busy || requestedVersion !== operationVersion) return;
      if (!silent) showError(error);
      else setStatus(previousStatus, previousWasError);
    })
    .getExplorerState();
}

// 選択したシートに移動し、現在位置を更新します。
function activate(sheetId) {
  if (busy) return;
  operationVersion += 1;
  pendingRemoteState = undefined;
  setStatus('移動中', false, true);
  setBusy(true);
  google.script.run
    .withSuccessHandler(render)
    .withFailureHandler(showError)
    .activateExplorerSheet(sheetId);
}
