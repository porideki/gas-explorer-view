// フォルダの作成と一覧の手動更新を操作に結び付けます。
createForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!busy) {
    mutate('createExplorerFolder', folderName.value);
    folderName.value = '';
    createForm.hidden = true;
  }
});
showCreateFolderButton.addEventListener('click', () => {
  createForm.hidden = !createForm.hidden;
  if (!createForm.hidden) folderName.focus();
});
refreshButton.addEventListener('click', () => refresh());

// エラー通知から全文を共通ダイアログで開きます。
errorDetailsButton.addEventListener('click', () => {
  openSidebarDialog({
    title: 'エラーの詳細',
    message: status.textContent,
    returnFocus: errorDetailsButton,
  });
});

// 操作メニューと色パレットを往復します。
showColorPaletteButton.addEventListener('click', openColorPalette);
// フォルダのメニュー操作を、既存の作成フォームと保存処理へつなぎます。
menuFolderDeleteButton.addEventListener('click', () =>
  confirmMenuAction(
    'フォルダを削除',
    menuTarget.label + 'を削除しますか？中のシートは未分類へ移動します。',
    '削除',
    'deleteExplorerFolder',
  ),
);
menuFolderAddSheetButton.addEventListener('click', () => {
  const target = closeContextMenu();
  const add = Array.from(document.querySelectorAll('.folder-add')).find(
    (item) => item.dataset.folderId === String(target.id),
  );
  if (!add) return focusMenuTrigger(target);
  const form = add.closest('.folder-section').querySelector('.create-sheet');
  if (form.hidden) add.click();
  else form.querySelector('input').focus();
});
menuFolderRenameButton.addEventListener('click', () => {
  const folder = currentState.folders.find((item) => item.id === menuTarget.id);
  openMenuInputDialog(
    'フォルダ名を変更',
    '',
    folder.name,
    '変更',
    (id, value) => mutate('renameExplorerFolder', id, value),
  );
});
// シートメニューの各操作を、対象 ID を保持したままサーバーへ送ります。
menuDeleteButton.addEventListener('click', () =>
  confirmMenuAction(
    'シートを削除',
    menuTarget.label + 'を削除しますか？',
    '削除',
    'deleteExplorerSheet',
  ),
);
menuDuplicateButton.addEventListener('click', () =>
  mutate('duplicateExplorerSheet', menuTarget.id),
);
menuCopyToButton.addEventListener('click', () =>
  openMenuInputDialog(
    '別のブックにコピー',
    'コピー先のスプレッドシートの URL または ID を入力してください。',
    '',
    'コピー',
    (id, value) => mutate('copyExplorerSheetToSpreadsheet', id, value),
  ),
);
menuRenameButton.addEventListener('click', () => {
  const sheet = currentState.sheets.find((item) => item.id === menuTarget.id);
  openMenuInputDialog('名前を変更', '', sheet.name, '変更', (id, value) =>
    mutate('renameExplorerSheet', id, value),
  );
});
menuProtectButton.addEventListener('click', () => {
  const sheet = currentState.sheets.find((item) => item.id === menuTarget.id);
  confirmMenuAction(
    sheet.protected ? '保護を解除' : 'シートを保護',
    sheet.protected
      ? 'このシートの保護を解除しますか？'
      : '他の編集者による変更を制限しますか？',
    sheet.protected ? '解除' : '保護',
    'setExplorerSheetProtected',
    !sheet.protected,
  );
});
menuHideButton.addEventListener('click', () => {
  const sheet = currentState.sheets.find((item) => item.id === menuTarget.id);
  mutate('setExplorerSheetHidden', sheet.id, !sheet.hidden);
});
backToMenuButton.addEventListener('click', () => {
  palettePanel.hidden = true;
  actionPanel.hidden = false;
  contextMenu.dataset.view = 'actions';
  positionContextMenu();
  showColorPaletteButton.focus();
});

// 色のカスタム選択とリセットを、現在開いている対象へ反映します。
customColor.addEventListener('change', () => {
  setMenuColor(customColor.value);
});
resetColor.addEventListener('click', () => {
  setMenuColor(null);
});

// メニュー外の操作または Escape で閉じ、他の場所の右クリックは通常どおりにします。
document.addEventListener('pointerdown', (event) => {
  if (!contextMenu.hidden && !contextMenu.contains(event.target)) {
    closeContextMenu();
    setTimeout(applyPendingRemoteState, 0);
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !contextMenu.hidden) {
    event.preventDefault();
    const returnTarget = closeContextMenu();
    applyPendingRemoteState();
    focusMenuTrigger(returnTarget);
  }
});

// 未分類の一覧と見出しを、ドラッグしたシートの移動先にします。
bindDropTarget(unassignedElement, unassignedElement, null);
bindDropTarget(
  document.querySelector('#unassigned-section .folder-heading'),
  unassignedElement,
  null,
);

// 未分類もフォルダと同じ操作で折りたためます。
toggleUnassignedButton.addEventListener('click', () => {
  const collapsed = !unassignedElement.hidden;
  unassignedElement.hidden = collapsed;
  toggleUnassignedButton.setAttribute('aria-expanded', String(!collapsed));
  toggleUnassignedButton.setAttribute(
    'aria-label',
    collapsed ? '未分類を展開する' : '未分類を折りたたむ',
  );
});
document
  .querySelector('#unassigned-section .folder-heading')
  .addEventListener('click', (event) => {
    if (event.target.closest('button')) return;
    toggleUnassignedButton.click();
  });

// 新規シート名の入力中に届いた変更は、入力を閉じてから反映します。
document.addEventListener('focusout', () => {
  setTimeout(applyPendingRemoteState, 0);
});

// 表示中のサイドバーを定期更新し、戻ってきた際にも即時に確認します。
setInterval(() => {
  if (!document.hidden) refresh(true);
}, refreshIntervalMs);
window.addEventListener('focus', () => refresh(true));
refresh();
