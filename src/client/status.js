// 通信中の重複操作を抑え、結果を読み上げ可能な領域に表示します。
function setBusy(value) {
  busy = value;
  refreshButton.disabled = value;
  document
    .querySelectorAll(
      'button.sheet, .create-sheet button, .create-sheet input, .remove-sheet, .folder-add, .folder-remove, .menu-trigger, #show-create-folder',
    )
    .forEach((control) => {
      control.disabled = value || control.dataset.hidden === 'true';
    });
}

let savingDotsTimer;

/** 通知内容を更新し、エラー時だけ詳細を開く操作を有効にします。 */
function setStatus(message, isError = false) {
  // 前の保存表示を止めてから、通知欄とエラー操作を更新します。
  clearInterval(savingDotsTimer);
  savingDotsTimer = undefined;
  status.setAttribute('role', isError ? 'alert' : 'status');
  status.textContent = message;
  status.setAttribute('aria-live', message === '保存中…' ? 'off' : 'polite');
  statusContainer.classList.toggle('error', isError);
  errorDetailsButton.hidden = !isError;
  errorDetailsButton.title = isError ? message : '';

  // 保存処理中だけドットを1個から3個まで繰り返します。
  if (message === '保存中…') {
    let dots = 1;
    status.textContent = '保存中.';
    savingDotsTimer = setInterval(() => {
      dots = (dots % 3) + 1;
      status.textContent = `保存中${'.'.repeat(dots)}`;
    }, 500);
  }
}

/** エラーを通知欄に表示し、操作を再開できるようにします。 */
function showError(error) {
  setStatus(
    error && error.message ? error.message : '操作に失敗しました。',
    true,
  );
  setBusy(false);
}
