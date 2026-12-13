import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/** サイドバーのメニュー操作を、最小限の画面と GAS 通信で実行します。 */
function createMenuContext() {
  // メニューのイベント、現在のフォーカス、再描画後のボタンを記録します。
  const events = new Map();
  const body = {};
  const menuItem = { isConnected: true };
  let trigger;
  let focusedCount = 0;
  const timeouts = [];
  const loggedErrors = [];
  const document = {
    body,
    activeElement: menuItem,
    getElementById(id) {
      return elements.get(id);
    },
    querySelector(selector) {
      if (selector === '.create-sheet:not([hidden])') return null;
      return { addEventListener() {} };
    },
    querySelectorAll(selector) {
      return selector === '.menu-trigger' && trigger ? [trigger] : [];
    },
    addEventListener(name, handler) {
      events.set(name, handler);
    },
  };
  const createTrigger = () => ({
    dataset: { itemKind: 'sheet', itemId: '10' },
    focus() {
      focusedCount += 1;
      document.activeElement = this;
    },
  });
  trigger = createTrigger();
  const menu = {
    hidden: false,
    contains(element) {
      return element === menuItem;
    },
  };
  const statusAttributes = new Map();
  const status = {
    textContent: '',
    setAttribute(name, value) {
      statusAttributes.set(name, value);
    },
    getAttribute(name) {
      return statusAttributes.get(name);
    },
  };
  const errorDetails = { hidden: true, title: '', addEventListener() {} };
  const elements = new Map([
    ['sheet-search', { value: '', disabled: false, addEventListener() {} }],
    ['context-menu', menu],
    ['sidebar-dialog', { open: false }],
    ['status', status],
    ['error-details', errorDetails],
    [
      'refresh',
      {
        addEventListener() {},
        classList: { add() {}, remove() {}, toggle() {} },
        focus() {
          focusedCount += 1;
          document.activeElement = this;
        },
      },
    ],
  ]);
  const generic = () => ({
    addEventListener() {},
    setAttribute() {},
    getAttribute() {},
    classList: { toggle() {} },
  });
  const originalGet = document.getElementById;
  document.getElementById = (id) => originalGet(id) ?? generic();
  const runner = {
    withSuccessHandler(handler) {
      this.success = handler;
      return this;
    },
    withFailureHandler(handler) {
      this.failure = handler;
      return this;
    },
    getExplorerState() {},
    setExplorerSheetColor() {
      trigger = createTrigger();
      this.success({ version: 3 });
    },
  };

  // 実際の画面スクリプトを読み込み、描画だけを検証用の記録に置き換えます。
  const html = readFileSync(
    new URL('../dist/Sidebar.html', import.meta.url),
    'utf8',
  );
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'サイドバーのスクリプトが見つかりません。');
  const context = vm.createContext({
    document,
    window: { addEventListener() {} },
    google: { script: { run: runner } },
    console: { error: (...args) => loggedErrors.push(args) },
    setInterval() {},
    clearInterval() {},
    setTimeout(callback) {
      timeouts.push(callback);
    },
  });
  vm.runInContext(script, context);
  vm.runInContext(
    'render = (state) => { globalThis.renderedState = state; pendingRemoteState = undefined; }',
    context,
  );
  vm.runInContext(
    "menuTarget = { kind: 'sheet', id: 10 }; pendingRemoteState = { version: 2 }",
    context,
  );
  return {
    context,
    document,
    events,
    menu,
    timeouts,
    getFocusedCount: () => focusedCount,
    getTrigger: () => trigger,
    getRefreshButton: () => elements.get('refresh'),
    getStatus: () => status,
    getErrorDetails: () => errorDetails,
    getLoggedErrors: () => loggedErrors,
    getSidebarDialog: () => elements.get('sidebar-dialog'),
    getRunner: () => runner,
    removeTrigger: () => {
      trigger = null;
    },
  };
}

