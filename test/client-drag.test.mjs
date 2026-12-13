import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/** ドラッグ位置の計算に必要な画面要素だけを用意します。 */
function createDragContext() {
  // イベント登録とバーの参照を最小限の代用品で受けます。
  const indicator = { style: {}, hidden: true };
  const context = vm.createContext({
    document: {
      getElementById: () => indicator,
      addEventListener() {},
    },
  });
  vm.runInContext(
    readFileSync(new URL('../src/client/drag.js', import.meta.url), 'utf8'),
    context,
  );
  return context;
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
