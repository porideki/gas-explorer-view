// シート名をテキストとして描画し、選択時には該当シートへ移動します。
function createSheetItem(sheet) {
  const item = document.createElement('li');
  item.className = 'sheet-row';
  item.dataset.sheetId = String(sheet.id);
  item.dataset.hidden = String(sheet.hidden);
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
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sheet';
  button.textContent = sheet.name;
  button.dataset.hidden = String(sheet.hidden);
  button.disabled = sheet.hidden;
  // 非表示シートは文字の代わりに斜線入りの目を添え、読み上げ用の状態は残します。
  if (sheet.hidden) {
    const hiddenIcon = document.createElement('span');
    hiddenIcon.className = 'hidden-sheet-icon';
    hiddenIcon.setAttribute('aria-hidden', 'true');
    hiddenIcon.innerHTML =
      '<svg viewBox="0 0 24 24" focusable="false"><path d="M3 3l18 18M10.6 5.2A10.7 10.7 0 0 1 12 5c5.3 0 9.3 4.3 10 7a11.7 11.7 0 0 1-3.3 5.1M6.1 6.1A11.7 11.7 0 0 0 2 12c.7 2.7 4.7 7 10 7 1.5 0 2.9-.3 4.2-.9M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>';
    button.append(hiddenIcon);
    button.setAttribute('aria-label', sheet.name + '（非表示）');
  }
  if (sheet.id === currentState.activeSheetId)
    button.setAttribute('aria-current', 'true');
  button.addEventListener('click', () => activate(sheet.id));
  item.append(
    handle,
    button,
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
