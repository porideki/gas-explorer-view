import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/** シート行の要素構成を、最小限の DOM で検証します。 */
function createSheetContext() {
  // 子要素の順序と属性だけを記録する画面要素を作ります。
  const document = {
    createElement(tagName) {
      return {
        tagName,
        children: [],
        dataset: {},
        attributes: {},
        listeners: {},
        append(...children) {
          this.children.push(...children);
        },
        setAttribute(name, value) {
          this.attributes[name] = value;
        },
        addEventListener(name, listener) {
          this.listeners[name] = listener;
        },
      };
    },
  };
  const context = vm.createContext({
    document,
    currentState: { activeSheetId: 10 },
    applyItemColors() {},
    createMenuTrigger: () => ({ className: 'menu-trigger' }),
    isSheetSearchActive: () => false,
  });
  vm.runInContext(
    readFileSync(new URL('../src/client/sheet.js', import.meta.url), 'utf8'),
    context,
  );
  return context;
}

test('非表示シートの名前は文字として描画し、目のアイコンをメニューの左に置く', () => {
  const context = createSheetContext();

  // 無効なボタンの配色を使わず、右側の操作ボタンの直前にアイコンを置きます。
  const row = context.createSheetItem({
    id: 20,
    name: '非表示シート',
    hidden: true,
    color: null,
  });
  assert.equal(row.dataset.hidden, 'true');
  assert.equal(row.children[0].tagName, 'span');
  assert.equal(row.children[0].textContent, '非表示シート');
  assert.equal(row.children[0].title, '非表示シート');
  assert.equal(row.children[1].className, 'sheet-state-icon hidden-sheet-icon');
  assert.equal(row.children[1].attributes['aria-label'], '非表示');
  assert.equal(row.children[2].className, 'menu-trigger');
});

test('保護シートの錠アイコンを目のアイコンと横並びにする', () => {
  const context = createSheetContext();

  // 両方の状態を持つシートでは、名前、目、錠、メニューの順に並べます。
  const row = context.createSheetItem({
    id: 20,
    name: '保護された非表示シート',
    hidden: true,
    protected: true,
    color: null,
  });
  assert.equal(row.children[1].className, 'sheet-state-icon hidden-sheet-icon');
  assert.equal(
    row.children[2].className,
    'sheet-state-icon protected-sheet-icon',
  );
  assert.equal(row.children[2].attributes['aria-label'], '保護中');
  assert.equal(row.children[3].className, 'menu-trigger');
});

test('表示中の保護シートにも錠アイコンを表示する', () => {
  const context = createSheetContext();

  // 表示中のシートでは名前とメニューの間に錠だけを置きます。
  const row = context.createSheetItem({
    id: 10,
    name: '保護されたシート',
    hidden: false,
    protected: true,
    color: null,
  });
  assert.equal(row.children[0].tagName, 'button');
  assert.equal(
    row.children[1].className,
    'sheet-state-icon protected-sheet-icon',
  );
  assert.equal(row.children[2].className, 'menu-trigger');
});

test('表示シートの名前は移動できるボタンのままにする', () => {
  const context = createSheetContext();

  // 通常のシートには非表示アイコンを増やしません。
  const row = context.createSheetItem({
    id: 10,
    name: '表示シート',
    hidden: false,
    color: null,
  });
  assert.equal(row.children[0].tagName, 'button');
  assert.equal(row.children[0].title, '表示シート');
  assert.equal(row.children[1].className, 'menu-trigger');
});

test('シート行からドラッグし、操作ボタンからは開始しない', () => {
  const context = createSheetContext();
  const starts = [];
  context.startSheetDrag = (...args) => starts.push(args);
  const row = context.createSheetItem({
    id: 10,
    name: '表示シート',
    hidden: false,
    color: null,
  });

  // シート名と余白を移動元にし、メニューと削除はドラッグを取り消します。
  assert.equal(row.draggable, true);
  for (const selector of ['', '.sheet']) {
    row.listeners.dragstart({
      target: { closest: () => null, className: selector },
    });
  }
  assert.equal(starts.length, 2);
  assert.equal(starts[0][1], row);
  assert.equal(starts[0][2], 10);
  for (const selector of ['.menu-trigger', '.remove-sheet']) {
    let prevented = false;
    row.listeners.dragstart({
      target: { closest: () => selector },
      preventDefault: () => {
        prevented = true;
      },
    });
    assert.equal(prevented, true);
  }
  assert.equal(starts.length, 2);
});
