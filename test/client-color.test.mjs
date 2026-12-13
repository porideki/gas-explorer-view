import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/** サイドバーの実際のスクリプトから色計算関数を読み込みます。 */
function loadSidebarColors() {
  // 初期化時に必要な画面要素と GAS 通信だけを代用します。
  const html = readFileSync(
    new URL('../dist/Sidebar.html', import.meta.url),
    'utf8',
  );
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'サイドバーのスクリプトが見つかりません。');
  const element = () => ({
    addEventListener() {},
    setAttribute() {},
    getAttribute() {},
    classList: { toggle() {}, add() {}, remove() {} },
  });
  const runner = {
    withSuccessHandler() {
      return this;
    },
    withFailureHandler() {
      return this;
    },
    getExplorerState() {},
  };
  const context = vm.createContext({
    document: {
      getElementById: element,
      querySelector: element,
      addEventListener() {},
    },
    window: { addEventListener() {} },
    google: { script: { run: runner } },
    setInterval() {},
    clearInterval() {},
  });
  vm.runInContext(script, context);
  return context;
}

test('フォルダとシートに共通する、読みやすい表示色を作る', () => {
  const colors = loadSidebarColors();

  // 明暗と色相を網羅する色で、通常時とホバー時の対比を確認します。
  const levels = [0, 64, 128, 192, 255];
  for (const red of levels) {
    for (const green of levels) {
      for (const blue of levels) {
        const saved =
          '#' +
          [red, green, blue]
            .map((value) => value.toString(16).padStart(2, '0'))
            .join('');
        const display = colors.getItemDisplayColors(saved);
        for (const surface of [display.fill, display.hover]) {
          assert.ok(
            colors.getContrastRatio('#3c4043', surface) >= 4.5,
            saved + ' の文字',
          );
        }
        for (const surface of [display.fill, display.hover, '#ffffff']) {
          assert.ok(
            colors.getContrastRatio(display.outline, surface) >= 3.5,
            saved + ' の輪郭',
          );
        }
      }
    }
  }

  // 濃色は輪郭に元の指定色を保ち、淡色だけを調整します。
  assert.equal(colors.getItemDisplayColors('#1a237e').outline, '#1a237e');
  assert.notEqual(colors.getItemDisplayColors('#ffeb3b').outline, '#ffeb3b');
  assert.equal(colors.getContrastRatio('#000000', '#ffffff'), 21);
});

test('フォルダ見出しとシート行に同じ表示用の色を設定する', () => {
  const colors = loadSidebarColors();

  // 保存色から作った Fill・ホバー色・輪郭色を共通の変数へ反映します。
  const properties = new Map();
  const element = {
    dataset: {},
    style: { setProperty: (name, value) => properties.set(name, value) },
  };
  colors.applyItemColors(element, '#ffeb3b');
  const display = colors.getItemDisplayColors('#ffeb3b');
  assert.equal(element.dataset.colored, 'true');
  assert.equal(properties.get('--item-fill'), display.fill);
  assert.equal(properties.get('--item-hover'), display.hover);
  assert.equal(properties.get('--item-outline'), display.outline);
});
