import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/** 共通ダイアログの開閉とフォーカス移動を検証する画面要素を用意します。 */
function createDialogContext() {
  const listeners = new Map();
  let focused = 0;
  let applyPending = () => {};
  let focusCandidates = [];
  const returnFocus = {
    isConnected: true,
    focus() {
      focused += 1;
    },
  };
  const sidebarDialog = {
    open: false,
    returnValue: '',
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    showModal() {
      this.open = true;
    },
    close(value = '') {
      this.returnValue = value;
      this.open = false;
      listeners.get('close')?.();
      listeners.delete('close');
    },
  };
  const dialogTitle = {};
  const dialogMessage = {};
  const dialogContent = {
    replaceChildren(...children) {
      this.children = children;
    },
  };
  const dialogActions = {
    replaceChildren(...children) {
      this.children = children;
    },
  };
  const context = vm.createContext({
    sidebarDialog,
    dialogTitle,
    dialogMessage,
    dialogContent,
    dialogActions,
    document: {
      activeElement: returnFocus,
      createElement: () => ({}),
      querySelectorAll: () => focusCandidates,
    },
    refreshButton: returnFocus,
    applyPendingRemoteState: () => applyPending(),
  });
  const script = readFileSync(
    new URL('../src/client/dialog.js', import.meta.url),
    'utf8',
  );
  vm.runInContext(script, context);
  return {
    context,
    sidebarDialog,
    dialogTitle,
    dialogMessage,
    dialogContent,
    dialogActions,
    returnFocus,
    getFocusedCount: () => focused,
    setApplyPending: (callback) => {
      applyPending = callback;
    },
    setFocusCandidates: (candidates) => {
      focusCandidates = candidates;
    },
  };
}

test('削除確認は選択結果を返し、キャンセルと Escape を区別する', async () => {
  const ui = createDialogContext();
  const actions = [
    { value: 'cancel', label: 'キャンセル' },
    { value: 'delete', label: '削除' },
  ];

  // 削除確認で選んだ操作を返し、元のボタンへフォーカスを戻します。
  const deleted = ui.context.openSidebarDialog({
    title: 'シートを削除',
    message: '削除しますか？',
    actions,
    returnFocus: ui.returnFocus,
  });
  assert.equal(ui.dialogTitle.textContent, 'シートを削除');
  assert.equal(ui.dialogMessage.textContent, '削除しますか？');
  assert.deepEqual(
    ui.dialogActions.children.map(({ value, textContent }) => ({
      value,
      textContent,
    })),
    [
      { value: 'cancel', textContent: 'キャンセル' },
      { value: 'delete', textContent: '削除' },
    ],
  );
  ui.sidebarDialog.close('delete');
  assert.equal(await deleted, 'delete');
  assert.equal(ui.getFocusedCount(), 1);

  // 前回の確定値を消し、Escape とキャンセルでは削除を実行しません。
  const escaped = ui.context.openSidebarDialog({
    title: 'フォルダを削除',
    actions,
  });
  assert.equal(ui.sidebarDialog.returnValue, '');
  ui.sidebarDialog.close();
  assert.equal(await escaped, null);

  const canceled = ui.context.openSidebarDialog({
    title: 'フォルダを削除',
    actions,
  });
  ui.sidebarDialog.close('cancel');
  assert.equal(await canceled, 'cancel');
});

test('説明ダイアログは閉じる操作だけを表示し、任意の内容も差し込める', async () => {
  const ui = createDialogContext();
  const content = {};

  // エラー全文では既定の閉じる操作を使い、将来の入力欄を置ける領域も確認します。
  const closed = ui.context.openSidebarDialog({
    title: 'エラーの詳細',
    message: '操作に失敗しました。',
    content,
  });
  assert.equal(ui.dialogActions.children.length, 1);
  assert.equal(ui.dialogActions.children[0].textContent, '閉じる');
  assert.equal(ui.dialogContent.children[0], content);
  ui.sidebarDialog.close('close');
  assert.equal(await closed, 'close');
});

test('保留更新で削除ボタンが置き換わっても同じ対象へフォーカスを戻す', async () => {
  const ui = createDialogContext();
  ui.returnFocus.dataset = { dialogFocusKey: 'sheet:10' };
  let replacementFocused = false;
  const replacement = {
    dataset: { dialogFocusKey: 'sheet:10' },
    focus() {
      replacementFocused = true;
    },
  };

  // ダイアログを閉じた際の保留状態の描画で、元のボタンを差し替えます。
  ui.setApplyPending(() => {
    ui.returnFocus.isConnected = false;
    ui.setFocusCandidates([replacement]);
  });
  const closed = ui.context.openSidebarDialog({
    title: 'シートを削除',
    returnFocus: ui.returnFocus,
  });
  ui.sidebarDialog.close('cancel');
  assert.equal(await closed, 'cancel');
  assert.equal(replacementFocused, true);
  assert.equal(ui.getFocusedCount(), 0);
});
