// カテゴリ別内訳（帯グラフ・詳細・先月比）のテスト
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createApp, record } = require('./helpers');

const seed = {
  records: [
    record('2026-11-02', '食品', 25000),
    record('2026-11-03', '住居', 80000),
    record('2026-11-04', '医療', 3000),
    record('2026-12-02', '食品', 28000),
    record('2026-12-03', '住居', 80000),
    record('2026-12-04', '被服', 7000),
    { ...record('2026-12-25', '給料', 999999), type: 'income' } // 収入は内訳に含めない
  ]
};

// 詳細の表を「カテゴリ名 → [金額, 割合, 先月比, 行]」の形にする
const detailRows = (app) => {
  const rows = app.$$('#breakdown-list-left tr, #breakdown-list-right tr');
  return Object.fromEntries(rows.map((tr) => {
    const cells = [...tr.children].map((td) => td.textContent);
    return [cells[0], { amount: cells[1], percent: cells[2], diff: cells[3], tr }];
  }));
};

describe('カテゴリ別内訳', () => {
  test('詳細には、0円のカテゴリも含めて全カテゴリを出し、左右2列に分ける', () => {
    const app = createApp({ seed });
    const all = app.get('expenseCategories').length;
    const left = app.$$('#breakdown-list-left tr').length;
    const right = app.$$('#breakdown-list-right tr').length;
    assert.equal(left + right, all);
    assert.equal(left, Math.ceil(all / 2));

    const rows = detailRows(app);
    assert.equal(rows['通信'].amount, '¥0');
    assert.equal(rows['通信'].percent, '0.0%');
    assert.ok(rows['通信'].tr.classList.contains('is-zero'));
  });

  test('金額と割合は、支出の合計に対して出す（収入は含めない）', () => {
    const app = createApp({ seed });
    const rows = detailRows(app);
    assert.equal(rows['食品'].amount, '¥28,000');
    assert.equal(rows['住居'].percent, '69.6%'); // 80,000 ÷ 115,000
    assert.equal(app.text('#breakdown-total'), '¥115,000');
    assert.equal(app.text('#breakdown-total-percent'), '100%');
  });

  test('帯グラフには、使ったカテゴリだけを、金額に比例した幅で描く', () => {
    const app = createApp({ seed });
    const segments = app.$$('#breakdown-chart .bd-segment');
    assert.equal(segments.length, 3);
    assert.deepEqual(segments.map((s) => Number(s.style.flexGrow)), [80000, 28000, 7000]);
  });

  test('カテゴリの色は、月が変わっても同じ', () => {
    const app = createApp({ seed });
    const color = (category) => app.get('getCategoryColor')(category).fill;
    const before = color('食品');
    app.get('changeMonth')(-1);
    assert.equal(color('食品'), before);
    assert.notEqual(color('食品'), color('住居'));
  });

  test('先月比：増えたら▲、減ったら▼、同じなら±0', () => {
    const app = createApp({ seed });
    const rows = detailRows(app);
    assert.equal(rows['食品'].diff, '▲ ¥3,000');
    assert.equal(rows['被服'].diff, '▲ ¥7,000');
    assert.equal(rows['医療'].diff, '▼ ¥3,000'); // 今月0円でも先月比は出す
    assert.equal(rows['住居'].diff, '±0');
    assert.equal(app.text('#breakdown-total-diff'), '▲ ¥7,000'); // 115,000 − 108,000
  });

  test('先月の支出の記録がないときは、先月比を「—」にする', () => {
    const app = createApp({ seed });
    app.get('changeMonth')(-1); // 11月（10月の記録はない）
    assert.equal(detailRows(app)['食品'].diff, '—');
    assert.equal(app.text('#breakdown-total-diff'), '—');
  });

  test('支出がない月は帯グラフを隠し、表は ¥0 で全部出す', () => {
    const app = createApp({ seed });
    app.get('changeMonth')(1); // 2027年1月
    assert.equal(app.$('#breakdown-chart').hidden, true);
    assert.equal(app.$('#no-breakdown-message').hidden, false);
    assert.equal(app.text('#breakdown-total'), '¥0');
    assert.equal(app.text('#breakdown-total-percent'), '0%');
  });
});
