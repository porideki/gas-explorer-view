/** 保存状態から、通常フォルダと未分類を同じ表示用の形に揃えます。 */
function createViewFolders(state) {
  // 未分類の所属と表示位置を独立した保存値から作ります。
  const folders = state.folders.map((folder) => ({
    ...folder,
    kind: 'folder',
    key: 'folder:' + folder.id,
  }));
  folders.splice(state.unassignedIndex ?? folders.length, 0, {
    kind: 'unassigned',
    key: 'unassigned',
    id: null,
    name: '未分類',
    sheetIds: state.unassignedSheetIds,
    color: null,
  });
  return folders;
}

// フォルダと未分類の一覧を、共通の表示用フォルダから描画します。
function render(state) {
  const returnTarget = closeContextMenu();
  pendingRemoteState = undefined;
  currentState = state;
  foldersElement.replaceChildren();
  let totalMatches = 0;
  createViewFolders(state).forEach((folder) => {
    // 検索中もフォルダの位置と開閉状態を維持し、一致するシートだけを描画します。
    const folderSheets = folder.sheetIds
      .map((id) => state.sheets.find((item) => item.id === id))
      .filter(Boolean);
    const matchingSheets = folderSheets.filter(matchesSheetSearch);
    totalMatches += matchingSheets.length;
    const section = document.createElement('section');
    section.className = 'folder-section';
    section.dataset.folderKind = folder.kind;
    if (folder.kind === 'folder') section.dataset.folderId = folder.id;
    else section.id = 'unassigned-section';
    const heading = document.createElement('div');
    heading.className = 'folder-heading';
    heading.dataset.searchActive = String(isSheetSearchActive());
    heading.draggable = !isSheetSearchActive();
    bindSearchDragCursor(heading);
    bindFolderDrag(
      heading,
      section,
      folder.kind === 'unassigned' ? null : folder.id,
    );
    if (folder.kind === 'folder') {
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
    }
    applyItemColors(heading, folder.color);
    const toggle = document.createElement('button');
    const listContainer = document.createElement('div');
    const list = document.createElement('ul');
    const collapsed = collapsedFolders.has(folder.key);
    listContainer.className = 'sheet-list-container';
    listContainer.dataset.collapsed = String(collapsed);
    list.className = 'sheet-list';
    list.id =
      folder.kind === 'unassigned' ? 'unassigned' : 'folder-' + folder.id;
    list.inert = collapsed;
    toggle.type = 'button';
    toggle.className = 'icon-button plain-button toggle';
    toggle.innerHTML = '<span class="chevron"></span>';
    toggle.setAttribute(
      'aria-label',
      folder.name + (collapsed ? ' を展開する' : ' を折りたたむ'),
    );
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.setAttribute('aria-controls', list.id);
    toggle.addEventListener('click', () => {
      // 一覧の開閉状態と操作可能性を揃え、高さと三角形は CSS で動かします。
      const nextCollapsed = listContainer.dataset.collapsed !== 'true';
      if (nextCollapsed) collapsedFolders.add(folder.key);
      else collapsedFolders.delete(folder.key);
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
      if (suppressFolderClick) return;
      if (event.target.closest('button')) return;
      toggle.click();
    });
    const name = document.createElement('span');
    name.className = 'folder-name';
    name.textContent = folder.name;
    name.title = folder.name;
    heading.append(toggle, name);
    if (isSheetSearchActive() && matchingSheets.length) {
      const count = document.createElement('span');
      count.className = 'folder-match-count';
      count.textContent = `(${matchingSheets.length})`;
      count.setAttribute(
        'aria-label',
        `一致するシート ${matchingSheets.length} 件`,
      );
      heading.append(count);
    }

    // 通常フォルダにだけ、変更と削除につながる操作を追加します。
    if (folder.kind === 'folder') {
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'icon-button folder-add';
      add.innerHTML =
        '<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>';
      add.setAttribute('aria-label', folder.name + ' に新しいシートを作成');
      add.dataset.folderId = folder.id;
      add.dataset.dialogFocusKey = 'folder-add:' + folder.id;
      add.title = '新しいシートを作成';
      add.disabled = isSheetSearchActive();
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
        createMenuTrigger(
          'folder',
          folder.id,
          'フォルダ「' + folder.name + '」',
          folder.color,
        ),
        add,
        remove,
      );
    }
    listContainer.append(list);
    section.append(heading, listContainer);
    matchingSheets.forEach((sheet) => list.append(createSheetItem(sheet)));
    showEmptyList(list, isSheetSearchActive() && folderSheets.length > 0);
    bindDropTarget(list, list, folder.id);
    bindDropTarget(heading, list, folder.id);
    bindFolderDropTarget(section);

    foldersElement.append(section);
  });
  updateSearchControls(totalMatches);
  setStatus('シート一覧');
  setBusy(false);
  focusMenuTrigger(returnTarget);
}
