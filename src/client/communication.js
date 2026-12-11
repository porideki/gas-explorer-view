// フォルダ構成の変更を GAS に送り、結果で一覧を更新します。
function mutate(method, ...args) {
  if (busy) return;
  const returnTarget = closeContextMenu();
  operationVersion += 1;
  pendingRemoteState = undefined;
  status.textContent = '保存中…';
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
  const requestedVersion = operationVersion;
  if (!silent) status.textContent = '読み込み中…';
  google.script.run
    .withSuccessHandler((state) => {
      refreshInFlight = false;
      if (busy || requestedVersion !== operationVersion) return;
      if (JSON.stringify(state) === JSON.stringify(currentState)) {
        pendingRemoteState = undefined;
        if (!silent) {
          status.setAttribute('role', 'status');
          status.textContent = 'シート一覧';
        }
        return;
      }
      if (
        silent &&
        (document.querySelector('.create-sheet:not([hidden])') ||
          !contextMenu.hidden)
      ) {
        pendingRemoteState = state;
        return;
      }
      render(state);
    })
    .withFailureHandler((error) => {
      refreshInFlight = false;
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
  status.textContent = '移動中…';
  setBusy(true);
  google.script.run
    .withSuccessHandler(render)
    .withFailureHandler(showError)
    .activateExplorerSheet(sheetId);
}
