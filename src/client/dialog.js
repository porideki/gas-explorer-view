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

  // 確定操作を緑の背景にし、キャンセルと閉じる操作は緑の文字にします。
  // キャンセルを先頭に置けば初期フォーカス先になります。
  const buttons = actions.map(({ value, label, formNoValidate = false }) => {
    const button = document.createElement('button');
    button.type = 'submit';
    button.value = value;
    button.textContent = label;
    button.formNoValidate = formNoValidate;
    if (value !== 'cancel' && value !== 'close') {
      button.className = 'dialog-primary';
    }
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

/** フォルダ名をダイアログで受け取り、作成を確定した場合だけ保存します。 */
function openCreateFolderDialog() {
  if (busy || sidebarDialog.open) return;

  // フォルダ名を操作フォームに関連付け、空欄や空白だけの入力を防ぎます。
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 100;
  input.required = true;
  input.pattern = '.*\\S.*';
  input.title = 'フォルダ名を入力してください';
  input.placeholder = 'フォルダ名';
  input.setAttribute('aria-label', 'フォルダ名');
  input.setAttribute('form', 'dialog-actions');
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    dialogActions.requestSubmit(
      dialogActions.querySelector('[value="create"]'),
    );
  });

  // キャンセルと Escape は保存せず、作成時だけ入力した名前を送ります。
  openSidebarDialog({
    title: '新しいフォルダを作成',
    content: input,
    actions: [
      { value: 'cancel', label: 'キャンセル', formNoValidate: true },
      { value: 'create', label: '作成' },
    ],
    returnFocus: showCreateFolderButton,
  }).then((action) => {
    if (action === 'create') mutate('createExplorerFolder', input.value);
  });
  input.focus();
}

/** フォルダ内に作るシート名をダイアログで受け取り、確定時だけ保存します。 */
function openCreateSheetDialog(folder, returnFocus) {
  if (busy) return;

  // 入力欄を共通ダイアログの操作フォームに関連付け、空欄を送信できないようにします。
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 100;
  input.required = true;
  input.pattern = '.*\\S.*';
  input.title = 'シート名を入力してください';
  input.placeholder = '新しいシート名';
  input.setAttribute('aria-label', folder.name + ' の新しいシート名');
  input.setAttribute('form', 'dialog-actions');
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    dialogActions.requestSubmit(
      dialogActions.querySelector('[value="create"]'),
    );
  });

  // キャンセルと Escape は保存せず、作成時のみ現在の入力値を送ります。
  openSidebarDialog({
    title: '新しいシートを作成',
    content: input,
    actions: [
      { value: 'cancel', label: 'キャンセル', formNoValidate: true },
      { value: 'create', label: '作成' },
    ],
    returnFocus,
  }).then((action) => {
    if (action === 'create')
      mutate('createExplorerSheetInFolder', folder.id, input.value);
  });
  input.focus();
}
