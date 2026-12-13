import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/** ドラッグ位置の計算に必要な画面要素だけを用意します。 */
function createDragContext({
  folders = [],
  unassigned = null,
  mutations = [],
  pending = { count: 0 },
} = {}) {
  // イベント登録とバーの参照を最小限の代用品で受けます。
  const indicator = { style: {}, hidden: true };
  const context = vm.createContext({
    document: {
      getElementById: (id) =>
        id === 'drop-indicator' ? indicator : unassigned,
      addEventListener() {},
    },
    foldersElement: {
      querySelectorAll: () => [...folders, unassigned].filter(Boolean),
    },
    mutate: (...args) => mutations.push(args),
    isSheetSearchActive: () => false,
    applyPendingRemoteState: () => {
      pending.count += 1;
    },
  });
  vm.runInContext(
    readFileSync(new URL('../src/client/drag.js', import.meta.url), 'utf8'),
    context,
  );
  return context;
}

/** フォルダと余白の位置関係を再現します。 */
function section(id, headingTop, sectionBottom, listTop, closed = false) {
  const heading = {
    getBoundingClientRect: () => ({
      left: 0,
      right: 200,
      top: headingTop,
      bottom: headingTop + 34,
      height: 34,
    }),
  };
  const list = {
    parentElement: { dataset: { collapsed: String(closed) } },
    querySelectorAll: () => [row(10)],
    getBoundingClientRect: () => ({
      left: 20,
      top: listTop,
      width: 180,
    }),
  };
  const result = {
    dataset: { folderId: id },
    classList: { contains: (name) => name === 'folder-section' },
    getBoundingClientRect: () => ({ bottom: sectionBottom }),
    querySelector: (selector) =>
      selector === '.folder-heading' ? heading : list,
  };
  heading.closest = () => ({ previousElementSibling: null });
  return result;
}

/** シート ID を保持した行の代用品を作ります。 */
function row(id) {
  return {
    dataset: { sheetId: String(id) },
    getBoundingClientRect: () => ({ top: 50, bottom: 77 }),
  };
}

test('同じ一覧の後方へ動かすと移動元を挿入番号から除く', () => {
  const context = createDragContext();
  const rows = [row(10), row(20), row(30)];
  const list = { querySelectorAll: () => rows };

  // 別の一覧から来た場合は、境界番号をそのまま使います。
  assert.equal(context.insertionIndex(list, 10, 3), 2);
  assert.equal(context.insertionIndex(list, 30, 0), 0);
  assert.equal(context.insertionIndex(list, 40, 3), 3);
});

test('並びが変わらないドロップでは保存せずキャンセルする', () => {
  const mutations = [];
  const pending = { count: 0 };
  const context = createDragContext({ mutations, pending });
  const rows = [row(10), row(20), row(30)];
  const list = { querySelectorAll: () => rows };
  const transfer = {
    setData() {},
    setDragImage() {},
  };
  const source = {
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
  };
  const start = () =>
    context.startSheetDrag(
      { clientX: 0, clientY: 0, dataTransfer: transfer },
      source,
      20,
    );

  // 前後どちらの境界でも結果が元の位置なら、通信しません。
  start();
  context.finishSheetDrop({ list, folderId: 'a', boundary: 1 });
  start();
  context.finishSheetDrop({ list, folderId: 'a', boundary: 2 });
  assert.equal(mutations.length, 0);
  assert.equal(pending.count, 2);
  assert.equal(context.document.getElementById('drop-indicator').hidden, true);

  // 別の位置や別フォルダへの移動では、従来どおり保存します。
  start();
  context.finishSheetDrop({ list, folderId: 'a', boundary: 0 });
  assert.deepEqual(mutations[0], ['moveExplorerSheet', 20, 'a', 0]);
  const otherList = { querySelectorAll: () => [row(40)] };
  start();
  context.finishSheetDrop({
    list: otherList,
    folderId: 'b',
    boundary: 1,
  });
  assert.deepEqual(mutations[1], ['moveExplorerSheet', 20, 'b', 1]);
});

test('開いた見出しの上半分は前のフォルダ末尾へ向ける', () => {
  const context = createDragContext();
  const previousList = {
    parentElement: { dataset: { collapsed: 'false' } },
    querySelectorAll: () => [row(10), row(20)],
    getBoundingClientRect: () => ({ left: 20, top: 50, width: 180 }),
  };
  const previous = {
    dataset: { folderId: 'first' },
    classList: { contains: () => true },
    querySelector: (selector) =>
      selector === '.sheet-list' ? previousList : null,
  };
  const list = {
    parentElement: { dataset: { collapsed: 'false' } },
    querySelectorAll: () => [row(30)],
    getBoundingClientRect: () => ({ left: 20, top: 100, width: 180 }),
  };
  const heading = {
    getBoundingClientRect: () => ({ top: 80, bottom: 114, height: 34 }),
    closest: () => ({ previousElementSibling: previous }),
  };
  const position = context.headingDropPosition(heading, list, 'second', {
    clientY: 90,
  });

  assert.equal(position.folderId, 'first');
  assert.equal(position.boundary, 2);
  const lower = context.headingDropPosition(heading, list, 'second', {
    clientY: 110,
  });
  assert.equal(lower.folderId, 'second');
  assert.equal(lower.boundary, 0);
});

