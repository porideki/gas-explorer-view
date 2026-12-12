// 通信中の重複操作を抑え、結果を読み上げ可能な領域に表示します。
function setBusy(value) {
  busy = value;
  refreshButton.disabled = value;
  createForm.querySelector('button').disabled = value;
  document
    .querySelectorAll(
      'button.sheet, .create-sheet button, .create-sheet input, .remove-sheet, .folder-add, .folder-remove, .menu-trigger, #show-create-folder',
    )
    .forEach((control) => {
      control.disabled = value || control.dataset.hidden === 'true';
    });
}

/** 通知内容を更新し、エラー時だけ詳細を開く操作を有効にします。 */
function setStatus(message, isError = false) {
  status.setAttribute('role', isError ? 'alert' : 'status');
  status.textContent = message;
  statusContainer.classList.toggle('error', isError);
  errorDetailsButton.hidden = !isError;
  errorDetailsButton.title = isError ? message : '';
}

/** エラーを通知欄に表示し、操作を再開できるようにします。 */
function showError(error) {
  setStatus(
    error && error.message ? error.message : '操作に失敗しました。',
    true,
  );
  setBusy(false);
}
