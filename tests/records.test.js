// 収支の登録・編集・削除・一覧・無駄タグのテスト
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createApp, record } = require('./helpers');

describe('収支の登録', () => {
  test('支出を登録すると、一覧に出て localStorage に保存される', () => {
    const app = createApp();
    app.submitRecord({ date: '2026-12-05', amount: 1200, category: '食品', memo: 'ランチ' });

    const saved = app.stored('records');
    assert.equal(saved.length, 1);
    assert.equal(saved[0].amount, 1200);
    assert.equal(saved[0].category, '食品');
    assert.equal(saved[0].type, 'expense');

    const rows = app.$$('#record-list tr');
    assert.equal(rows.length, 1);
    assert.match(rows[0].textContent, /ランチ/);
    assert.match(rows[0].textContent, /¥1,200/);
  });

  test('収入には「なくてもよかった」を付けられない', () => {
    const app = createApp();
    app.submitRecord({ type: 'income', date: '2026-12-25', amount: 285000, category: '給料', waste: true });
    assert.equal(app.stored('records')[0].waste, false);
  });

  test('収入を選ぶと、カテゴリが収入用に変わり「なくてもよかった」が隠れる', () => {
    const app = createApp();
    app.$('input[name="type"][value="income"]').checked = true;
    app.$('input[name="type"][value="income"]').dispatchEvent(new app.window.Event('change'));
    const options = app.$$('#category option').map((o) => o.value);
    assert.deepEqual(options, ['給料', 'その他']);
    assert.equal(app.$('#waste-field').hidden, true);
  });

  test('別の月の日付で登録すると、その月の表示に切り替わる', () => {
    const app = createApp();
    app.submitRecord({ date: '2027-01-10', amount: 500, category: '食品' });
    assert.equal(app.text('#month-label'), '2027年1月');
    assert.equal(app.$$('#record-list tr').length, 1);
  });

  test('登録したあと、フォームが空に戻り日付は今日になる', () => {
    const app = createApp();
    app.submitRecord({ date: '2026-12-05', amount: 1200, category: '食品', memo: 'ランチ' });
    assert.equal(app.$('#amount').value, '');
    assert.equal(app.$('#memo').value, '');
    assert.equal(app.$('#date').value, '2026-12-08');
  });
});

describe('収支の編集・削除', () => {
  const seed = {
    records: [
      record('2026-12-02', '食品', 3000, { memo: 'スーパー' }),
      record('2026-12-03', '交際', 5000, { memo: '飲み会', fixedId: 7 })
    ]
  };

  test('編集すると、同じ id の記録が書き換わる（件数は増えない）', () => {
    const app = createApp({ seed });
    const target = app.get('records')[0];
    app.get('editRecord')(target.id);
    assert.equal(app.$('#amount').value, '3000');
    assert.equal(app.text('#submit-button'), '更新');

    app.$('#amount').value = '3500';
    app.$('#record-form').requestSubmit();

    const saved = app.stored('records');
    assert.equal(saved.length, 2);
    assert.equal(saved.find((r) => r.id === target.id).amount, 3500);
  });

  test('固定費から作った記録は、編集しても固定費の印（fixedId）が残る', () => {
    const app = createApp({ seed });
    const target = app.get('records')[1];
    app.get('editRecord')(target.id);
    app.$('#amount').value = '5500';
    app.$('#record-form').requestSubmit();
    assert.equal(app.stored('records').find((r) => r.id === target.id).fixedId, 7);
  });

  test('削除の確認で OK を押すと消え、キャンセルなら残る', () => {
    const app = createApp({ seed });
    const [first, second] = app.get('records');

    app.window.__confirmAnswer = false;
    app.get('deleteRecord')(first.id);
    assert.equal(app.stored('records').length, 2);

    app.window.__confirmAnswer = true;
    app.get('deleteRecord')(first.id);
    const saved = app.stored('records');
    assert.equal(saved.length, 1);
    assert.equal(saved[0].id, second.id);
  });
});

describe('月ごとの一覧', () => {
  const seed = {
    records: [
      record('2026-11-30', '食品', 1000, { memo: '11月' }),
      record('2026-12-01', '食品', 2000, { memo: '12月はじめ' }),
      record('2026-12-20', '娯楽', 3000, { memo: '12月なかば' })
    ]
  };

  test('表示中の月の記録だけを、日付の新しい順に出す', () => {
    const app = createApp({ seed });
    const memos = app.$$('#record-list tr').map((tr) => tr.children[4].textContent);
    assert.deepEqual(memos, ['12月なかば', '12月はじめ']);
  });

  test('カテゴリで絞り込める', () => {
    const app = createApp({ seed });
    app.$('#filter-category').value = '娯楽';
    app.$('#filter-category').dispatchEvent(new app.window.Event('change'));
    assert.equal(app.$$('#record-list tr').length, 1);
  });

  test('記録がない月は「この月の記録はありません」を出す', () => {
    const app = createApp({ seed });
    app.get('changeMonth')(1);
    assert.equal(app.$$('#record-list tr').length, 0);
    assert.equal(app.$('#empty-message').hidden, false);
  });
});

describe('無駄遣い', () => {
  const seed = {
    records: [
      record('2026-12-02', '食品', 3000),
      record('2026-12-03', '交際', 1000, { waste: true }),
      { ...record('2026-12-25', '給料', 200000), type: 'income' }
    ]
  };

  test('無駄の合計・件数・割合を出す（収入は含めない）', () => {
    const app = createApp({ seed });
    assert.equal(app.text('#waste-total'), '¥1,000');
    assert.equal(app.text('#waste-count'), '1件');
    assert.match(app.text('#waste-rate'), /25%/); // 1,000 ÷ 4,000
  });

  test('一覧のボタンで無駄タグを付けたり外したりできる', () => {
    const app = createApp({ seed });
    const food = app.get('records')[0];
    app.get('toggleWaste')(food.id);
    assert.equal(app.text('#waste-total'), '¥4,000');
    assert.equal(app.stored('records')[0].waste, true);

    app.get('toggleWaste')(food.id);
    assert.equal(app.text('#waste-total'), '¥1,000');
  });
});
