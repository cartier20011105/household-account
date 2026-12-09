// バックアップ・古いデータの置き換え・テストデータのテスト
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createApp, record, ROOT } = require('./helpers');

const seed = {
  records: [
    record('2026-12-02', '食品', 28000, { memo: 'スーパー', waste: true }),
    { ...record('2026-12-25', '給料', 250000), type: 'income' }
  ],
  budgets: { '2026-12': { total: 150000, byCategory: { '食品': 30000 }, memo: 'メモ' } },
  fixedCosts: [{ id: 5, name: '家賃', category: '住居', amount: 80000, day: 25, lastAddedMonth: '2026-12' }]
};

describe('バックアップ', () => {
  test('保存すると、記録・予算・固定費をまとめた JSON をダウンロードする', async () => {
    const app = createApp({ seed });
    app.get('exportData')();
    assert.equal(app.window.__downloadName, 'kakeibo-backup-2026-12-08.json');

    const data = JSON.parse(await app.window.__lastBlob.text());
    assert.equal(data.app, 'naomi-kakeibo');
    assert.equal(data.records.length, 2);
    assert.equal(data.budgets['2026-12'].total, 150000);
    assert.equal(data.fixedCosts.length, 1);
  });

  test('保存したファイルから復元すると、元とまったく同じデータに戻る', async () => {
    const original = createApp({ seed });
    original.get('exportData')();
    const backup = await original.window.__lastBlob.text();

    const app = createApp(); // からっぽの状態から
    await app.importText(backup);

    assert.deepEqual(app.stored('records'), seed.records);
    assert.deepEqual(app.stored('budgets'), seed.budgets);
    assert.deepEqual(app.stored('fixedCosts'), seed.fixedCosts);
    assert.match(app.text('#backup-message'), /復元しました/);
  });

  // エラーの文面まで確かめる（別の理由でエラーになっても気づけるように）
  const assertError = (app, pattern) => {
    assert.ok(app.$('#backup-message').classList.contains('error'));
    assert.match(app.text('#backup-message'), pattern);
    assert.equal(app.stored('records').length, 2); // データは変わらない
    assert.equal(app.window.__confirmMessages.length, 0); // 確認までいかない
  };

  test('壊れたファイルは読み込まず、エラーを出す', async () => {
    const app = createApp({ seed });
    await app.importText('{ これは JSON ではない');
    assertError(app, /ファイルを読み込めませんでした/);
  });

  test('家計簿のデータでない JSON は読み込まない', async () => {
    const app = createApp({ seed });
    await app.importText(JSON.stringify({ hello: 1 }));
    assertError(app, /家計簿のバックアップファイルではない/);
  });

  test('日付や金額がおかしい記録を含むファイルは読み込まない', async () => {
    const app = createApp({ seed });
    await app.importText(JSON.stringify({ records: [{ type: 'expense', date: '12/5', amount: '1200' }] }));
    assertError(app, /家計簿のバックアップファイルではない/);
  });

  test('記録だけの配列のファイルも読み込める', async () => {
    const app = createApp({ seed });
    await app.importText(JSON.stringify([record('2026-12-09', '食品', 500)]));
    assert.equal(app.stored('records').length, 1);
    assert.match(app.text('#backup-message'), /復元しました/);
  });

  test('確認でキャンセルすると、データは変わらない', async () => {
    const app = createApp({ seed });
    app.window.__confirmAnswer = false;
    await app.importText(JSON.stringify({ records: [] }));
    assert.equal(app.window.__confirmMessages.length, 1); // 確認は出た
    assert.equal(app.stored('records').length, 2);
  });
});

describe('古いデータの置き換え', () => {
  test('以前のカテゴリ名（食費・外食・交通費）を新しい名前にする。収入の「その他」は変えない', () => {
    const app = createApp({
      seed: {
        records: [
          record('2026-12-01', '食費', 100),
          record('2026-12-02', '外食', 200),
          record('2026-12-03', '交通費', 300),
          { ...record('2026-12-04', 'その他', 400), type: 'income' }
        ],
        budgets: { '2026-12': { total: 1000, byCategory: { '食費': 500, '外食': 300 }, memo: '' } }
      }
    });
    assert.deepEqual(app.stored('records').map((r) => r.category), ['食品', '交際', '交通', 'その他']);
    assert.deepEqual(app.stored('budgets')['2026-12'].byCategory, { '食品': 500, '交際': 300 });
  });

  test('以前の「毎月共通の予算」は、いちばん古い記録の月の予算に移す', () => {
    const app = createApp({
      seed: {
        records: [record('2026-10-05', '食品', 100), record('2026-12-05', '食品', 100)],
        budget: { total: 40000, byCategory: { '食費': 30000 } }
      }
    });
    const budgets = app.stored('budgets');
    assert.equal(budgets['2026-10'].total, 40000);
    assert.equal(budgets['2026-10'].byCategory['食品'], 30000);
    assert.equal(app.window.localStorage.getItem('budget'), null);
    assert.equal(app.get('getBudget')('2026-12').total, 40000); // 12月は引き継ぐ
  });
});

describe('テストデータ（test-data.json）', () => {
  const text = fs.readFileSync(path.join(ROOT, 'test-data.json'), 'utf8');

  test('復元でき、固定費が二重に追加されない', async () => {
    const app = createApp();
    await app.importText(text);
    const data = JSON.parse(text);
    assert.equal(app.stored('records').length, data.records.length);
    assert.match(app.text('#backup-message'), /復元しました/);
  });

  test('すべての記録のカテゴリが、アプリのカテゴリ一覧にある', () => {
    const app = createApp();
    const expense = app.get('expenseCategories');
    const income = app.get('incomeCategories');
    const data = JSON.parse(text);
    data.records.forEach((r) => {
      const list = r.type === 'expense' ? expense : income;
      assert.ok(list.includes(r.category), `${r.date} ${r.memo} のカテゴリ「${r.category}」がない`);
    });
  });
});
