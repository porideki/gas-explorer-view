// 通信中の重複操作を抑え、結果を読み上げ可能な領域に表示します。
function setBusy(value) {
  busy = value;
  updateSyncAnimation();
  refreshButton.disabled = value;
  searchInput.disabled = value;
  document
    .querySelectorAll(
      'button.sheet, .create-sheet button, .create-sheet input, .remove-sheet, .folder-add, .folder-remove, .menu-trigger, #show-create-folder',
    )
    .forEach((control) => {
      control.disabled =
        value ||
        control.dataset.hidden === 'true' ||
        (isSheetSearchActive() &&
          control.matches('.folder-add, #show-create-folder'));
    });
}

let statusDotsTimer;
let errorOperation;

/** 保存・更新・移動の通信状態を更新アイコンに反映します。 */
function updateSyncAnimation() {
  refreshButton.classList.toggle('refreshing', busy || refreshInFlight);
}

/** 通知内容を更新し、エラー時だけ詳細を開く操作を有効にします。 */
function setStatus(message, isError = false, animate = false) {
  // 表示中のエラーは通常の進行表示や再描画で上書きしません。
  if (!isError && status.getAttribute('role') === 'alert') return;

  // 前の進行表示を止めてから、通知欄とエラー操作を更新します。
  clearInterval(statusDotsTimer);
  statusDotsTimer = undefined;
  status.setAttribute('role', isError ? 'alert' : 'status');
  status.textContent = message;
  status.setAttribute('aria-live', animate ? 'off' : 'polite');
  statusContainer.classList.toggle('error', isError);
  errorDetailsButton.hidden = !isError;
  errorDetailsButton.title = isError ? message : '';

  // 通信中の文言に付けるドットを1個から3個まで繰り返します。
  if (animate) {
    let dots = 1;
    status.textContent = `${message}.`;
    statusDotsTimer = setInterval(() => {
      dots = (dots % 3) + 1;
      status.textContent = `${message}${'.'.repeat(dots)}`;
    }, 500);
  }
}

/** 発生時刻と操作をコンソールに記録します。 */
function logOperationError(error, operation) {
  console.error(`[${new Date().toISOString()}] ${operation}`, error);
}

/** 同じ操作の成功時だけ、表示中のエラーを解除します。 */
function clearOperationError(operation) {
  if (errorOperation !== operation) return;
  errorOperation = undefined;
  status.setAttribute('role', 'status');
  setStatus('シート一覧');
}

/** エラーを通知欄とコンソールに記録し、操作を再開できるようにします。 */
function showError(error, operation) {
  logOperationError(error, operation);
  errorOperation = operation;
  setStatus(
    error && error.message ? error.message : '操作に失敗しました。',
    true,
  );
  setBusy(false);
}
