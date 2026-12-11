/** 本文・任意の内容・操作を指定して共通ダイアログを開き、選択結果を返します。 */
function openSidebarDialog({
  title,
  message = '',
  content = null,
  actions = [{ value: 'close', label: '閉じる' }],
  returnFocus = document.activeElement,
}) {
  if (sidebarDialog.open) return Promise.resolve(null);

  // 前回の選択結果を消し、テキストと追加内容を今回の用途に合わせます。
  sidebarDialog.returnValue = '';
  dialogTitle.textContent = title;
  dialogMessage.textContent = message;
  dialogMessage.hidden = !message;
  dialogContent.replaceChildren(...(content ? [content] : []));

  // 用途ごとの操作ボタンを作り、キャンセルを先頭に置けば初期フォーカス先にします。
  const buttons = actions.map(({ value, label }) => {
    const button = document.createElement('button');
    button.type = 'submit';
    button.value = value;
    button.textContent = label;
    return button;
  });
  dialogActions.replaceChildren(...buttons);

  // Escape は null として返し、保留した更新を反映してから元の操作位置へ戻します。
  return new Promise((resolve) => {
    sidebarDialog.addEventListener(
      'close',
      () => {
        applyPendingRemoteState();
        const focusKey = returnFocus?.dataset?.dialogFocusKey;
        const target =
          returnFocus?.isConnected && !returnFocus.hidden
            ? returnFocus
            : Array.from(
                document.querySelectorAll('[data-dialog-focus-key]'),
              ).find((item) => item.dataset.dialogFocusKey === focusKey);
        if (target) target.focus();
        else refreshButton.focus();
        resolve(sidebarDialog.returnValue || null);
      },
      { once: true },
    );
    sidebarDialog.showModal();
  });
}
