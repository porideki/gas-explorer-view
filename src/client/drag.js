// 行の前後またはフォルダ末尾へのドロップ位置を求めます。
function bindDropTarget(element, list, folderId) {
  element.addEventListener('dragover', (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  });
  element.addEventListener('drop', (event) => {
    event.preventDefault();
    const transferredId = event.dataTransfer.getData('text/plain');
    const sheetId = Number(transferredId);
    if (!transferredId || !Number.isInteger(sheetId)) return;
    const row = event.target.closest('.sheet-row');
    let index =
      row && list.contains(row)
        ? Array.from(list.children).indexOf(row) +
          (event.clientY >
          row.getBoundingClientRect().top + row.offsetHeight / 2
            ? 1
            : 0)
        : list.querySelectorAll('.sheet-row').length;
    const source = document.querySelector(
      '.sheet-row[data-sheet-id="' + sheetId + '"]',
    );
    if (source?.parentElement === list) {
      const sourceIndex = Array.from(list.children).indexOf(source);
      if (sourceIndex < index) index -= 1;
    }
    mutate('moveExplorerSheet', sheetId, folderId, index);
  });
}
