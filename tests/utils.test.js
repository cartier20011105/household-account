// 計算や表示の形を整える、小さな関数のテスト
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./helpers');

describe('便利な関数', () => {
  const app = createApp();
  const fn = (name) => app.get(name);

  test('formatYen：3桁ごとにカンマを付け、マイナスは「-¥」にする', () => {
    assert.equal(fn('formatYen')(0), '¥0');
    assert.equal(fn('formatYen')(1200), '¥1,200');
    assert.equal(fn('formatYen')(9999999), '¥9,999,999');
    assert.equal(fn('formatYen')(-500), '-¥500');
  });

  test('formatPercent：小数第1位まで。合計が0なら 0.0%', () => {
    assert.equal(fn('formatPercent')(1200, 5000), '24.0%');
    assert.equal(fn('formatPercent')(1, 3), '33.3%');
    assert.equal(fn('formatPercent')(0, 0), '0.0%');
  });

  test('getToday：固定した「今日」を YYYY-MM-DD で返す', () => {
    assert.equal(fn('getToday')(), '2026-12-08');
  });

  test('shiftMonth：年をまたいで月をずらせる', () => {
    assert.equal(fn('shiftMonth')('2026-12', 1), '2027-01');
    assert.equal(fn('shiftMonth')('2026-01', -1), '2025-12');
    assert.equal(fn('shiftMonth')('2026-06', 0), '2026-06');
    assert.equal(fn('shiftMonth')('2026-03', -14), '2025-01');
  });

  test('getLastDay：月末の日（うるう年も正しい）', () => {
    assert.equal(fn('getLastDay')('2026-12'), 31);
    assert.equal(fn('getLastDay')('2026-11'), 30);
    assert.equal(fn('getLastDay')('2027-02'), 28);
    assert.equal(fn('getLastDay')('2028-02'), 29);
  });

  test('getRemainingDays：今月は今日を含む残り日数、先の月は全日数、終わった月は0', () => {
    assert.equal(fn('getRemainingDays')('2026-12'), 24); // 31 - 8 + 1
    assert.equal(fn('getRemainingDays')('2027-02'), 28);
    assert.equal(fn('getRemainingDays')('2026-11'), 0);
  });

  test('formatMonth：YYYY-MM を「2026年12月」の形にする', () => {
    assert.equal(fn('formatMonth')('2026-12'), '2026年12月');
    assert.equal(fn('formatMonth')('2027-01'), '2027年1月');
  });

  test('createId：続けて作っても同じ id にならない', () => {
    const createId = fn('createId');
    const ids = Array.from({ length: 50 }, () => createId());
    assert.equal(new Set(ids).size, 50);
  });
});
