// ===== カテゴリ =====
const expenseCategories = [
  '住居', '食品', '被服', '交際', '日用品', '水道光熱',
  '通信', '娯楽', '交通', '医療', 'サブスク', 'その他'
];
const incomeCategories = ['給料', 'その他'];

// 以前の支出カテゴリ名 → 新しいカテゴリ名（保存済みのデータを読み込むときに置き換える）
const renamedCategories = {
  '食費': '食品',
  '外食': '交際',
  '交通費': '交通'
};

// ===== データ =====
// 記録の一覧。ページを開いたときに localStorage から読み込む
let records = [];

// 月ごとの予算。キーは 'YYYY-MM'
// 例：{ '2026-12': { total: 150000, byCategory: { '食費': 30000 }, memo: '旅行あり' } }
let budgets = {};

// 予算の設定欄に今出している月（月が変わったときだけ設定欄を作り直すため）
let budgetFormMonth = '';

// 固定費・サブスク。毎月自動で支出に記録する
// 例：{ id: 1, name: '家賃', category: '住居', amount: 80000, day: 25, lastAddedMonth: '2026-12' }
// lastAddedMonth = 最後に記録に追加した月（同じ月に二重に追加しないため）
let fixedCosts = [];

// 編集中の記録の id。編集していないときは null
let editingId = null;

// 編集中の固定費の id。編集していないときは null
let editingFixedId = null;

// 重ならない id を作る（同じミリ秒に何件も作るときも、1ずつずらす）
let lastCreatedId = 0;
const createId = () => {
  lastCreatedId = Math.max(Date.now(), lastCreatedId + 1);
  return lastCreatedId;
};

// 表示中の月（'YYYY-MM' の形）
let currentMonth = '';

// ===== HTML の部品 =====
const form = document.getElementById('record-form');
const dateInput = document.getElementById('date');
const amountInput = document.getElementById('amount');
const categorySelect = document.getElementById('category');
const memoInput = document.getElementById('memo');
const wasteField = document.getElementById('waste-field');
const wasteCheckbox = document.getElementById('waste');
const formTitle = document.getElementById('form-title');
const submitButton = document.getElementById('submit-button');
const cancelButton = document.getElementById('cancel-button');
const filterSelect = document.getElementById('filter-category');
const recordList = document.getElementById('record-list');
const emptyMessage = document.getElementById('empty-message');

const monthLabel = document.getElementById('month-label');
const prevMonthButton = document.getElementById('prev-month');
const nextMonthButton = document.getElementById('next-month');

const incomeTotalText = document.getElementById('income-total');
const expenseTotalText = document.getElementById('expense-total');
const remainingBudgetText = document.getElementById('remaining-budget');
const dailyBudgetText = document.getElementById('daily-budget');
const balanceText = document.getElementById('balance');

const breakdownChart = document.getElementById('breakdown-chart');
const breakdownListLeft = document.getElementById('breakdown-list-left');
const breakdownListRight = document.getElementById('breakdown-list-right');
const breakdownTotalText = document.getElementById('breakdown-total');
const breakdownTotalPercentText = document.getElementById('breakdown-total-percent');
const breakdownTotalDiffText = document.getElementById('breakdown-total-diff');
const noBreakdownMessage = document.getElementById('no-breakdown-message');
const chartTooltip = document.getElementById('chart-tooltip');

const budgetTotalBar = document.getElementById('budget-total-bar');
const budgetBars = document.getElementById('budget-bars');
const noBudgetMessage = document.getElementById('no-budget-message');

const wasteTotalText = document.getElementById('waste-total');
const wasteCountText = document.getElementById('waste-count');
const wasteRateText = document.getElementById('waste-rate');

const budgetForm = document.getElementById('budget-form');
const budgetMonthLabel = document.getElementById('budget-month-label');
const budgetInheritMessage = document.getElementById('budget-inherit-message');
const budgetTotalInput = document.getElementById('budget-total');
const budgetMemoInput = document.getElementById('budget-memo');
const budgetCategoryInputs = document.getElementById('budget-category-inputs');
const budgetSavedMessage = document.getElementById('budget-saved-message');

const fixedForm = document.getElementById('fixed-form');
const fixedFormTitle = document.getElementById('fixed-form-title');
const fixedNameInput = document.getElementById('fixed-name');
const fixedCategorySelect = document.getElementById('fixed-category');
const fixedAmountInput = document.getElementById('fixed-amount');
const fixedDayInput = document.getElementById('fixed-day');
const fixedThisMonthField = document.getElementById('fixed-this-month-field');
const fixedThisMonthCheckbox = document.getElementById('fixed-this-month');
const fixedSubmitButton = document.getElementById('fixed-submit-button');
const fixedCancelButton = document.getElementById('fixed-cancel-button');
const fixedList = document.getElementById('fixed-list');
const fixedEmptyMessage = document.getElementById('fixed-empty-message');
const fixedTotals = document.getElementById('fixed-totals');
const fixedMonthlyTotalText = document.getElementById('fixed-monthly-total');
const fixedYearlyTotalText = document.getElementById('fixed-yearly-total');

const exportButton = document.getElementById('export-button');
const importButton = document.getElementById('import-button');
const importFileInput = document.getElementById('import-file');
const backupMessage = document.getElementById('backup-message');

// ===== 保存と読み込み =====
const saveData = () => {
  localStorage.setItem('records', JSON.stringify(records));
};

