// ドラッグ中の移動元と挿入位置を保持します。
let draggedSheetId = null;
let draggedFolderId = null;
let suppressFolderClick = false;
const dropIndicator = document.getElementById('drop-indicator');

/** ドラッグしたフォルダを除いた一覧で、境界の挿入番号を求めます。 */
function folderInsertionIndex(folderId, boundary) {
  const sections = Array.from(
    foldersElement.querySelectorAll(':scope > .folder-section'),
  );
  const sourceIndex = sections.findIndex(
    (section) => (section.dataset.folderId ?? null) === folderId,
  );
  return boundary - Number(sourceIndex >= 0 && sourceIndex < boundary);
}

/** 見出しの空白と名前からだけフォルダをドラッグできるようにします。 */
function bindFolderDrag(heading, section, folderId) {
  heading.addEventListener('dragstart', (event) => {
    if (isSheetSearchActive() || event.target.closest('button')) {
      event.preventDefault();
      return;
    }
    draggedFolderId = folderId === null ? 'unassigned' : folderId;
    suppressFolderClick = true;
    const rect = section.getBoundingClientRect();
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', 'folder:' + draggedFolderId);
    event.dataTransfer.setDragImage(
      heading,
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
  });
}

/** 見出しの上下から、未分類も含む並べ替え境界を求めます。 */
function folderDropPosition(section, event) {
  const sections = Array.from(
    foldersElement.querySelectorAll(':scope > .folder-section'),
  );
  const index = sections.indexOf(section);
  const heading = section.querySelector('.folder-heading');
  const rect = heading.getBoundingClientRect();
  const boundary = index + Number(event.clientY >= rect.top + rect.height / 2);
  // 隣接する「前」と「後」は同じ境界なので、次の見出し上端へ揃えます。
  const nextHeading = sections[boundary]?.querySelector('.folder-heading');
  return {
    boundary,
    marker: {
      x: rect.left,
      y:
        boundary === 0
          ? rect.top
          : (nextHeading?.getBoundingClientRect().top ??
            section.getBoundingClientRect().bottom),
      width: rect.width,
    },
  };
}

/** フォルダをドロップできる範囲を、各フォルダと未分類の領域に設定します。 */
function bindFolderDropTarget(section) {
  section.addEventListener('dragover', (event) => {
    if (draggedFolderId === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    showDropPosition(folderDropPosition(section, event));
  });
  section.addEventListener('drop', (event) => {
    if (draggedFolderId === null) return;
    event.preventDefault();
    event.stopPropagation();
    const folderId = draggedFolderId === 'unassigned' ? null : draggedFolderId;
    const targetIndex = folderInsertionIndex(
      folderId,
      folderDropPosition(section, event).boundary,
    );
    const sourceIndex = Array.from(
      foldersElement.querySelectorAll(':scope > .folder-section'),
    ).findIndex((item) => (item.dataset.folderId ?? null) === folderId);
    clearFolderDrag();
    if (sourceIndex === targetIndex) return applyPendingRemoteState();
    mutate('moveExplorerFolder', folderId, targetIndex);
  });
}

/** ドラッグ表示を消し、直後に発生するクリックだけを抑止します。 */
function clearFolderDrag() {
  draggedFolderId = null;
  dropIndicator.hidden = true;
  setTimeout(() => {
    suppressFolderClick = false;
  }, 0);
}

/** 表示中の境界を、移動元を除いた挿入番号に直します。 */
function insertionIndex(list, sheetId, boundary) {
  const rows = Array.from(list.querySelectorAll('.sheet-row'));
  const sourceIndex = rows.findIndex(
    (row) => Number(row.dataset.sheetId) === sheetId,
  );
  return boundary - Number(sourceIndex >= 0 && sourceIndex < boundary);
}

/** 一覧の指定境界に、レイアウトを動かさないバーの座標を返します。 */
function listBoundary(list, boundary) {
  const rows = Array.from(list.querySelectorAll('.sheet-row'));
  const next = rows[boundary];
  const previous = rows[boundary - 1];
  const rect = list.getBoundingClientRect();
  return {
    x: rect.left,
    y: next
      ? next.getBoundingClientRect().top
      : previous
        ? previous.getBoundingClientRect().bottom
        : rect.top,
    width: rect.width,
  };
}

/** 見出しの上半分は直前のフォルダ末尾、下半分は同じフォルダ先頭にします。 */
function headingDropPosition(heading, list, folderId, event) {
  const rect = heading.getBoundingClientRect();
  const closed = list.parentElement.dataset.collapsed === 'true';
  const upper = event.clientY < rect.top + rect.height / 2;
  const previous = heading.closest('.folder-section').previousElementSibling;
  if (!closed && upper && previous?.classList.contains('folder-section')) {
    const previousList = previous.querySelector('.sheet-list');
    const boundary = previousList.querySelectorAll('.sheet-row').length;
    const closed = previousList.parentElement.dataset.collapsed === 'true';
    return {
      list: previousList,
      folderId: previous.dataset.folderId || null,
      boundary,
      marker: closed
        ? {
            ...listBoundary(previousList, boundary),
            y: previous.querySelector('.folder-heading').getBoundingClientRect()
              .bottom,
          }
        : listBoundary(previousList, boundary),
    };
  }

  // 閉じたフォルダは、見出しのどちら側でもそのフォルダの末尾へ入れます。
  const boundary = closed ? list.querySelectorAll('.sheet-row').length : 0;
  return {
    list,
    folderId,
    boundary,
    marker: { ...listBoundary(list, boundary), y: rect.bottom },
  };
}

/** 行とフォルダ見出しのどちらでも、同じルールで移動先を求めます。 */
function resolveDropPosition(element, list, folderId, event) {
  if (element.classList.contains('folder-heading')) {
    return headingDropPosition(element, list, folderId, event);
  }
  const row = event.target.closest('.sheet-row');
  const rows = Array.from(list.querySelectorAll('.sheet-row'));
  const rowIndex = row && list.contains(row) ? rows.indexOf(row) : -1;
  const after =
    rowIndex >= 0 &&
    event.clientY >= row.getBoundingClientRect().top + row.offsetHeight / 2;
  const boundary = rowIndex < 0 ? rows.length : rowIndex + Number(after);
  return { list, folderId, boundary, marker: listBoundary(list, boundary) };
}

/** フォルダの末尾に対応する挿入位置を返します。 */
function sectionEndPosition(section) {
  const list = section.querySelector('.sheet-list');
  const boundary = list.querySelectorAll('.sheet-row').length;
  const closed = list.parentElement.dataset.collapsed === 'true';
  return {
    list,
    folderId: section.dataset.folderId || null,
    boundary,
    marker: closed
      ? {
          ...listBoundary(list, boundary),
          y: section.querySelector('.folder-heading').getBoundingClientRect()
            .bottom,
        }
      : listBoundary(list, boundary),
  };
}

/** 見出しや一覧の間にある余白も、隣接する挿入位置に割り当てます。 */
function resolveGapPosition(event) {
  const sections = Array.from(
    foldersElement.querySelectorAll(':scope > .folder-section'),
  );
  // 一覧より上のツールバーは、余白のドロップ領域に含めません。
  if (
    event.clientY <
    sections[0].querySelector('.folder-heading').getBoundingClientRect().top
  ) {
    return null;
  }
  let previous = null;
  for (const section of sections) {
    const heading = section.querySelector('.folder-heading');
    const headingRect = heading.getBoundingClientRect();
    const sectionRect = section.getBoundingClientRect();
    if (event.clientX < headingRect.left || event.clientX > headingRect.right) {
      return null;
    }
    if (event.clientY < headingRect.top) {
      return previous ? sectionEndPosition(previous) : null;
    }
    if (event.clientY <= sectionRect.bottom) {
      const list = section.querySelector('.sheet-list');
      if (event.clientY < list.getBoundingClientRect().top) {
        return headingDropPosition(
          heading,
          list,
          section.dataset.folderId || null,
          { clientY: headingRect.bottom },
        );
      }
      return sectionEndPosition(section);
    }
    previous = section;
  }
  return null;
}

/** バーを固定配置して、シート一覧の縦方向の寸法を維持します。 */
function showDropPosition(position) {
  dropIndicator.style.left = position.marker.x + 'px';
  dropIndicator.style.top = position.marker.y + 'px';
  dropIndicator.style.width = position.marker.width + 'px';
  dropIndicator.hidden = false;
}

/** 操作の終了時にドラッグ表示を消します。 */
function clearDropPosition() {
  draggedSheetId = null;
  dropIndicator.hidden = true;
}

/** Escape や変化のないドロップでは、保存せずドラッグだけを終了します。 */
function cancelSheetDrag() {
  clearDropPosition();
  applyPendingRemoteState();
}

/** 実際の並びが変わる場合だけ、移動先を保存します。 */
function finishSheetDrop(position) {
  const sheetId = draggedSheetId;
  const targetIndex = insertionIndex(position.list, sheetId, position.boundary);
  const currentIndex = Array.from(
    position.list.querySelectorAll('.sheet-row'),
  ).findIndex((row) => Number(row.dataset.sheetId) === sheetId);

  // 同じ一覧の元の位置へ戻す操作は、Escape と同じく保存処理を行いません。
  if (currentIndex >= 0 && currentIndex === targetIndex) {
    cancelSheetDrag();
    return;
  }
  clearDropPosition();
  mutate('moveExplorerSheet', sheetId, position.folderId, targetIndex);
}

/** シート行全体をカーソルに付くドラッグ画像として使用します。 */
function startSheetDrag(event, row, sheetId) {
  if (isSheetSearchActive()) {
    event.preventDefault();
    return;
  }
  draggedSheetId = sheetId;
  const rect = row.getBoundingClientRect();
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', String(sheetId));
  event.dataTransfer.setDragImage(
    row,
    event.clientX - rect.left,
    event.clientY - rect.top,
  );
}

/** 移動中の表示と確定時に同じ挿入位置の計算を使います。 */
function bindDropTarget(element, list, folderId) {
  element.addEventListener('dragover', (event) => {
    if (draggedSheetId === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    showDropPosition(resolveDropPosition(element, list, folderId, event));
  });
  element.addEventListener('drop', (event) => {
    if (draggedSheetId === null) return;
    event.preventDefault();
    const position = resolveDropPosition(element, list, folderId, event);
    finishSheetDrop(position);
  });
}

document.addEventListener('dragend', cancelSheetDrag);
document.addEventListener('dragend', () => {
  if (draggedFolderId === null) return;
  clearFolderDrag();
  applyPendingRemoteState();
});
/** 子要素へ入る瞬間も、サイドバーの有効領域を移動先として受け付けます。 */
function acceptSidebarDrag(event) {
  if (draggedSheetId === null) return;
  const directTarget = event.target.closest('.sheet-list, .folder-heading');
  const position = directTarget ? null : resolveGapPosition(event);
  if (!directTarget && !position) {
    if (event.type === 'dragover') dropIndicator.hidden = true;
    return;
  }

  // キャプチャ段階で受け付け、ブラウザが子要素への進入時に不可表示へ戻すのを防ぎます。
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  if (position) showDropPosition(position);
}

document.addEventListener('dragenter', acceptSidebarDrag, true);
document.addEventListener('dragover', acceptSidebarDrag, true);
document.addEventListener('drop', (event) => {
  if (draggedSheetId === null) return;
  const position = resolveGapPosition(event);
  if (!position) return cancelSheetDrag();
  event.preventDefault();
  finishSheetDrop(position);
});
