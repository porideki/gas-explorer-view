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
  let createdInput;
  let submittedButton;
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
    querySelector(selector) {
      return this.children.find(
        (button) => selector === `[value="${button.value}"]`,
      );
    },
    requestSubmit(button) {
      submittedButton = button;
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
      createElement: (tag) => {
        const element = {
          tag,
          listeners: new Map(),
          addEventListener(type, handler) {
            this.listeners.set(type, handler);
          },
          setAttribute(name, value) {
            this[name] = value;
          },
          focus() {
            this.focused = true;
          },
        };
        if (tag === 'input') createdInput = element;
        return element;
      },
      querySelectorAll: () => focusCandidates,
    },
    refreshButton: returnFocus,
    showCreateFolderButton: returnFocus,
    applyPendingRemoteState: () => applyPending(),
    busy: false,
    mutate: (...args) => {
      context.mutation = args;
    },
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
    getCreatedInput: () => createdInput,
    getSubmittedButton: () => submittedButton,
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
  assert.equal(ui.dialogActions.children[0].className, undefined);
  assert.equal(ui.dialogActions.children[1].className, 'dialog-primary');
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

test('シート作成ダイアログは入力を検証し、作成時だけ保存する', async () => {
  const ui = createDialogContext();
  const folder = { id: 'folder-1', name: '作業' };

  // 空欄と空白だけの名前を入力欄で防ぎ、Enter は作成ボタンへ送ります。
  ui.context.openCreateSheetDialog(folder, ui.returnFocus);
  const input = ui.getCreatedInput();
  assert.equal(ui.dialogTitle.textContent, '新しいシートを作成');
  assert.equal(input.required, true);
  assert.equal(input.pattern, '.*\\S.*');
  assert.equal(input.form, 'dialog-actions');
  assert.equal(input.focused, true);
  assert.equal(ui.dialogActions.children[0].formNoValidate, true);
  assert.equal(ui.dialogActions.children[1].className, 'dialog-primary');
  let prevented = false;
  input.listeners.get('keydown')({
    key: 'Enter',
    isComposing: false,
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.equal(ui.getSubmittedButton().value, 'create');

  // キャンセルでは保存せず、次に開いたダイアログの確定値だけを送ります。
  ui.sidebarDialog.close('cancel');
  await Promise.resolve();
  assert.equal(ui.context.mutation, undefined);
  ui.context.openCreateSheetDialog(folder, ui.returnFocus);
  ui.getCreatedInput().value = '新規シート';
  ui.sidebarDialog.close('create');
  await Promise.resolve();
  assert.deepEqual(Array.from(ui.context.mutation), [
    'createExplorerSheetInFolder',
    'folder-1',
    '新規シート',
  ]);
});

test('フォルダ作成ダイアログは入力を検証し、作成時だけ保存する', async () => {
  const ui = createDialogContext();

  // フォルダ名を入力するまでは作成できず、Enter は作成操作へ進めます。
  ui.context.openCreateFolderDialog();
  const input = ui.getCreatedInput();
  assert.equal(ui.dialogTitle.textContent, '新しいフォルダを作成');
  assert.equal(input.required, true);
  assert.equal(input.maxLength, 100);
  assert.equal(input.pattern, '.*\\S.*');
  assert.equal(input.form, 'dialog-actions');
  assert.equal(input.focused, true);
  assert.equal(ui.dialogActions.children[0].formNoValidate, true);
  input.listeners.get('keydown')({
    key: 'Enter',
    isComposing: false,
    preventDefault() {},
  });
  assert.equal(ui.getSubmittedButton().value, 'create');

  // キャンセルでは作成せず、次に確定した名前だけを保存します。
  ui.sidebarDialog.close('cancel');
  await Promise.resolve();
  assert.equal(ui.context.mutation, undefined);
  ui.context.openCreateFolderDialog();
  ui.getCreatedInput().value = '新規フォルダ';
  ui.sidebarDialog.close('create');
  await Promise.resolve();
  assert.deepEqual(Array.from(ui.context.mutation), [
    'createExplorerFolder',
    '新規フォルダ',
  ]);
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
  assert.equal(ui.dialogActions.children[0].className, undefined);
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
