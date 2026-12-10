// 通信中の重複操作を抑え、結果を読み上げ可能な領域に表示します。
function setBusy(value) {
  busy = value;
  refreshButton.disabled = value;
  createForm.querySelector('button').disabled = value;
  document
    .querySelectorAll(
      '.sheet, .create-sheet button, .create-sheet input, .remove-sheet, .folder-add, .folder-remove, .menu-trigger, #show-create-folder',
    )
    .forEach((control) => {
      control.disabled = value || control.dataset.hidden === 'true';
    });
}

function showError(error) {
  status.setAttribute('role', 'alert');
  status.textContent =
    error && error.message ? error.message : '操作に失敗しました。';
  setBusy(false);
}
