// 固定費・サブスクのテスト
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./helpers');

const rent = (lastAddedMonth, day = 25) => ({
  id: 1, name: '家賃', category: '住居', amount: 80000, day, lastAddedMonth
});

const fixedRecords = (app) => app.get('records').filter((r) => r.fixedId);

describe('固定費の自動記録', () => {
  test('ページを開いたとき、まだ記録していない月の分を、今月の分まで追加する', () => {
    const app = createApp({ seed: { fixedCosts: [rent('2026-09')] } });
    const dates = fixedRecords(app).map((r) => r.date).sort();
    assert.deepEqual(dates, ['2026-10-25', '2026-11-25', '2026-12-25']);
    assert.equal(app.stored('fixedCosts')[0].lastAddedMonth, '2026-12');

    const added = fixedRecords(app)[0];
    assert.equal(added.type, 'expense');
    assert.equal(added.category, '住居');
    assert.equal(added.memo, '家賃');
  });

  test('何度開いても、同じ月に二重には追加しない', () => {
    const app = createApp({ seed: { fixedCosts: [rent('2026-11')] } });
    assert.equal(fixedRecords(app).length, 1);
    app.get('applyFixedCosts')();
    app.get('applyFixedCosts')();
    assert.equal(fixedRecords(app).length, 1);
  });

  test('その日がない月は月末の日付にする（31日 → 11月30日、2月28日）', () => {
    const app = createApp({
      seed: { fixedCosts: [rent('2026-10', 31)] },
      now: '2027-02-10T10:00:00'
    });
    const dates = fixedRecords(app).map((r) => r.date).sort();
    assert.deepEqual(dates, ['2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28']);
  });

  test('一覧で固定費の記録に「固定費」の印が付く', () => {
    const app = createApp({ seed: { fixedCosts: [rent('2026-11')] } });
    const row = app.$$('#record-list tr').find((tr) => tr.textContent.includes('家賃'));
    assert.ok(row.querySelector('.badge-fixed'));
  });
});

describe('固定費の登録・編集・削除', () => {
  const fill = (app, { name, category, amount, day, thisMonth }) => {
    app.$('#fixed-name').value = name;
    app.$('#fixed-category').value = category;
    app.$('#fixed-amount').value = String(amount);
    app.$('#fixed-day').value = String(day);
    app.$('#fixed-this-month').checked = thisMonth;
    app.$('#fixed-form').requestSubmit();
  };

  test('「今月分も記録する」なら、今月の分をすぐ記録する', () => {
    const app = createApp();
    fill(app, { name: '動画配信', category: 'サブスク', amount: 1490, day: 15, thisMonth: true });
    assert.equal(app.stored('fixedCosts').length, 1);
    const added = fixedRecords(app);
    assert.equal(added.length, 1);
    assert.equal(added[0].date, '2026-12-15');
  });

  test('チェックを外すと、今月の分は記録せず来月から追加する', () => {
    const app = createApp();
    fill(app, { name: 'スマホ', category: '通信', amount: 4580, day: 10, thisMonth: false });
    assert.equal(fixedRecords(app).length, 0);
    assert.equal(app.stored('fixedCosts')[0].lastAddedMonth, '2026-12');
  });

  test('合計は月と年（×12）で出す', () => {
    const app = createApp();
    fill(app, { name: '家賃', category: '住居', amount: 80000, day: 25, thisMonth: false });
    fill(app, { name: '動画配信', category: 'サブスク', amount: 1490, day: 15, thisMonth: false });
    assert.equal(app.text('#fixed-monthly-total'), '¥81,490');
    assert.equal(app.text('#fixed-yearly-total'), '¥977,880');
  });

  test('編集しても、記録済みの分は変わらない', () => {
    const app = createApp({ seed: { fixedCosts: [rent('2026-11')] } });
    app.get('editFixedCost')(1);
    app.$('#fixed-amount').value = '90000';
    app.$('#fixed-form').requestSubmit();

    assert.equal(app.stored('fixedCosts')[0].amount, 90000);
    assert.equal(fixedRecords(app)[0].amount, 80000);
  });

  test('削除しても、記録済みの分は残る', () => {
    const app = createApp({ seed: { fixedCosts: [rent('2026-11')] } });
    app.get('deleteFixedCost')(1);
    assert.equal(app.stored('fixedCosts').length, 0);
    assert.equal(fixedRecords(app).length, 1);
  });
});
