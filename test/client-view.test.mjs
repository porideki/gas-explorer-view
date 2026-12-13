import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/** 描画後の要素とイベント登録を確認できる簡易要素を作ります。 */
function element(tagName = 'div') {
  // 子要素と属性を保持し、サイドバーで使用する DOM 操作だけを再現します。
  return {
    tagName,
    children: [],
    dataset: {},
    attributes: {},
    listeners: {},
    append(...children) {
      this.children.push(...children);
    },
    replaceChildren(...children) {
      this.children = children;
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    addEventListener(name, listener) {
      this.listeners[name] = listener;
    },
  };
}

/** 共通のフォルダ描画に必要な画面処理を用意します。 */
function createViewContext() {
  // シート行や通信の代用品を渡し、フォルダの構造だけを確認します。
  const foldersElement = element();
  const dropTargets = [];
  const context = vm.createContext({
    document: { createElement: element },
    foldersElement,
    collapsedFolders: new Set(),
    closeContextMenu: () => null,
    applyItemColors() {},
    createMenuTrigger: () => element('button'),
    createSheetItem: () => element('li'),
    showEmptyList() {},
    bindDropTarget: (target, list, id) =>
      dropTargets.push({ target, list, id }),
    bindFolderDrag() {},
    bindFolderDropTarget() {},
    suppressFolderClick: false,
    busy: false,
    status: { getAttribute: () => 'status' },
    setStatus() {},
    setBusy() {},
    focusMenuTrigger() {},
  });
  vm.runInContext(
    readFileSync(new URL('../src/client/view.js', import.meta.url), 'utf8'),
    context,
  );
  return { context, foldersElement, dropTargets };
}

test('通常フォルダと未分類を同じ表示用配列と描画処理で扱う', () => {
  const { context, foldersElement, dropTargets } = createViewContext();
  const state = {
    folders: [{ id: 'a', name: '仕事', sheetIds: [10], color: null }],
    unassignedSheetIds: [20],
    sheets: [{ id: 10 }, { id: 20 }],
  };

  // 未分類は独立した保存値から作り、同じ親へ指定位置に追加します。
  const folders = context.createViewFolders(state);
  assert.deepEqual(
    Array.from(folders, (folder) => folder.kind),
    ['folder', 'unassigned'],
  );
  assert.equal(folders[1].id, null);
  assert.deepEqual(Array.from(folders[1].sheetIds), [20]);
  assert.deepEqual(
    Array.from(
      context.createViewFolders({ ...state, unassignedIndex: 0 }),
      (folder) => folder.kind,
    ),
    ['unassigned', 'folder'],
  );
  context.render(state);
  assert.equal(foldersElement.children.length, 2);
  const [regular, unassigned] = foldersElement.children;
  assert.equal(regular.dataset.folderKind, 'folder');
  assert.equal(unassigned.dataset.folderKind, 'unassigned');
  assert.equal(unassigned.id, 'unassigned-section');
  assert.equal(unassigned.children[1].children[0].id, 'unassigned');

  // 未分類には変更・削除の操作を作らず、開閉とドロップは両方に登録します。
  assert.equal(regular.children[0].children.length, 5);
  assert.equal(unassigned.children[0].children.length, 2);
  assert.deepEqual(
    dropTargets.map((item) => item.id),
    ['a', 'a', null, null],
  );

  // 未分類の開閉状態も共通の集合に保存し、再描画後の操作名へ反映します。
  unassigned.children[0].children[0].listeners.click();
  context.render(state);
  const collapsedUnassigned = foldersElement.children[1];
  assert.equal(collapsedUnassigned.children[1].dataset.collapsed, 'true');
  assert.equal(
    collapsedUnassigned.children[0].children[0].attributes['aria-label'],
    '未分類 を展開する',
  );

  // 通常フォルダがなくても、未分類を同じ描画処理で表示します。
  context.render({ ...state, folders: [] });
  assert.equal(foldersElement.children.length, 1);
  assert.equal(foldersElement.children[0].dataset.folderKind, 'unassigned');
});

test('自動更新の再描画ではエラー通知を維持する', () => {
  const { context } = createViewContext();
  const messages = [];
  const state = { folders: [], unassignedSheetIds: [], sheets: [] };

  // 通信エラー中の背景描画では通知を触らず、保存後の描画では通常表示へ戻します。
  context.status.getAttribute = () => 'alert';
  context.setStatus = (message) => messages.push(message);
  context.render(state);
  assert.deepEqual(messages, []);
  context.busy = true;
  context.render(state);
  assert.deepEqual(messages, ['シート一覧']);
});
