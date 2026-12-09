// テスト用の準備：本物の index.html と index.js を、jsdom（Node で動く仮のブラウザ）で開く
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const SCRIPT_PATH = path.join(ROOT, 'index.js');
const SCRIPT = fs.readFileSync(SCRIPT_PATH, 'utf8');
const SCRIPT_URL = pathToFileURL(SCRIPT_PATH).href;

// アプリが読み込まれる前に動かす準備
// ・「今日」を固定する（テスト結果が日によって変わらないように）
// ・localStorage に最初のデータを入れる
// ・jsdom にない機能（スクロール、ファイルのダウンロード）を、何もしない仮のものにする
const setupScript = (seed, now) => `
  (function () {
    const FIXED = new Date(${JSON.stringify(now)}).getTime();
    const RealDate = Date;
    class FakeDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) { super(FIXED); } else { super(...args); }
      }
      static now() { return FIXED; }
    }
    window.Date = FakeDate;

    localStorage.clear();
    const seed = ${JSON.stringify(seed)};
    Object.keys(seed).forEach((key) => localStorage.setItem(key, JSON.stringify(seed[key])));

    window.__confirmAnswer = true;
    window.__confirmMessages = [];
    window.confirm = (message) => { window.__confirmMessages.push(message); return window.__confirmAnswer; };

    Element.prototype.scrollIntoView = function () {};

    // jsdom の Blob / File には text() がない（本物のブラウザにはある）ので、FileReader で代わりに作る
    if (!Blob.prototype.text) {
      Blob.prototype.text = function () {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsText(this);
        });
      };
    }
    URL.createObjectURL = (blob) => { window.__lastBlob = blob; return 'blob:test'; };
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = function () { window.__downloadName = this.download; };
  })();
`;

/**
 * アプリを開く
 * @param {object} options
 * @param {object} options.seed  最初に localStorage に入れるデータ（キー → 値）
 * @param {string} options.now   「今」の日時
 */
const createApp = ({ seed = {}, now = '2026-12-08T10:00:00' } = {}) => {
  // ページ（HTML）を開いてから、準備のスクリプト → index.js の順に実行する。
  // index.js は本物のファイル名を付けて実行するので、エラーの行番号やカバレッジ（どの行が
  // テストで動いたか）が index.js の行として記録される。
  const page = HTML.replace('<script src="index.js"></script>', '');
  const dom = new JSDOM(page, { runScripts: 'outside-only', url: 'http://localhost/' });
  const context = dom.getInternalVMContext();
  new vm.Script(setupScript(seed, now), { filename: 'test-setup.js' }).runInContext(context);
  new vm.Script(SCRIPT, { filename: SCRIPT_URL }).runInContext(context);
  const { window } = dom;
  const document = window.document;

  // アプリの中の変数や関数を取り出す（例：app.get('records')）
  // 配列は Node 側の配列にコピーして返す（jsdom の中で作られた配列は、assert.deepEqual で
  // 中身が同じでも「別のもの」と判定されてしまうため）
  const get = (expression) => {
    const value = window.eval(expression);
    return value instanceof window.Array ? [...value] : value;
  };
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const text = (selector) => $(selector).textContent.trim();

  // 入力フォームから収支を登録する
  const submitRecord = ({ type = 'expense', date, amount, category, memo = '', waste = false }) => {
    $(`input[name="type"][value="${type}"]`).checked = true;
    $(`input[name="type"][value="${type}"]`).dispatchEvent(new window.Event('change'));
    $('#date').value = date;
    $('#amount').value = String(amount);
    $('#category').value = category;
    $('#memo').value = memo;
    $('#waste').checked = waste;
    $('#record-form').requestSubmit();
  };

  // 保存されているデータを読む
  const stored = (key) => JSON.parse(window.localStorage.getItem(key));

  // ファイルを選んだことにして復元する
  const importText = async (content) => {
    const file = new window.File([content], 'backup.json', { type: 'application/json' });
    await get('importData')({ target: { files: [file] } });
  };

  return { dom, window, document, get, $, $$, text, submitRecord, stored, importText };
};

// テストで使う記録を作る
let nextId = 1;
const record = (date, category, amount, extra = {}) => ({
  id: nextId++,
  type: 'expense',
  date,
  amount,
  category,
  memo: '',
  waste: false,
  ...extra
});

module.exports = { createApp, record, ROOT };