test('Escape でメニューを閉じると保留状態を反映してフォーカスを戻す', () => {
  const { context, document, events, menu, getFocusedCount, getTrigger } =
    createMenuContext();

  // フォーカス移動を伴わない Escape でも保留状態を直ちに描画します。
  let prevented = false;
  events.get('keydown')({
    key: 'Escape',
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.equal(menu.hidden, true);
  assert.equal(context.renderedState.version, 2);
  assert.equal(document.activeElement, getTrigger());
  assert.equal(getFocusedCount(), 1);
});

test('色の保存後は再描画された対象のメニューボタンへ戻す', () => {
  const { context, document, getFocusedCount, getTrigger } =
    createMenuContext();

  // 保存結果で古いボタンが置き換わっても、同じシートの新しいボタンを探します。
  context.mutate('setExplorerSheetColor', 10, '#123456');
  assert.equal(context.renderedState.version, 3);
  assert.equal(document.activeElement, getTrigger());
  assert.equal(getFocusedCount(), 1);
});

test('メニュー外のクリック後に保留状態を反映し、クリック先のフォーカスを保つ', () => {
  const { context, document, events, menu, timeouts, getFocusedCount } =
    createMenuContext();

  // クリック処理が終わってから保留状態を描画し、フォーカスは奪いません。
  const clicked = { isConnected: true };
  events.get('pointerdown')({ target: clicked });
  assert.equal(menu.hidden, true);
  assert.equal(context.renderedState, undefined);
  document.activeElement = clicked;
  timeouts.shift()();
  assert.equal(context.renderedState.version, 2);
  assert.equal(document.activeElement, clicked);
  assert.equal(getFocusedCount(), 0);
});

test('対象が外部で削除されても表示中のボタンへフォーカスを戻す', () => {
  const { document, events, removeTrigger, getRefreshButton } =
    createMenuContext();

  // 保留状態の描画で対象が消えた場合、更新ボタンへ移動します。
  removeTrigger();
  events.get('keydown')({ key: 'Escape', preventDefault() {} });
  assert.equal(document.activeElement, getRefreshButton());
});

test('ダイアログ表示中の自動更新は閉じるまで保留する', () => {
  const { context, menu, getSidebarDialog, getRunner } = createMenuContext();

  // メニューを閉じた状態でもダイアログが開いていれば一覧を描画しません。
  menu.hidden = true;
  getSidebarDialog().open = true;
  context.refresh(true);
  getRunner().success({ version: 4 });
  assert.equal(context.renderedState, undefined);
  assert.equal(vm.runInContext('pendingRemoteState.version', context), 4);

  // ダイアログを閉じた後に最新状態を描画します。
  getSidebarDialog().open = false;
  context.applyPendingRemoteState();
  assert.equal(context.renderedState.version, 4);
});

test('エラー表示中の自動更新は通知と詳細操作を維持する', () => {
  const { context, getRunner, getStatus, getErrorDetails, getLoggedErrors } =
    createMenuContext();

  // 自動更新の開始・成功・失敗で、エラー通知と詳細ボタンを変えません。
  getRunner().success({ version: 1 });
  context.showError(new Error('通信エラー'), 'setExplorerSheetColor');
  const status = getStatus();
  const details = getErrorDetails();
  vm.runInContext('currentState = { version: 1 }', context);
  context.refresh(true);
  assert.equal(status.textContent, '通信エラー');
  assert.equal(status.getAttribute('role'), 'alert');
  assert.equal(details.hidden, false);
  getRunner().success({ version: 1 });
  assert.equal(status.textContent, '通信エラー');
  assert.equal(details.hidden, false);

  context.refresh(true);
  getRunner().failure(new Error('再取得に失敗'));
  assert.equal(status.textContent, '通信エラー');
  assert.equal(status.getAttribute('role'), 'alert');
  assert.equal(details.hidden, false);
  assert.equal(getLoggedErrors().length, 2);
});

test('異なる操作の成功ではエラーを保ち、同じ操作の成功で解除する', () => {
  const { context, getRunner, getStatus, getErrorDetails, getLoggedErrors } =
    createMenuContext();

  // 保存エラーは手動更新の成功では消えず、同じ保存操作の成功で解除します。
  getRunner().success({ version: 1 });
  context.showError(new Error('保存エラー'), 'setExplorerSheetColor');
  context.refresh();
  assert.equal(getStatus().textContent, '保存エラー');
  getRunner().success({ version: 1 });
  assert.equal(getStatus().textContent, '保存エラー');
  context.mutate('setExplorerSheetColor', 10, '#123456');
  assert.equal(getStatus().textContent, 'シート一覧');
  assert.equal(getErrorDetails().hidden, true);

  // 後から起きた別のエラーを表示し、その操作の成功で解除します。
  context.showError(new Error('更新エラー'), 'refresh');
  assert.equal(getStatus().textContent, '更新エラー');
  assert.equal(getLoggedErrors().length, 2);
  context.refresh();
  getRunner().success({ version: 1 });
  assert.equal(getStatus().textContent, 'シート一覧');
});
