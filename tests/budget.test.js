// サマリー・予算・1日あたり使える額のテスト
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createApp, record } = require('./helpers');

const income = (date, amount) => ({ ...record(date, '給料', amount), type: 'income' });

describe('今月のサマリー', () => {
  test('収入・支出・収支を出す。マイナスの収支は赤く、（赤字）などの文字は付けない', () => {
    const app = createApp({
      seed: { records: [income('2026-12-25', 100000), record('2026-12-02', '住居', 130000)] }
    });
    assert.equal(app.text('#income-total'), '¥100,000');
    assert.equal(app.text('#expense-total'), '¥130,000');
    assert.equal(app.text('#balance'), '-¥30,000');
    assert.ok(app.$('#balance').classList.contains('minus'));
  });

  test('予算がなければ残り予算は「未設定」で、1日あたりの額も出さない', () => {
    const app = createApp();
    assert.equal(app.text('#remaining-budget'), '未設定');
    assert.equal(app.$('#daily-budget').hidden, true);
  });

  test('1日あたり使える額 = 残り予算 ÷ 残り日数（1円未満は切り捨て）', () => {
    const app = createApp({
      seed: {
        records: [record('2026-12-02', '食品', 30000)],
        budgets: { '2026-12': { total: 50000, byCategory: {}, memo: '' } }
      }
    });
    assert.equal(app.text('#remaining-budget'), '¥20,000');
    // 20,000 ÷ 24日 = 833.33…
    assert.equal(app.text('#daily-budget'), '1日あたり ¥833（残り24日）');
  });

  test('予算を超えたら、1日あたりは ¥0 を赤で出す', () => {
    const app = createApp({
      seed: {
        records: [record('2026-12-02', '食品', 60000)],
        budgets: { '2026-12': { total: 50000, byCategory: {}, memo: '' } }
      }
    });
    assert.equal(app.text('#remaining-budget'), '-¥10,000');
    assert.equal(app.text('#daily-budget'), '1日あたり ¥0（残り24日）');
    assert.ok(app.$('#daily-budget').classList.contains('minus'));
  });

  test('終わった月には1日あたりの額を出さない', () => {
    const app = createApp({
      seed: { budgets: { '2026-11': { total: 50000, byCategory: {}, memo: '' } } }
    });
    app.get('changeMonth')(-1);
    assert.equal(app.$('#daily-budget').hidden, true);
  });
});

describe('月ごとの予算', () => {
  const budgets = {
    '2026-10': { total: 100000, byCategory: { '食品': 30000 }, memo: '10月のメモ' }
  };

  test('予算がない月は、それより前でいちばん近い月の金額を引き継ぐ（メモは引き継がない）', () => {
    const app = createApp({ seed: { budgets } });
    const budget = app.get('getBudget')('2026-12');
    assert.equal(budget.total, 100000);
    assert.equal(budget.byCategory['食品'], 30000);
    assert.equal(budget.memo, '');
    assert.equal(budget.inheritedFrom, '2026-10');
    assert.equal(app.$('#budget-inherit-message').hidden, false);
  });

  test('いちばん古い予算より前の月は、予算なし', () => {
    const app = createApp({ seed: { budgets } });
    assert.equal(app.get('getBudget')('2026-09').total, 0);
  });

  test('保存すると、表示中の月の予算だけが保存される', () => {
    const app = createApp({ seed: { budgets } });
    app.$('#budget-total').value = '200000';
    app.$('#budget-memo').value = '12月のメモ';
    app.$('#budget-form').requestSubmit();

    const saved = app.stored('budgets');
    assert.equal(saved['2026-12'].total, 200000);
    assert.equal(saved['2026-12'].memo, '12月のメモ');
    assert.equal(saved['2026-10'].total, 100000); // ほかの月は変わらない
    assert.equal(app.$('#budget-inherit-message').hidden, true);
  });

  test('カテゴリ別の予算を入れると、月の予算に合計が自動で入る', () => {
    const app = createApp();
    const inputs = app.$$('#budget-category-inputs input');
    inputs[0].value = '80000';
    inputs[1].value = '30000';
    inputs[1].dispatchEvent(new app.window.Event('input', { bubbles: true }));
    assert.equal(app.$('#budget-total').value, '110000');
  });

  test('記録を登録しても、入力途中の予算は消えない', () => {
    const app = createApp();
    app.$('#budget-total').value = '123456';
    app.submitRecord({ date: '2026-12-05', amount: 1200, category: '食品' });
    assert.equal(app.$('#budget-total').value, '123456');
  });
});

describe('カテゴリ別予算のバー', () => {
  // 予算10,000円に対して使った額を変えて、マークと色を確かめる
  const appWith = (spent) => createApp({
    seed: {
      records: [record('2026-12-02', '食品', spent)],
      budgets: { '2026-12': { total: 0, byCategory: { '食品': 10000 }, memo: '' } }
    }
  });
  const foodRow = (app) => app.$$('#budget-bars .bar-row')
    .find((row) => row.querySelector('.bar-header span').firstChild.textContent === '食品');

  test('79%：マークなし', () => {
    const row = foodRow(appWith(7900));
    assert.equal(row.querySelector('.status-badge'), null);
  });

  test('80%：「残りわずか」と黄色', () => {
    const row = foodRow(appWith(8000));
    assert.equal(row.querySelector('.status-badge').textContent, '残りわずか');
    assert.ok(row.querySelector('.bar-fill').classList.contains('warning'));
  });

  test('99%：まだ「残りわずか」', () => {
    const row = foodRow(appWith(9900));
    assert.equal(row.querySelector('.status-badge').textContent, '残りわずか');
  });

  test('100%：「超過」と赤', () => {
    const row = foodRow(appWith(10000));
    assert.equal(row.querySelector('.status-badge').textContent, '超過');
    assert.ok(row.querySelector('.bar-fill').classList.contains('over'));
  });

  test('136%：バーは100%の長さで止まる', () => {
    const row = foodRow(appWith(13600));
    assert.equal(row.querySelector('.bar-fill').style.width, '100%');
    assert.match(row.textContent, /136%/);
  });

  test('全カテゴリを出す。予算がないカテゴリは「予算なし」', () => {
    const app = appWith(1000);
    const rows = app.$$('#budget-bars .bar-row');
    assert.equal(rows.length, app.get('expenseCategories').length);
    const housing = rows.find((row) => row.textContent.startsWith('住居'));
    assert.match(housing.textContent, /予算なし/);
    assert.ok(housing.classList.contains('no-limit'));
  });
});