const saveBudgets = () => {
  localStorage.setItem('budgets', JSON.stringify(budgets));
};

const saveFixedCosts = () => {
  localStorage.setItem('fixedCosts', JSON.stringify(fixedCosts));
};

const loadData = () => {
  records = JSON.parse(localStorage.getItem('records')) || [];
  budgets = JSON.parse(localStorage.getItem('budgets')) || {};
  fixedCosts = JSON.parse(localStorage.getItem('fixedCosts')) || [];

  // 以前の「毎月共通の予算」（'budget'）が残っていたら、月ごとの形に移す。
  // いちばん古い記録の月（記録がなければ今月）の予算にする。
  // それ以降の月は、下の getBudget で自動的に引き継がれる。
  const oldBudget = JSON.parse(localStorage.getItem('budget'));
  if (oldBudget) {
    const months = records.map((r) => r.date.slice(0, 7)).sort();
    const firstMonth = months[0] || getToday().slice(0, 7);
    if (!budgets[firstMonth]) {
      budgets[firstMonth] = { total: oldBudget.total, byCategory: oldBudget.byCategory, memo: '' };
    }
    saveBudgets();
    localStorage.removeItem('budget');
  }

  migrateCategories();
};

// 以前のカテゴリ名（食費・外食・交通費）で保存されたデータを、新しいカテゴリ名に置き換える
const migrateCategories = () => {
  let changed = false;

  // 記録（支出だけ。収入のカテゴリは変えない）
  records.forEach((r) => {
    const newName = renamedCategories[r.category];
    if (r.type === 'expense' && newName) {
      r.category = newName;
      changed = true;
    }
  });

  // 月ごとの予算（同じ新しいカテゴリにまとまる場合は金額を足す）
  Object.values(budgets).forEach((budget) => {
    budget.byCategory = budget.byCategory || {}; // 復元したデータに無い場合にそなえる
    Object.keys(budget.byCategory).forEach((oldName) => {
      const newName = renamedCategories[oldName];
      if (newName) {
        budget.byCategory[newName] = (budget.byCategory[newName] || 0) + budget.byCategory[oldName];
        delete budget.byCategory[oldName];
        changed = true;
      }
    });
  });

  if (changed) {
    saveData();
    saveBudgets();
  }
};

// 指定した月の予算を返す。
// その月の予算がなければ、それより前でいちばん近い月の金額を引き継ぐ（メモは引き継がない）。
// inheritedFrom：引き継いだ元の月。その月の予算が保存されていれば null
const getBudget = (month) => {
  if (budgets[month]) {
    return { ...budgets[month], inheritedFrom: null };
  }

  const earlierMonths = Object.keys(budgets)
    .filter((m) => m < month) // 'YYYY-MM' の形なら、文字列の大小で月の前後を比べられる
    .sort();
  const latest = earlierMonths[earlierMonths.length - 1];

  if (latest) {
    const base = budgets[latest];
    return { total: base.total, byCategory: base.byCategory, memo: '', inheritedFrom: latest };
  }
  return { total: 0, byCategory: {}, memo: '', inheritedFrom: null };
};

// 'YYYY-MM' → '2026年12月'
const formatMonth = (month) => {
  const [year, m] = month.split('-').map(Number);
  return `${year}年${m}月`;
};

// ===== 便利な関数 =====
// 選ばれている種類（'expense' か 'income'）を返す
const getSelectedType = () => {
  return document.querySelector('input[name="type"]:checked').value;
};

// 種類のラジオボタンを切り替える
const setSelectedType = (type) => {
  document.querySelector(`input[name="type"][value="${type}"]`).checked = true;
};

// 今日の日付を 'YYYY-MM-DD' の形で返す
const getToday = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

// 1200 → '¥1,200'、-500 → '-¥500'
const formatYen = (amount) => {
  if (amount < 0) {
    return '-¥' + Math.abs(amount).toLocaleString();
  }
  return '¥' + amount.toLocaleString();
};

// 金額の合計を出す
const sumAmount = (list) => {
  return list.reduce((total, r) => total + r.amount, 0);
};

// <select> の中身を作り直す
const setOptions = (select, options) => {
  select.innerHTML = '';
  options.forEach((name) => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  });
};

// 種類に合わせてカテゴリの選択肢を切り替える
const renderCategoryOptions = () => {
  if (getSelectedType() === 'expense') {
    setOptions(categorySelect, expenseCategories);
  } else {
    setOptions(categorySelect, incomeCategories);
  }
};

// 種類が変わったときにフォームを切り替える
// 「なくてもよかった」は支出のときだけ表示する
const updateTypeFields = () => {
  renderCategoryOptions();
  wasteField.hidden = getSelectedType() !== 'expense';
};

// 絞り込み用の選択肢を作る（重複しないようにまとめる）
const renderFilterOptions = () => {
  const allCategories = [...new Set([...expenseCategories, ...incomeCategories])];
  setOptions(filterSelect, ['すべて', ...allCategories]);
};

// ===== 月 =====
// 表示中の月の記録だけを返す
const getMonthRecords = () => {
  return getRecordsOf(currentMonth);
};

// 指定した月（'YYYY-MM'）の記録だけを返す
const getRecordsOf = (month) => {
  return records.filter((r) => r.date.startsWith(month));
};

