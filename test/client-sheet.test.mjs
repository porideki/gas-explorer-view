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
        append(...children) {
          this.children.push(...children);
        },
        setAttribute(name, value) {
          this.attributes[name] = value;
        },
        addEventListener() {},
      };
    },
  };
  const context = vm.createContext({
    document,
    currentState: { activeSheetId: 10 },
    applyItemColors() {},
    createMenuTrigger: () => ({ className: 'menu-trigger' }),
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
  assert.equal(row.children[1].tagName, 'span');
  assert.equal(row.children[1].textContent, '非表示シート');
  assert.equal(row.children[1].title, '非表示シート');
  assert.equal(row.children[2].className, 'sheet-state-icon hidden-sheet-icon');
  assert.equal(row.children[2].attributes['aria-label'], '非表示');
  assert.equal(row.children[3].className, 'menu-trigger');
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
  assert.equal(row.children[2].className, 'sheet-state-icon hidden-sheet-icon');
  assert.equal(
    row.children[3].className,
    'sheet-state-icon protected-sheet-icon',
  );
  assert.equal(row.children[3].attributes['aria-label'], '保護中');
  assert.equal(row.children[4].className, 'menu-trigger');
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
  assert.equal(row.children[1].tagName, 'button');
  assert.equal(
    row.children[2].className,
    'sheet-state-icon protected-sheet-icon',
  );
  assert.equal(row.children[3].className, 'menu-trigger');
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
  assert.equal(row.children[1].tagName, 'button');
  assert.equal(row.children[1].title, '表示シート');
  assert.equal(row.children[2].className, 'menu-trigger');
});
