// フォルダと未分類の一覧を、保存した所属と現在のシート情報から描画します。
function render(state) {
  const returnTarget = closeContextMenu();
  pendingRemoteState = undefined;
  currentState = state;
  // 未分類の要素とイベントを残し、通常フォルダだけを描き直します。
  const unassignedSection = unassignedElement.closest('.folder-section');
  foldersElement.replaceChildren(unassignedSection);
  unassignedElement.replaceChildren();
  state.folders.forEach((folder) => {
    const section = document.createElement('section');
    section.className = 'folder-section';
    section.dataset.folderId = folder.id;
    const heading = document.createElement('div');
    heading.className = 'folder-heading';
    heading.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      openContextMenu(
        'folder',
        folder.id,
        'フォルダ「' + folder.name + '」',
        folder.color,
        event.clientX,
        event.clientY,
      );
    });
    applyItemColors(heading, folder.color);
    const toggle = document.createElement('button');
    const listContainer = document.createElement('div');
    const list = document.createElement('ul');
    const collapsed = collapsedFolders.has(folder.id);
    listContainer.className = 'sheet-list-container';
    listContainer.dataset.collapsed = String(collapsed);
    list.className = 'sheet-list';
    list.id = 'folder-' + folder.id;
    list.inert = collapsed;
    toggle.type = 'button';
    toggle.className = 'icon-button plain-button toggle';
    toggle.innerHTML = '<span class="chevron"></span>';
    toggle.setAttribute('aria-label', folder.name + ' を折りたたむ');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.setAttribute('aria-controls', list.id);
    toggle.addEventListener('click', () => {
      // 一覧の開閉状態と操作可能性を揃え、高さと三角形は CSS で動かします。
      const nextCollapsed = listContainer.dataset.collapsed !== 'true';
      if (nextCollapsed) collapsedFolders.add(folder.id);
      else collapsedFolders.delete(folder.id);
      listContainer.dataset.collapsed = String(nextCollapsed);
      list.inert = nextCollapsed;
      toggle.setAttribute(
        'aria-label',
        folder.name + (nextCollapsed ? ' を展開する' : ' を折りたたむ'),
      );
      toggle.setAttribute('aria-expanded', String(!nextCollapsed));
    });
    // 見出しの空白やフォルダ名からも開閉し、行内ボタンの操作はそのまま受けます。
    heading.addEventListener('click', (event) => {
      if (event.target.closest('button')) return;
      toggle.click();
    });
    const name = document.createElement('span');
    name.className = 'folder-name';
    name.textContent = folder.name;
    name.title = folder.name;
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'icon-button folder-add';
    add.innerHTML =
      '<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>';
    add.setAttribute('aria-label', folder.name + ' に新しいシートを作成');
    add.dataset.folderId = folder.id;
    add.dataset.dialogFocusKey = 'folder-add:' + folder.id;
    add.title = '新しいシートを作成';
    add.addEventListener('click', () => openCreateSheetDialog(folder, add));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'icon-button plain-button folder-remove';
    remove.innerHTML =
      '<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>';
    remove.setAttribute('aria-label', folder.name + ' を削除');
    remove.dataset.dialogFocusKey = 'folder:' + folder.id;
    remove.title = 'フォルダを削除';
    remove.addEventListener('click', () => {
      openSidebarDialog({
        title: 'フォルダを削除',
        message:
          'フォルダ「' +
          folder.name +
          '」を削除しますか？中のシートは未分類へ移動します。',
        actions: [
          { value: 'cancel', label: 'キャンセル' },
          { value: 'delete', label: '削除' },
        ],
        returnFocus: remove,
      }).then((action) => {
        if (action === 'delete') mutate('deleteExplorerFolder', folder.id);
      });
    });
    heading.append(
      toggle,
      name,
      createMenuTrigger(
        'folder',
        folder.id,
        'フォルダ「' + folder.name + '」',
        folder.color,
      ),
      add,
      remove,
    );
    listContainer.append(list);
    section.append(heading, listContainer);
    folder.sheetIds.forEach((id) => {
      const sheet = state.sheets.find((item) => item.id === id);
      if (sheet) list.append(createSheetItem(sheet));
    });
    showEmptyList(list);
    bindDropTarget(list, list, folder.id);
    bindDropTarget(heading, list, folder.id);

    foldersElement.insertBefore(section, unassignedSection);
  });
  state.unassignedSheetIds.forEach((id) => {
    const sheet = state.sheets.find((item) => item.id === id);
    if (sheet) unassignedElement.append(createSheetItem(sheet));
  });
  showEmptyList(unassignedElement);
  setStatus('シート一覧');
  setBusy(false);
  focusMenuTrigger(returnTarget);
}