test('閉じたフォルダの見出しは上下とも同じフォルダ末尾へ向ける', () => {
  const context = createDragContext();
  const list = {
    parentElement: { dataset: { collapsed: 'true' } },
    querySelectorAll: () => [row(10), row(20)],
    getBoundingClientRect: () => ({ left: 20, top: 100, width: 180 }),
  };
  const heading = {
    getBoundingClientRect: () => ({ top: 80, bottom: 114, height: 34 }),
    closest: () => ({
      previousElementSibling: { classList: { contains: () => true } },
    }),
  };

  // 上側でも下側でも、閉じた一覧の最後を保存先にします。
  for (const clientY of [82, 110]) {
    const position = context.headingDropPosition(heading, list, 'closed', {
      clientY,
    });
    assert.equal(position.folderId, 'closed');
    assert.equal(position.boundary, 2);
    assert.equal(position.marker.y, 114);
  }
});

test('未分類の見出し上半分は直前のフォルダ末尾へ向ける', () => {
  // 未分類も通常フォルダと同じ親要素の直下に描画されます。
  const previous = section('last', 0, 75, 38);
  const unassigned = section('', 80, 155, 118);
  const heading = unassigned.querySelector('.folder-heading');
  heading.closest = () => ({ previousElementSibling: previous });
  const context = createDragContext({
    folders: [previous],
    unassigned,
  });

  // 未分類も同じ親のフォルダ行として扱い、直前の兄弟を参照します。
  const position = context.headingDropPosition(
    heading,
    unassigned.querySelector('.sheet-list'),
    null,
    { clientY: 85 },
  );
  assert.equal(position.folderId, 'last');
  assert.equal(position.boundary, 1);

  // フォルダがない場合は、未分類の先頭が移動先です。
  heading.closest = () => ({ previousElementSibling: null });
  const first = context.headingDropPosition(
    heading,
    unassigned.querySelector('.sheet-list'),
    null,
    { clientY: 85 },
  );
  assert.equal(first.folderId, null);
  assert.equal(first.boundary, 0);
});

test('フォルダ間と見出し直下の余白でも挿入位置を返す', () => {
  const first = section('first', 0, 75, 38);
  const second = section('second', 80, 155, 118);
  const unassigned = section('', 160, 235, 198);
  const context = createDragContext({
    folders: [first, second],
    unassigned,
  });

  // フォルダ間は上のフォルダ末尾、見出し直下は同じフォルダ先頭です。
  const between = context.resolveGapPosition({ clientX: 100, clientY: 77 });
  assert.equal(between.folderId, 'first');
  assert.equal(between.boundary, 1);
  const underHeading = context.resolveGapPosition({
    clientX: 100,
    clientY: 116,
  });
  assert.equal(underHeading.folderId, 'second');
  assert.equal(underHeading.boundary, 0);
  assert.equal(context.resolveGapPosition({ clientX: 100, clientY: -5 }), null);
});

test('同じフォルダ境界の前後でバーを同じ高さに表示する', () => {
  const first = section('first', 0, 75, 38);
  const second = section('second', 80, 155, 118);
  const unassigned = section('', 160, 235, 198);
  const context = createDragContext({ folders: [first, second], unassigned });

  // 上のフォルダの後と下のフォルダの前は、どちらも下の見出し上端です。
  assert.equal(context.folderDropPosition(first, { clientY: 60 }).marker.y, 80);
  assert.equal(
    context.folderDropPosition(second, { clientY: 81 }).marker.y,
    80,
  );
  assert.equal(
    context.folderDropPosition(second, { clientY: 130 }).marker.y,
    160,
  );
  assert.equal(
    context.folderDropPosition(unassigned, { clientY: 160 }).marker.y,
    160,
  );
  assert.equal(
    context.folderDropPosition(unassigned, { clientY: 195 }).boundary,
    3,
  );
  assert.equal(
    context.folderDropPosition(unassigned, { clientY: 195 }).marker.y,
    235,
  );
});

test('未分類を含む境界から移動元を除いた位置を求める', () => {
  const first = section('first', 0, 75, 38);
  const unassigned = section('', 80, 155, 118);
  delete unassigned.dataset.folderId;
  const last = section('last', 160, 235, 198);
  const context = createDragContext({ folders: [first, unassigned, last] });

  // 未分類の後方移動と、未分類より下の通常フォルダの前方移動を数えます。
  assert.equal(context.folderInsertionIndex(null, 3), 2);
  assert.equal(context.folderInsertionIndex('last', 0), 0);
});

test('子要素への進入時にもドロップを受け付ける', () => {
  const context = createDragContext();
  const transfer = {
    dropEffect: 'none',
    setData() {},
    setDragImage() {},
  };
  context.startSheetDrag(
    { clientX: 10, clientY: 10, dataTransfer: transfer },
    { getBoundingClientRect: () => ({ left: 0, top: 0 }) },
    10,
  );

  // ネストした行に入る瞬間でも、キャプチャ段階で不可表示を防ぎます。
  let accepted = false;
  context.acceptSidebarDrag({
    type: 'dragenter',
    target: { closest: () => ({ className: 'sheet-list' }) },
    dataTransfer: transfer,
    preventDefault: () => {
      accepted = true;
    },
  });
  assert.equal(accepted, true);
  assert.equal(transfer.dropEffect, 'move');
});
