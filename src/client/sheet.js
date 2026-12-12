// シート名をテキストとして描画し、選択時には該当シートへ移動します。
function createSheetItem(sheet) {
  const item = document.createElement('li');
  item.className = 'sheet-row';
  item.dataset.sheetId = String(sheet.id);
  item.dataset.hidden = String(sheet.hidden);
  item.dataset.active = String(sheet.id === currentState.activeSheetId);
  applyItemColors(item, sheet.color);
  item.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    openContextMenu(
      'sheet',
      sheet.id,
      'シート「' + sheet.name + '」',
      sheet.color,
      event.clientX,
      event.clientY,
    );
  });
  const handle = document.createElement('span');
  handle.className = 'drag-handle';
  // ドットを6個だけ描き、背景の繰り返しによる端の欠けを防ぎます。
  handle.innerHTML =
    '<svg viewBox="0 0 16 19" aria-hidden="true"><circle cx="4" cy="3" r="2"/><circle cx="11" cy="3" r="2"/><circle cx="4" cy="9" r="2"/><circle cx="11" cy="9" r="2"/><circle cx="4" cy="15" r="2"/><circle cx="11" cy="15" r="2"/></svg>';
  handle.draggable = true;
  handle.title = sheet.name + ' をドラッグして移動';
  handle.setAttribute('aria-label', handle.title);
  handle.addEventListener('dragstart', (event) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(sheet.id));
  });
  // 非表示シートの名前は無効なボタンの配色を避け、通常の文字として描画します。
  const label = document.createElement(sheet.hidden ? 'span' : 'button');
  if (!sheet.hidden) {
    label.type = 'button';
    label.addEventListener('click', () => activate(sheet.id));
  }
  label.className = 'sheet';
  label.textContent = sheet.name;
  label.title = sheet.name;
  if (sheet.id === currentState.activeSheetId)
    label.setAttribute('aria-current', 'true');
  item.append(handle, label);

  // アイコンを名前の外へ出し、残り幅を名前に渡してメニューの直前へ配置します。
  if (sheet.hidden) {
    const hiddenIcon = document.createElement('span');
    hiddenIcon.className = 'sheet-state-icon hidden-sheet-icon';
    hiddenIcon.setAttribute('role', 'img');
    hiddenIcon.setAttribute('aria-label', '非表示');
    hiddenIcon.title = '非表示';
    hiddenIcon.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 3l18 18M10.6 5.2A10.7 10.7 0 0 1 12 5c5.3 0 9.3 4.3 10 7a11.7 11.7 0 0 1-3.3 5.1M6.1 6.1A11.7 11.7 0 0 0 2 12c.7 2.7 4.7 7 10 7 1.5 0 2.9-.3 4.2-.9M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>';
    item.append(hiddenIcon);
  }
  // 保護状態もシート名の右側へ示し、非表示なら目のアイコンと並べます。
  if (sheet.protected) {
    const protectedIcon = document.createElement('span');
    protectedIcon.className = 'sheet-state-icon protected-sheet-icon';
    protectedIcon.setAttribute('role', 'img');
    protectedIcon.setAttribute('aria-label', '保護中');
    protectedIcon.title = '保護中';
    protectedIcon.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
    item.append(protectedIcon);
  }
  item.append(
    createMenuTrigger(
      'sheet',
      sheet.id,
      'シート「' + sheet.name + '」',
      sheet.color,
    ),
  );
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'remove-sheet';
  remove.innerHTML =
    '<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>';
  remove.setAttribute('aria-label', sheet.name + ' を削除');
  remove.dataset.dialogFocusKey = 'sheet:' + sheet.id;
  remove.title = 'シートを削除';
  remove.addEventListener('click', () => {
    openSidebarDialog({
      title: 'シートを削除',
      message: 'シート「' + sheet.name + '」を削除しますか？',
      actions: [
        { value: 'cancel', label: 'キャンセル' },
        { value: 'delete', label: '削除' },
      ],
      returnFocus: remove,
    }).then((action) => {
      if (action === 'delete') mutate('deleteExplorerSheet', sheet.id);
    });
  });
  item.append(remove);
  return item;
}

// シートがない一覧には、ドロップ領域を残したまま案内を表示します。
function showEmptyList(list) {
  if (list.children.length) return;
  const message = document.createElement('li');
  message.className = 'empty-message';
  message.textContent = 'シートがありません';
  list.append(message);
}