// 'YYYY-MM' を diff か月ずらす（diff = -1 で前の月、1 で次の月）
const shiftMonth = (month, diff) => {
  const [year, m] = month.split('-').map(Number);
  const date = new Date(year, m - 1 + diff, 1); // 12月の次は自動で翌年1月になる
  const newMonth = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${newMonth}`;
};

// 表示中の月を前後に動かす
const changeMonth = (diff) => {
  currentMonth = shiftMonth(currentMonth, diff);
  render();
};

const renderMonth = () => {
  const [year, month] = currentMonth.split('-').map(Number);
  monthLabel.textContent = `${year}年${month}月`;
};

// ===== サマリー =====
const renderSummary = () => {
  const monthRecords = getMonthRecords();
  const incomeTotal = sumAmount(monthRecords.filter((r) => r.type === 'income'));
  const expenseTotal = sumAmount(monthRecords.filter((r) => r.type === 'expense'));
  const balance = incomeTotal - expenseTotal;

  incomeTotalText.textContent = formatYen(incomeTotal);
  expenseTotalText.textContent = formatYen(expenseTotal);

  // 収支：マイナスなら赤くする
  balanceText.textContent = formatYen(balance);
  balanceText.classList.toggle('minus', balance < 0);

  // 残り予算：予算が未設定なら「未設定」と出す
  const budget = getBudget(currentMonth);
  dailyBudgetText.hidden = true;
  if (budget.total > 0) {
    const remaining = budget.total - expenseTotal;
    remainingBudgetText.textContent = formatYen(remaining);
    remainingBudgetText.classList.toggle('minus', remaining < 0);
    renderDailyBudget(remaining);
  } else {
    remainingBudgetText.textContent = '未設定';
    remainingBudgetText.classList.remove('minus');
  }
};

// その月の月末の日（'2026-02' → 28）
const getLastDay = (month) => {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m, 0).getDate(); // 次の月の「0日」= その月の月末
};

// 表示中の月の残り日数（今日を含む）を返す
// 今月：月末の日 − 今日 + 1、これからの月：その月の日数、終わった月：0
const getRemainingDays = (month) => {
  const lastDay = getLastDay(month);
  const thisMonth = getToday().slice(0, 7);

  if (month === thisMonth) {
    return lastDay - new Date().getDate() + 1;
  }
  if (month > thisMonth) {
    return lastDay;
  }
  return 0;
};

// 1日あたり使える額 = 残り予算 ÷ 残り日数（1円未満は切り捨て）
const renderDailyBudget = (remaining) => {
  const days = getRemainingDays(currentMonth);
  if (days === 0) {
    return; // 終わった月には出さない
  }

  const daily = remaining > 0 ? Math.floor(remaining / days) : 0;
  dailyBudgetText.textContent = `1日あたり ${formatYen(daily)}（残り${days}日）`;
  dailyBudgetText.classList.toggle('minus', remaining <= 0);
  dailyBudgetText.hidden = false;
};

// ===== カテゴリ別内訳 =====
// カテゴリごとの色。月が変わっても同じカテゴリは同じ色にする。
// fill = 区切りの色、ink = 区切りの中の文字の色（黄色の上だけ黒い文字にする）
// はっきり見分けられる色は8色まで。9〜11番目は1〜3番目の色に斜めのしま模様を付けて区別する。
// 色の並びは、隣どうしが色覚の違いがあっても見分けやすい順番になっている
const stripes = (base, dark) => `repeating-linear-gradient(45deg, ${base} 0 6px, ${dark} 6px 9px)`;

const categoryColors = {
  '住居':     { fill: '#257de0', ink: '#ffffff' }, // 青
  '食品':     { fill: '#f47230', ink: '#ffffff' }, // オレンジ
  '被服':     { fill: '#00b894', ink: '#ffffff' }, // 水色
  '交際':     { fill: '#f2a600', ink: '#0b0b0b' }, // 黄色
  '日用品':   { fill: '#ee7fac', ink: '#ffffff' }, // ピンク
  '水道光熱': { fill: '#008a17', ink: '#ffffff' }, // 緑
  '通信':     { fill: '#6a4ce2', ink: '#ffffff' }, // 紫
  '娯楽':     { fill: '#ec4647', ink: '#ffffff' }, // 赤
  '交通':     { fill: stripes('#257de0', '#1757ac'), ink: '#ffffff' }, // 青のしま
  '医療':     { fill: stripes('#f47230', '#c4561c'), ink: '#ffffff' }, // オレンジのしま
  'サブスク': { fill: stripes('#00b894', '#00866b'), ink: '#ffffff' }, // 水色のしま
  'その他':   { fill: '#8a8fa3', ink: '#ffffff' }  // グレー（どれにも当てはまらないもの）
};

// 色が決まっていないカテゴリ（あとで追加したものなど）はグレーにする
const getCategoryColor = (category) => {
  return categoryColors[category] || { fill: '#8a8fa3', ink: '#ffffff' };
};

// 吹き出しをマウスの近くに出す
const showTooltip = (event, lines) => {
  chartTooltip.innerHTML = '';
  lines.forEach((line, i) => {
    const div = document.createElement('div');
    div.textContent = line;
    if (i === 0) {
      div.className = 'tooltip-title';
    }
    chartTooltip.appendChild(div);
  });
  chartTooltip.hidden = false;
  chartTooltip.style.left = event.clientX + 14 + 'px';
  chartTooltip.style.top = event.clientY + 14 + 'px';
};

const hideTooltip = () => {
  chartTooltip.hidden = true;
};

// 1200 と 5000 → '24.0%'（合計が0のときは '0.0%'）
const formatPercent = (amount, total) => {
  if (total === 0) {
    return '0.0%';
  }
  return ((amount / total) * 100).toFixed(1) + '%';
};

// 先月比のマスを作る。増えた（使いすぎ）→ ▲赤、減った → ▼緑、同じ → ±0
// hasPrev が false（先月の支出の記録がない）なら「—」
const createDiffCell = (diff, hasPrev) => {
  const td = document.createElement('td');
  td.className = 'num diff';
  if (!hasPrev) {
    td.textContent = '—';
    td.classList.add('diff-none');
  } else if (diff > 0) {
    td.textContent = '▲ ' + formatYen(diff);
    td.classList.add('diff-up');
  } else if (diff < 0) {
    td.textContent = '▼ ' + formatYen(-diff);
    td.classList.add('diff-down');
  } else {
    td.textContent = '±0';
    td.classList.add('diff-none');
  }
  return td;
};

const renderBreakdown = () => {
  breakdownChart.innerHTML = '';
  breakdownListLeft.innerHTML = '';
  breakdownListRight.innerHTML = '';

  const expenses = getMonthRecords().filter((r) => r.type === 'expense');
  const total = sumAmount(expenses);

  // 先月の支出（先月との比較に使う）
  const prevMonth = shiftMonth(currentMonth, -1);
  const prevExpenses = getRecordsOf(prevMonth).filter((r) => r.type === 'expense');
  const hasPrev = prevExpenses.length > 0;

  // カテゴリごとの合計と、先月との差額を出す（0円のカテゴリも含める）。
  // 並び順はカテゴリの順番のまま（毎月同じ並びで比べやすく、隣どうしの色も見分けやすい）
  const items = expenseCategories.map((category) => {
    const amount = sumAmount(expenses.filter((r) => r.category === category));
    const prevAmount = sumAmount(prevExpenses.filter((r) => r.category === category));
    return { category: category, amount: amount, diff: amount - prevAmount };
  });

  // 支出がない月は帯グラフを隠す（表は0円のまま全部出す）
  breakdownChart.hidden = total === 0;
  noBreakdownMessage.hidden = total > 0;

  // 詳細は2列に分ける：前半のカテゴリは左、後半は右
  const half = Math.ceil(items.length / 2);

  items.forEach((item, index) => {
    const percent = formatPercent(item.amount, total);
    const color = getCategoryColor(item.category);

    // --- 詳細の表の1行（色の印つき。グラフの凡例も兼ねる）。0円のカテゴリも出す ---
    const tr = document.createElement('tr');
    if (item.amount === 0) {
      tr.className = 'is-zero'; // 0円の行は薄く表示する
    }
    const nameCell = document.createElement('td');
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = color.fill;
    nameCell.appendChild(swatch);
    nameCell.appendChild(document.createTextNode(item.category));
    tr.appendChild(nameCell);
    tr.appendChild(createCell(formatYen(item.amount), 'num'));
    tr.appendChild(createCell(percent, 'num'));
    tr.appendChild(createDiffCell(item.diff, hasPrev));
    (index < half ? breakdownListLeft : breakdownListRight).appendChild(tr);

    // 0円のカテゴリは帯グラフには描かない
    if (item.amount === 0) {
      return;
    }

    // --- 帯グラフの1区切り（幅 = 全支出に対する割合） ---
    const segment = document.createElement('div');
    segment.className = 'bd-segment';
    segment.style.flexGrow = item.amount; // 金額に比例した幅になる
    segment.style.background = color.fill;
    segment.style.color = color.ink;
    segment.tabIndex = 0; // キーボードでも選べるようにする
    segment.setAttribute('aria-label', `${item.category} ${formatYen(item.amount)} ${percent}`);

    const label = document.createElement('span');
    label.className = 'bd-segment-label';
    label.textContent = percent;
    segment.appendChild(label);

    // カーソルを乗せる（またはキーボードで選ぶ）と、金額と割合を吹き出しで出す
    const tooltipLines = [item.category, `${formatYen(item.amount)}（${percent}）`];
    if (hasPrev) {
      tooltipLines.push('先月比 ' + createDiffCell(item.diff, hasPrev).textContent);
    }
    segment.addEventListener('mousemove', (event) => showTooltip(event, tooltipLines));
    segment.addEventListener('mouseleave', hideTooltip);
    segment.addEventListener('focus', () => {
      const rect = segment.getBoundingClientRect();
      showTooltip({ clientX: rect.left, clientY: rect.bottom }, tooltipLines);
    });
    segment.addEventListener('blur', hideTooltip);

    breakdownChart.appendChild(segment);
  });

  // 区切りが細くて割合の文字が入りきらないときは、文字を出さない（表と吹き出しで確認できる）
  breakdownChart.querySelectorAll('.bd-segment').forEach((segment) => {
    const label = segment.querySelector('.bd-segment-label');
    if (label.offsetWidth + 16 > segment.clientWidth) {
      label.remove();
    }
  });

  breakdownTotalText.textContent = formatYen(total);
  breakdownTotalPercentText.textContent = total > 0 ? '100%' : '0%';

  // 合計の先月比（表のマスと同じ文字と色にする）
  const totalDiffCell = createDiffCell(total - sumAmount(prevExpenses), hasPrev);
  breakdownTotalDiffText.textContent = totalDiffCell.textContent;
  breakdownTotalDiffText.className = totalDiffCell.className + ' breakdown-total-diff';
};

// ===== カテゴリ別予算のバー =====
// 「超過」「残りわずか」のマークを作る
const createStatusBadge = (text, className) => {
  const badge = document.createElement('span');
  badge.className = `status-badge ${className}`;
  badge.textContent = text;
  return badge;
};

// 1本分のバーを作る。limit が0（予算なし）のときは、使った金額だけを出す
const createBar = (name, spent, limit) => {
  const row = document.createElement('div');
  row.className = 'bar-row';

  if (!(limit > 0)) {
    row.classList.add('no-limit');
    const header = document.createElement('div');
    header.className = 'bar-header';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = name;
    const valueSpan = document.createElement('span');
    valueSpan.textContent = `${formatYen(spent)} / 予算なし`;
    header.appendChild(nameSpan);
    header.appendChild(valueSpan);
    const track = document.createElement('div');
    track.className = 'bar-track';
    row.appendChild(header);
    row.appendChild(track);
    return row;
  }

  const percent = Math.round((spent / limit) * 100);

  const header = document.createElement('div');
  header.className = 'bar-header';
  const nameSpan = document.createElement('span');
  nameSpan.textContent = name;

  // カテゴリ名の横のマーク：100%以上で「超過」、80〜99%で「残りわずか」
  if (percent >= 100) {
    nameSpan.appendChild(createStatusBadge('超過', 'status-over'));
  } else if (percent >= 80) {
    nameSpan.appendChild(createStatusBadge('残りわずか', 'status-low'));
  }
  const valueSpan = document.createElement('span');
  valueSpan.textContent = `${formatYen(spent)} / ${formatYen(limit)}（${percent}%）`;
  header.appendChild(nameSpan);
  header.appendChild(valueSpan);

  const track = document.createElement('div');
  track.className = 'bar-track';
  const fill = document.createElement('div');
  fill.className = 'bar-fill';
  fill.style.width = Math.min(percent, 100) + '%'; // 100%を超えてもはみ出さない

  // 80%以上で黄色、100%以上で赤（マークと同じ基準）
  if (percent >= 100) {
    fill.classList.add('over');
    row.classList.add('over');
  } else if (percent >= 80) {
    fill.classList.add('warning');
  }

  track.appendChild(fill);
  row.appendChild(header);
  row.appendChild(track);
  return row;
};

const renderBudgetBars = () => {
  budgetTotalBar.innerHTML = '';
  budgetBars.innerHTML = '';
  const expenses = getMonthRecords().filter((r) => r.type === 'expense');
  const budget = getBudget(currentMonth);

  // 月全体（予算があるときだけ。横いっぱいに1本）
  if (budget.total > 0) {
    budgetTotalBar.appendChild(createBar('月の予算', sumAmount(expenses), budget.total));
  }

  // カテゴリ別：全カテゴリを出す。前半は左の列、後半は右の列
  const left = document.createElement('div');
  const right = document.createElement('div');
  const half = Math.ceil(expenseCategories.length / 2);

  expenseCategories.forEach((category, index) => {
    const limit = budget.byCategory[category] || 0;
    const spent = sumAmount(expenses.filter((r) => r.category === category));
    (index < half ? left : right).appendChild(createBar(category, spent, limit));
  });

  budgetBars.appendChild(left);
  budgetBars.appendChild(right);

  // 月の予算もカテゴリ別の予算もまったくないときだけ、お知らせを出す
  const hasAnyBudget = budget.total > 0 || Object.values(budget.byCategory).some((v) => v > 0);
  noBudgetMessage.hidden = hasAnyBudget;
};

// ===== 無駄遣い =====
const renderWasteSummary = () => {
  const expenses = getMonthRecords().filter((r) => r.type === 'expense');
  const wasteRecords = expenses.filter((r) => r.waste);
  const wasteTotal = sumAmount(wasteRecords);
  const expenseTotal = sumAmount(expenses);

  wasteTotalText.textContent = formatYen(wasteTotal);
  wasteCountText.textContent = `${wasteRecords.length}件`;

  // 支出全体のうち何%が無駄だったか
  if (expenseTotal > 0) {
    const rate = Math.round((wasteTotal / expenseTotal) * 100);
    wasteRateText.textContent = `支出全体の ${rate}% が「なくてもよかった」支出です。`;
  } else {
    wasteRateText.textContent = 'この月の支出はまだありません。';
  }
};

// 一覧から無駄タグを付けたり外したりする
const toggleWaste = (id) => {
  records = records.map((r) => (r.id === id ? { ...r, waste: !r.waste } : r));
  saveData();
  render();
};

// ===== 予算の設定 =====
// 表示中の月の予算を、設定欄に入れる
const renderBudgetForm = () => {
  const budget = getBudget(currentMonth);
  budgetFormMonth = currentMonth;

  budgetMonthLabel.textContent = formatMonth(currentMonth);
  budgetTotalInput.value = budget.total || '';
  budgetMemoInput.value = budget.memo || '';

  // 前の月から引き継いでいるときは、そのことを知らせる
  if (budget.inheritedFrom) {
    budgetInheritMessage.textContent =
      `この月の予算はまだ保存されていません。${formatMonth(budget.inheritedFrom)}の予算を引き継いで表示しています。` +
      '「予算を保存」を押すと、この月の予算として保存されます。';
    budgetInheritMessage.hidden = false;
  } else {
    budgetInheritMessage.hidden = true;
  }

  budgetCategoryInputs.innerHTML = '';

  expenseCategories.forEach((category) => {
    const label = document.createElement('label');
    label.textContent = category;

    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.dataset.category = category; // どのカテゴリの入力欄か覚えておく
    input.value = budget.byCategory[category] || '';

    label.appendChild(input);
    budgetCategoryInputs.appendChild(label);
  });
};

// カテゴリ別の予算の合計を、月の予算の欄に自動で入れる
const updateBudgetTotal = () => {
  let total = 0;
  budgetCategoryInputs.querySelectorAll('input').forEach((input) => {
    total += Number(input.value) || 0; // 空欄は 0 として足す
  });
  budgetTotalInput.value = total > 0 ? total : '';
};

const saveBudgetForm = (event) => {
  event.preventDefault();

  const byCategory = {};
  budgetCategoryInputs.querySelectorAll('input').forEach((input) => {
    const value = Number(input.value);
    if (value > 0) {
      byCategory[input.dataset.category] = value;
    }
  });

  // 表示中の月の予算として保存する
  budgets[currentMonth] = {
    total: Number(budgetTotalInput.value) || 0,
    byCategory: byCategory,
    memo: budgetMemoInput.value
  };

  saveBudgets();
  renderBudgetForm(); // 「引き継いでいます」の表示を消すため
  render();

  // 「保存しました」を2秒だけ表示する
  budgetSavedMessage.hidden = false;
  setTimeout(() => {
    budgetSavedMessage.hidden = true;
  }, 2000);
};

// ===== フォーム =====
const resetForm = () => {
  form.reset();
  editingId = null;
  dateInput.value = getToday();
  updateTypeFields();
  formTitle.textContent = '収支を登録';
  submitButton.textContent = '登録';
  cancelButton.hidden = true;
};

// 登録（編集中なら上書き）
const addRecord = (event) => {
  event.preventDefault(); // ページの再読み込みを止める

  const type = getSelectedType();
  const original = records.find((r) => r.id === editingId); // 編集前の記録（新規なら undefined）
  const record = {
    id: editingId || createId(),
    type: type,
    date: dateInput.value,
    amount: Number(amountInput.value),
    category: categorySelect.value,
    memo: memoInput.value,
    waste: type === 'expense' && wasteCheckbox.checked // 収入は常に false
  };

  // 固定費から作った記録は、編集しても「固定費」の印を残す
  if (original && original.fixedId) {
    record.fixedId = original.fixedId;
  }

  if (editingId) {
    // 同じ id の記録を新しい内容に置き換える
    records = records.map((r) => (r.id === editingId ? record : r));
  } else {
    records.push(record);
  }

  saveData();
  currentMonth = record.date.slice(0, 7); // 登録した記録の月を表示する
  render();
  resetForm();
};

// 削除
const deleteRecord = (id) => {
  if (!confirm('この記録を削除しますか？')) {
    return;
  }
  records = records.filter((r) => r.id !== id);
  saveData();
  render();
  if (editingId === id) {
    resetForm();
  }
};

// 編集：記録の内容をフォームに戻す
const editRecord = (id) => {
  const record = records.find((r) => r.id === id);
  editingId = id;

  setSelectedType(record.type);
  updateTypeFields();
  dateInput.value = record.date;
  amountInput.value = record.amount;
  categorySelect.value = record.category;
  memoInput.value = record.memo;
  wasteCheckbox.checked = record.waste === true; // ステップ1・2の記録には waste がない

  formTitle.textContent = '記録を編集する';
  submitButton.textContent = '更新';
  cancelButton.hidden = false;
  form.scrollIntoView({ behavior: 'smooth' });
};

// ===== 一覧 =====
// 表の1マスを作る
const createCell = (text, className) => {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) {
    td.className = className;
  }
  return td;
};

const renderList = () => {
  recordList.innerHTML = '';

  // 表示中の月の記録を、カテゴリで絞り込む
  const filter = filterSelect.value;
  const shown = getMonthRecords().filter((r) => filter === 'すべて' || r.category === filter);

  // 日付の新しい順に並べる
  shown.sort((a, b) => b.date.localeCompare(a.date));

  shown.forEach((record) => {
    const tr = document.createElement('tr');
    const isExpense = record.type === 'expense';

    tr.appendChild(createCell(record.date));
    // 種類はバッジ（小さなラベル）で表示する
    const typeCell = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge badge-${record.type}`;
    badge.textContent = isExpense ? '支出' : '収入';
    typeCell.appendChild(badge);
    tr.appendChild(typeCell);
    tr.appendChild(createCell(record.category));
    tr.appendChild(createCell(formatYen(record.amount), `num ${record.type}`));
    // メモ。固定費から自動で記録したものには「固定費」の印を付ける
    const memoCell = createCell(record.memo);
    if (record.fixedId) {
      const fixedBadge = document.createElement('span');
      fixedBadge.className = 'badge badge-fixed';
      fixedBadge.textContent = '固定費';
      memoCell.appendChild(fixedBadge);
    }
    tr.appendChild(memoCell);

    // 無駄タグ：支出だけボタンを出す。押すたびに付ける／外すが切り替わる
    const wasteCell = document.createElement('td');
    if (isExpense) {
      const wasteButton = document.createElement('button');
      wasteButton.className = 'waste-button';
      wasteButton.textContent = '無駄';
      wasteButton.title = 'クリックで「なくてもよかった」を付ける／外す';
      if (record.waste) {
        wasteButton.classList.add('on');
        tr.classList.add('waste');
      }
      wasteButton.addEventListener('click', () => toggleWaste(record.id));
      wasteCell.appendChild(wasteButton);
    }
    tr.appendChild(wasteCell);

    const buttonCell = document.createElement('td');
    buttonCell.className = 'row-actions';

    const editButton = document.createElement('button');
    editButton.className = 'row-button';
    editButton.textContent = '編集';
    editButton.addEventListener('click', () => editRecord(record.id));

    const deleteButton = document.createElement('button');
    deleteButton.className = 'row-button danger';
    deleteButton.textContent = '削除';
    deleteButton.addEventListener('click', () => deleteRecord(record.id));

    buttonCell.appendChild(editButton);
    buttonCell.appendChild(deleteButton);
    tr.appendChild(buttonCell);

    recordList.appendChild(tr);
  });

  emptyMessage.hidden = shown.length > 0;
};

