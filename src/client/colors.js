/** 2つの16進色を指定した割合で混ぜます。 */
function mixHexColors(from, to, amount) {
  // 3つの色成分を混ぜ、CSS で扱える #RRGGBB へ戻します。
  const channels = [1, 3, 5].map((index) => {
    const start = parseInt(from.slice(index, index + 2), 16);
    const end = parseInt(to.slice(index, index + 2), 16);
    return Math.round(start * (1 - amount) + end * amount)
      .toString(16)
      .padStart(2, '0');
  });
  return '#' + channels.join('');
}

/** WCAG の相対輝度を計算します。 */
function getLuminance(color) {
  // sRGB の各成分を線形化し、人の視覚に応じた重みで合計します。
  const channels = [1, 3, 5].map((index) => {
    const value = parseInt(color.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

/** 2色のコントラスト比を返します。 */
function getContrastRatio(first, second) {
  // 明るい色を分子に置き、WCAG の比率へ変換します。
  const firstLuminance = getLuminance(first);
  const secondLuminance = getLuminance(second);
  return (
    (Math.max(firstLuminance, secondLuminance) + 0.05) /
    (Math.min(firstLuminance, secondLuminance) + 0.05)
  );
}

/** 保存した任意色から、読みやすい見出しと行の表示色を作ります。 */
function getItemDisplayColors(color) {
  // 淡い背景とホバー背景を作り、輪郭には元の色を優先します。
  const fill = mixHexColors(color, '#ffffff', 0.85);
  const hover = mixHexColors(color, '#ffffff', 0.8);
  const surfaces = [fill, hover, '#ffffff'];
  const visible = (candidate) =>
    surfaces.every((surface) => getContrastRatio(candidate, surface) >= 3.5);
  if (visible(color)) return { fill, hover, outline: color };

  // 淡い指定色だけ、全背景に対して見えるところまで暗くします。
  let lower = 0;
  let upper = 1;
  for (let index = 0; index < 12; index += 1) {
    const middle = (lower + upper) / 2;
    if (visible(mixHexColors(color, '#000000', middle))) upper = middle;
    else lower = middle;
  }
  const outline = mixHexColors(color, '#000000', upper);
  return { fill, hover, outline: visible(outline) ? outline : '#000000' };
}

/** フォルダ見出しとシート行に、共通の表示用配色を適用します。 */
function applyItemColors(element, color) {
  // 保存値を検証し、元の色を変えずに表示用の CSS 変数を設定します。
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return;
  const colors = getItemDisplayColors(color);
  element.dataset.colored = 'true';
  element.style.setProperty('--item-fill', colors.fill);
  element.style.setProperty('--item-hover', colors.hover);
  element.style.setProperty('--item-outline', colors.outline);
}
