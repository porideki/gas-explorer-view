// メニューを閉じ、元の操作対象を返します。
function closeContextMenu() {
  const target = menuTarget;
  contextMenu.hidden = true;
  menuTarget = undefined;
  return target;
}

// 再描画後も同じ対象のメニューボタンへフォーカスを戻します。
function focusMenuTrigger(target) {
  if (!target) return;
  const active = document.activeElement;
  if (
    active &&
    active !== document.body &&
    !contextMenu.contains(active) &&
    active.isConnected
  )
    return;
  const trigger = Array.from(document.querySelectorAll('.menu-trigger')).find(
    (item) =>
      item.dataset.itemKind === target.kind &&
      item.dataset.itemId === String(target.id),
  );
  if (trigger) trigger.focus();
  else refreshButton.focus();
}

// 入力やメニュー操作を終えたら、保留した最新状態を反映します。
function applyPendingRemoteState() {
  if (
    pendingRemoteState &&
    !busy &&
    !sidebarDialog.open &&
    contextMenu.hidden &&
    !document.querySelector('.create-sheet:not([hidden])')
  )
    render(pendingRemoteState);
}

// メニューの内容が切り替わっても、サイドバー内に収まる位置を保ちます。
function positionContextMenu() {
  contextMenu.style.left =
    Math.max(
      8,
      Math.min(menuAnchor.x, window.innerWidth - contextMenu.offsetWidth - 8),
    ) + 'px';
  contextMenu.style.top =
    Math.max(
      8,
      Math.min(menuAnchor.y, window.innerHeight - contextMenu.offsetHeight - 8),
    ) + 'px';
}

// 対象の操作メニューを開き、今後の項目を追加できる一覧を表示します。
function openContextMenu(kind, id, label, color, x, y) {
  if (busy) return;
  menuTarget = { kind, id, label, color };
  menuAnchor = { x, y };
  contextMenuTitle.textContent = label;
  menuColorSwatch.style.setProperty('--selected-color', color || '#ffffff');
  // シートの操作可否は現在表示中の状態から求めます。
  const sheetIndex =
    currentState?.sheets.findIndex((sheet) => sheet.id === id) ?? -1;
  const sheet = kind === 'sheet' ? currentState?.sheets[sheetIndex] : undefined;
  sheetActions.hidden = kind !== 'sheet';
  sheetActionsAfterColor.hidden = kind !== 'sheet';
  if (sheet) {
    menuProtectButton.textContent = sheet.protected
      ? 'シートの保護を解除'
      : 'シートを保護';
    menuHideButton.textContent = sheet.hidden
      ? 'シートを再表示'
      : 'シートを非表示';
    menuHideButton.disabled =
      !sheet.hidden &&
      currentState.sheets.filter((item) => !item.hidden).length < 2;
    menuMoveLeftButton.disabled = sheet.hidden || sheetIndex === 0;
    menuMoveRightButton.disabled =
      sheet.hidden || sheetIndex === currentState.sheets.length - 1;
  }
  palettePanel.hidden = true;
  actionPanel.hidden = false;
  contextMenu.dataset.view = 'actions';
  contextMenu.hidden = false;
  positionContextMenu();
  (kind === 'sheet' ? menuDeleteButton : showColorPaletteButton).focus();
}

// メニューの対象シートと現在のボタンを保持し、入力ダイアログを開きます。
function openSheetInputDialog(
  title,
  message,
  initialValue,
  actionLabel,
  onSubmit,
) {
  if (!menuTarget || menuTarget.kind !== 'sheet') return;
  const target = closeContextMenu();
  const input = document.createElement('input');
  input.type = 'text';
  input.value = initialValue;
  input.setAttribute('aria-label', title);
  openSidebarDialog({
    title,
    message,
    content: input,
    actions: [
      { value: 'cancel', label: 'キャンセル' },
      { value: 'submit', label: actionLabel },
    ],
  }).then((action) => {
    if (action === 'submit') {
      menuTarget = target;
      onSubmit(target.id, input.value);
    } else focusMenuTrigger(target);
  });
  input.focus();
  input.select();
}

// シートに対する確認付き操作を、既存のダイアログから実行します。
function confirmSheetAction(title, message, actionLabel, method, ...args) {
  if (!menuTarget || menuTarget.kind !== 'sheet') return;
  const target = closeContextMenu();
  openSidebarDialog({
    title,
    message,
    actions: [
      { value: 'cancel', label: 'キャンセル' },
      { value: 'submit', label: actionLabel },
    ],
  }).then((action) => {
    if (action === 'submit') {
      menuTarget = target;
      mutate(method, target.id, ...args);
    } else focusMenuTrigger(target);
  });
}

// メニューの対象種別に応じて、色の変更を既存の保存処理へ送ります。
function setMenuColor(color) {
  if (!menuTarget) return;
  const method =
    menuTarget.kind === 'sheet'
      ? 'setExplorerSheetColor'
      : 'setExplorerFolderColor';
  mutate(method, menuTarget.id, color);
}

// 操作メニューの「色を変更」から、選択対象の色パレットへ進みます。
function openColorPalette() {
  if (!menuTarget) return;
  const { label, color } = menuTarget;
  paletteTitle.textContent = label + ' の色';
  colorGrid.replaceChildren();
  paletteColors.forEach((value) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'color-swatch';
    swatch.style.setProperty('--swatch-color', value);
    swatch.setAttribute('aria-label', value);
    swatch.setAttribute('aria-pressed', String(color?.toLowerCase() === value));
    swatch.title = value;
    swatch.addEventListener('click', () => setMenuColor(value));
    colorGrid.append(swatch);
  });
  customColor.value = color || '#ffffff';
  resetColor.disabled = !color;
  actionPanel.hidden = true;
  palettePanel.hidden = false;
  contextMenu.dataset.view = 'palette';
  positionContextMenu();
  backToMenuButton.focus();
}

// マウスとキーボードの両方から同じメニューを開けるボタンを作ります。
function createMenuTrigger(kind, id, label, color) {
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className =
    kind === 'folder' ? 'icon-button menu-trigger' : 'menu-trigger';
  trigger.dataset.itemKind = kind;
  trigger.dataset.itemId = String(id);
  trigger.textContent = '⋮';
  trigger.setAttribute('aria-label', label + ' の操作メニュー');
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.title = 'メニューを開く';
  trigger.addEventListener('click', () => {
    const rect = trigger.getBoundingClientRect();
    openContextMenu(kind, id, label, color, rect.left, rect.bottom + 2);
  });
  return trigger;
}