// ===== 固定費・サブスク =====
// まだ記録していない月の固定費を、今月の分まで支出に追加する
// （何か月もページを開かなかったときも、その間の月の分をまとめて追加する）
const applyFixedCosts = () => {
  const thisMonth = getToday().slice(0, 7);
  let added = false;

  fixedCosts.forEach((fixed) => {
    let month = shiftMonth(fixed.lastAddedMonth, 1);
    while (month <= thisMonth) {
      // 「毎月の日」がない月（31日 → 2月など）は月末にする
      const day = Math.min(fixed.day, getLastDay(month));
      records.push({
        id: createId(),
        type: 'expense',
        date: `${month}-${String(day).padStart(2, '0')}`,
        amount: fixed.amount,
        category: fixed.category,
        memo: fixed.name,
        waste: false,
        fixedId: fixed.id // どの固定費から作った記録か
      });
      fixed.lastAddedMonth = month;
      added = true;
      month = shiftMonth(month, 1);
    }
  });

  if (added) {
    saveData();
    saveFixedCosts();
  }
};

const resetFixedForm = () => {
  fixedForm.reset();
  editingFixedId = null;
  fixedFormTitle.textContent = '固定費・サブスク';
  fixedSubmitButton.textContent = '追加';
  fixedCancelButton.hidden = true;
  fixedThisMonthField.hidden = false;
};

// 追加（編集中なら上書き）
const saveFixedForm = (event) => {
  event.preventDefault();

  const values = {
    name: fixedNameInput.value,
    category: fixedCategorySelect.value,
    amount: Number(fixedAmountInput.value),
    day: Number(fixedDayInput.value)
  };

  if (editingFixedId) {
    // 編集：これからの月の分だけが変わる（記録済みの分はそのまま）
    fixedCosts = fixedCosts.map((f) => (f.id === editingFixedId ? { ...f, ...values } : f));
  } else {
    // 「今月分も記録する」なら、先月まで記録済みということにして、今月の分を追加させる
    const thisMonth = getToday().slice(0, 7);
    fixedCosts.push({
      id: createId(),
      ...values,
      lastAddedMonth: fixedThisMonthCheckbox.checked ? shiftMonth(thisMonth, -1) : thisMonth
    });
  }

  saveFixedCosts();
  applyFixedCosts();
  resetFixedForm();
  render();
};

// 編集：内容をフォームに戻す
const editFixedCost = (id) => {
  const fixed = fixedCosts.find((f) => f.id === id);
  editingFixedId = id;
  fixedNameInput.value = fixed.name;
  fixedCategorySelect.value = fixed.category;
  fixedAmountInput.value = fixed.amount;
  fixedDayInput.value = fixed.day;
  fixedFormTitle.textContent = '固定費を編集する（来月の分から変わります）';
  fixedSubmitButton.textContent = '更新';
  fixedCancelButton.hidden = false;
  fixedThisMonthField.hidden = true;
  fixedForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

// 削除：これからの月に追加されなくなる（記録済みの分は残す）
const deleteFixedCost = (id) => {
  if (!confirm('この固定費を削除しますか？\nこれまでに記録された分は残ります。')) {
    return;
  }
  fixedCosts = fixedCosts.filter((f) => f.id !== id);
  saveFixedCosts();
  if (editingFixedId === id) {
    resetFixedForm();
  }
  render();
};

// 一覧と合計（見直し用）
const renderFixedList = () => {
  fixedList.innerHTML = '';

  fixedCosts.forEach((fixed) => {
    const tr = document.createElement('tr');
    tr.appendChild(createCell(fixed.name));

    const categoryCell = document.createElement('td');
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = getCategoryColor(fixed.category).fill;
    categoryCell.appendChild(swatch);
    categoryCell.appendChild(document.createTextNode(fixed.category));
    tr.appendChild(categoryCell);

    tr.appendChild(createCell(`${fixed.day}日`));
    tr.appendChild(createCell(formatYen(fixed.amount), 'num'));

    const buttonCell = document.createElement('td');
    buttonCell.className = 'row-actions';
    const editButton = document.createElement('button');
    editButton.className = 'row-button';
    editButton.textContent = '編集';
    editButton.addEventListener('click', () => editFixedCost(fixed.id));
    const deleteButton = document.createElement('button');
    deleteButton.className = 'row-button danger';
    deleteButton.textContent = '削除';
    deleteButton.addEventListener('click', () => deleteFixedCost(fixed.id));
    buttonCell.appendChild(editButton);
    buttonCell.appendChild(deleteButton);
    tr.appendChild(buttonCell);

    fixedList.appendChild(tr);
  });

  const monthly = sumAmount(fixedCosts);
  fixedMonthlyTotalText.textContent = formatYen(monthly);
  fixedYearlyTotalText.textContent = formatYen(monthly * 12);

  fixedEmptyMessage.hidden = fixedCosts.length > 0;
  fixedTotals.hidden = fixedCosts.length === 0;
};

// ===== バックアップ =====
// 結果のお知らせを出す（isError = true なら赤）
const showBackupMessage = (text, isError) => {
  backupMessage.textContent = text;
  backupMessage.classList.toggle('error', isError === true);
  backupMessage.hidden = false;
};

// 保存：全データを JSON にして、ファイルとしてダウンロードする
const exportData = () => {
  const data = {
    app: 'naomi-kakeibo',  // この家計簿のバックアップだとわかるようにする印
    version: 1,
    exportedAt: new Date().toISOString(),
    records: records,
    budgets: budgets,
    fixedCosts: fixedCosts
  };

  const json = JSON.stringify(data, null, 2); // 人が読んでもわかるように字下げする
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  // 見えないリンクを作ってクリックすると、ダウンロードが始まる
  const link = document.createElement('a');
  link.href = url;
  link.download = `kakeibo-backup-${getToday()}.json`;
  link.click();
  URL.revokeObjectURL(url);

  showBackupMessage(`バックアップを保存しました（記録 ${records.length}件、固定費 ${fixedCosts.length}件）。`);
};

// 読み込んだデータが家計簿のデータとして正しいか確かめる
const isValidRecord = (r) => {
  return r && typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
    typeof r.amount === 'number' && (r.type === 'expense' || r.type === 'income');
};

// 復元：選んだファイルを読み込んで、今のデータと入れ替える
const importData = async (event) => {
  const file = event.target.files[0];
  importFileInput.value = ''; // 同じファイルをもう一度選んでも動くように空にしておく
  if (!file) {
    return;
  }

  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (error) {
    showBackupMessage('ファイルを読み込めませんでした。家計簿のバックアップファイル（.json）を選んでください。', true);
    return;
  }

  // 記録だけの配列（[...]）でも受け付ける
  if (Array.isArray(data)) {
    data = { records: data };
  }

  const newRecords = data && data.records;
  if (!Array.isArray(newRecords) || !newRecords.every(isValidRecord)) {
    showBackupMessage('家計簿のバックアップファイルではないようです。中身を確認してください。', true);
    return;
  }

  const ok = confirm(
    `バックアップから復元します（記録 ${newRecords.length}件）。\n` +
    '今のデータはすべて、バックアップの内容に置き換わります。よろしいですか？'
  );
  if (!ok) {
    return;
  }

  records = newRecords;
  budgets = data.budgets && typeof data.budgets === 'object' ? data.budgets : {};
  fixedCosts = Array.isArray(data.fixedCosts) ? data.fixedCosts : [];

  migrateCategories(); // 古いカテゴリ名のバックアップでも使えるようにする
  saveData();
  saveBudgets();
  saveFixedCosts();
  applyFixedCosts();   // バックアップのあとの月の固定費を追加する

  // 入力途中のフォームを空にして、画面を描き直す
  resetForm();
  resetFixedForm();
  budgetFormMonth = ''; // 予算の設定欄も作り直す
  render();

  showBackupMessage(`バックアップから復元しました（記録 ${records.length}件、固定費 ${fixedCosts.length}件）。`);
};

// ===== 画面全体を描き直す =====
const render = () => {
  renderMonth();
  renderSummary();
  renderBreakdown();
  renderBudgetBars();
  renderWasteSummary();
  renderList();
  renderFixedList();

  // 月が変わったときだけ予算の設定欄を作り直す
  // （記録を登録しただけで、入力途中の予算が消えないようにするため）
  if (budgetFormMonth !== currentMonth) {
    renderBudgetForm();
  }
};

// ===== イベント =====
form.addEventListener('submit', addRecord);
cancelButton.addEventListener('click', resetForm);
filterSelect.addEventListener('change', renderList);
document.querySelectorAll('input[name="type"]').forEach((radio) => {
  radio.addEventListener('change', updateTypeFields);
});
prevMonthButton.addEventListener('click', () => changeMonth(-1));
nextMonthButton.addEventListener('click', () => changeMonth(1));
budgetForm.addEventListener('submit', saveBudgetForm);
// 画面の幅が変わったら、帯グラフの中の文字が入りきるか判定し直す
window.addEventListener('resize', renderBreakdown);
// カテゴリ別の入力欄のどれかに入力されたら、合計を計算し直す
budgetCategoryInputs.addEventListener('input', updateBudgetTotal);
fixedForm.addEventListener('submit', saveFixedForm);
fixedCancelButton.addEventListener('click', resetFixedForm);
exportButton.addEventListener('click', exportData);
importButton.addEventListener('click', () => importFileInput.click()); // 隠したファイル選択を開く
importFileInput.addEventListener('change', importData);

// ===== 最初に実行 =====
loadData();
applyFixedCosts(); // 新しい月になっていたら、固定費を記録に追加する
currentMonth = getToday().slice(0, 7); // 今月を表示する
renderFilterOptions();
setOptions(fixedCategorySelect, expenseCategories);
resetForm();
render();
