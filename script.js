// ================================================
//  StudyHub  —  課題の提出期限と、毎日やる量の逆算
//  データはブラウザの localStorage に保存します
// ================================================

const STORAGE_KEY = "studyhub";
const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

// 単位ごとの「1回で増やす量」（＋／－ボタン用）
const STEP = { "時間": 0.5, "文字": 100 };
function stepOf(unit) { return STEP[unit] || 1; }

// ----- 日付ユーティリティ -----
function toStr(d) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}
function parseDate(str) {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function todayStr() { return toStr(new Date()); }
function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toStr(d);
}
function daysLeft(due) {
  return Math.round((parseDate(due) - parseDate(todayStr())) / 86400000);
}
function formatJP(str) {
  const d = parseDate(str);
  return `${d.getMonth() + 1}月${d.getDate()}日 (${WEEK[d.getDay()]})`;
}
function dueLabel(n) {
  return n < 0 ? `${-n}日 超過` : n === 0 ? "今日まで" : `あと${n}日`;
}

// ----- 数字ユーティリティ -----
// 小数第1位までにそろえる（0.1 + 0.2 = 0.30000000000000004 対策）
function round1(x) { return Math.round(x * 10) / 10; }
// 1日にやる量は切り上げ（時間は30分単位、それ以外は整数）
function roundUp(x, unit) {
  if (unit === "時間") return Math.ceil(x * 2) / 2;
  return Math.ceil(x);
}

// ----- 保存と読み込み -----
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

// 初めて開いたときのサンプルデータ
function sampleData() {
  return {
    tasks: [
      { id: 1, title: "PHPのレポート", detail: "脆弱性の調査・まとめ", due: addDays(2), total: 6, unit: "ページ", done: 2 },
      { id: 2, title: "ポスター課題", detail: "進級展のポスター制作", due: addDays(4), total: 10, unit: "時間", done: 3 },
      { id: 3, title: "Scratchゲーム制作", detail: "完成・提出", due: addDays(7), total: 12, unit: "時間", done: 0 },
      { id: 4, title: "数学の問題集", detail: "p.20〜49", due: addDays(10), total: 30, unit: "ページ", done: 0 },
      { id: 5, title: "Webデザインの課題", detail: "トップページのデザイン", due: addDays(-3), total: 100, unit: "%", done: 100 },
      { id: 6, title: "英語の単語テスト", detail: "Unit 5", due: addDays(-5), total: 50, unit: "問", done: 50 },
    ],
  };
}

// 前のバージョンで保存した課題（量がない課題）を、％で管理する形に変換
function migrate(task) {
  if (task.total !== null && typeof task.total !== "number") {
    task.total = 100;
    task.unit = "%";
    task.done = task.status === "done" ? 100 : 0;
  }
  delete task.status;
  return task;
}

let state = load() || sampleData();
state = { tasks: (state.tasks || []).map(migrate) }; // 前のバージョンの「やること」は使わない
save();

// 課題の状態は、終わった量から自動で決まる
function statusOf(task) {
  if (task.total === null) return task.completed ? "done" : "todo";
  if (task.done >= task.total) return "done";
  if (task.done > 0) return "doing";
  return "todo";
}

// ================= 逆算 =================
// 今日から「提出日の前日」までの日数で、残りを割る
// （期限が今日・明日・過ぎている場合は、今日1日で全部）
function planOf(task) {
  const today = todayStr();
  // 今日の目標は「今日の最初の時点の残り」で計算する
  // （今日進めたぶんで、今日の目標が変わらないようにするため）
  const start = task.dayLog && task.dayLog.date === today ? task.dayLog.start : task.done;
  const left = daysLeft(task.due);
  const days = Math.max(left, 1);
  const remainingAtStart = Math.max(round1(task.total - start), 0);
  const target = Math.min(roundUp(remainingAtStart / days, task.unit), remainingAtStart);
  const todayDone = Math.max(round1(task.done - start), 0);
  return {
    left,
    days,
    remainingAtStart,
    target,
    todayDone,
    achieved: task.done >= task.total || todayDone >= target,
  };
}

// 終わった量を変更する（今日最初の変更なら、その時点の量を記録しておく）
function setDone(task, value) {
  const today = todayStr();
  if (!task.dayLog || task.dayLog.date !== today) {
    task.dayLog = { date: today, start: task.done };
  }
  task.done = Math.min(Math.max(round1(value), 0), task.total);
  save();
  renderAll();
}

// 要素を作る小さな関数
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
const $ = id => document.getElementById(id);

// 期限までの日数で色分け
function levelOf(n) {
  return n <= 2 ? "urgent" : n <= 5 ? "near" : "later";
}

// カレンダーで表示中の年月
const now = new Date();
let calYear = now.getFullYear();
let calMonth = now.getMonth();

// ================= ヘッダー =================
function renderHeader() {
  const d = new Date();
  $("date-big").innerHTML =
    `<span class="num">${d.getMonth() + 1}</span>月<span class="num">${d.getDate()}</span>日 (${WEEK[d.getDay()]})`;
}

// ================= 課題を追加 =================
// 入力中に「1日どのくらいやればいいか」をその場で表示
function updatePreview() {
  const p = $("add-preview");
  p.innerHTML = "";
  const total = parseFloat($("task-total").value);
  const done = parseFloat($("task-done").value) || 0;
  const due = $("task-due").value;
  const unit = $("task-unit").value;

  const hasAmount = total > 0;
  $("task-unit").disabled = !hasAmount;
  $("task-done").disabled = !hasAmount;

  if (!hasAmount || !due) {
    p.textContent = "課題名と提出期限だけでも登録できます。全体の量を入力すると、1日の目安を計算します。";
    return;
  }
  const remaining = Math.max(round1(total - done), 0);
  if (remaining === 0) {
    p.textContent = "もう全部終わっています 🎉";
    return;
  }
  const left = daysLeft(due);
  const days = Math.max(left, 1);
  const perDay = Math.min(roundUp(remaining / days, unit), remaining);
  const head = left < 0 ? "期限を過ぎています。今日中に" : "→";
  p.append(
    `${head} 1日`,
    el("strong", "", `${perDay}${unit}`),
    `ずつやれば間に合います（残り${remaining}${unit} ÷ ${days}日）`
  );
}
["task-total", "task-done", "task-due", "task-unit"].forEach(id => {
  $(id).addEventListener("input", updatePreview);
});

function setAddFormOpen(open) {
  $("add-card").hidden = !open;
  $("add-toggle").setAttribute("aria-expanded", String(open));
  $("add-toggle").textContent = open ? "課題入力を閉じる" : "＋課題を追加";
  $(open ? "task-title" : "add-toggle").focus();
}
$("add-toggle").addEventListener("click", () => setAddFormOpen($("add-card").hidden));

$("task-due").value = todayStr();
$("task-form").addEventListener("submit", e => {
  e.preventDefault();
  const title = $("task-title").value.trim();
  const quantity = $("task-total").value;
  const total = quantity === "" ? null : round1(Number(quantity));
  const due = $("task-due").value;
  const done = round1(Number($("task-done").value));
  if (!title || !due || (total !== null && !(total > 0))) return;

  state.tasks.push({
    id: Date.now(),
    title,
    detail: $("task-detail").value.trim(),
    due,
    total,
    unit: total === null ? "" : $("task-unit").value,
    done: total === null ? 0 : Math.min(Math.max(done, 0), total),
  });
  save();
  renderAll();

  // 追加したことを2秒だけ表示
  const msg = $("add-message");
  msg.textContent = `「${title}」を追加しました`;
  clearTimeout(msg.timer);
  msg.timer = setTimeout(() => (msg.textContent = ""), 2000);

  $("task-title").value = "";
  $("task-detail").value = "";
  $("task-total").value = "";
  $("task-done").value = 0;
  updatePreview();
  setAddFormOpen(false);
});

function planTitle(task, left) {
  const title = el("div", "plan-title");
  title.append(
    el("b", "", task.title),
    el("span", "due-badge", `${dueLabel(left)} ・ ${formatJP(task.due)}`)
  );
  return title;
}

function completionButton(task) {
  const button = el("button", "today-btn", task.completed ? "未完了に戻す" : "完了にする");
  button.addEventListener("click", () => {
    task.completed = !task.completed;
    save();
    renderAll();
  });
  return button;
}

function progressInput(task) {
  const form = el("form", "progress-edit");
  const label = el("label", "amount-edit", "終わった量");
  const input = el("input");
  input.type = "number";
  input.min = 0;
  input.max = task.total;
  input.step = "any";
  input.required = true;
  input.value = task.done;
  input.setAttribute("aria-label", `${task.title}の終わった量（${task.unit}）`);
  label.append(input, `/ ${task.total}${task.unit}`);
  const apply = el("button", "step-btn", "更新");
  form.append(label, apply);
  form.addEventListener("submit", event => {
    event.preventDefault();
    setDone(task, input.valueAsNumber);
  });
  return form;
}

// ================= 今日やること =================
function renderPlan() {
  const list = $("plan-list");
  list.innerHTML = "";

  const today = todayStr();
  const active = state.tasks
    .filter(task => statusOf(task) !== "done" ||
      (task.total !== null && task.dayLog?.date === today && task.dayLog.start < task.total))
    .sort((a, b) => a.due.localeCompare(b.due));

  const measuredCount = active.filter(task => task.total !== null).length;
  let achievedCount = 0;

  active.forEach(task => {
    if (task.total === null) {
      const left = daysLeft(task.due);
      const li = el("li", "plan-item plan-item-unmeasured " + levelOf(left));
      const main = el("div", "plan-main");
      main.append(planTitle(task, left), el("div", "plan-detail", task.detail || ""));
      li.append(main, el("div", "plan-detail", "作業量未設定"), completionButton(task));
      list.appendChild(li);
      return;
    }

    const plan = planOf(task);
    if (plan.achieved) achievedCount++;
    const percent = Math.round((task.done / task.total) * 100);
    const li = el("li", "plan-item " + levelOf(plan.left));
    if (plan.achieved) li.classList.add("plan-achieved");

    // 左：課題名・期限・進み具合
    const main = el("div", "plan-main");
    const bar = el("div", "bar");
    const fill = el("span");
    fill.style.width = percent + "%";
    bar.appendChild(fill);
    main.append(
      planTitle(task, plan.left),
      el("div", "plan-detail", task.detail || ""),
      bar,
      el("div", "plan-progress", `${task.done} / ${task.total}${task.unit}（${percent}%）`)
    );

    // 真ん中：1日にやる量
    const daily = el("div", "plan-daily");
    const num = el("div", "daily-num", plan.target);
    num.appendChild(el("small", "", task.unit));
    const calc = plan.left <= 1
      ? "今日中に終わらせましょう"
      : `残り${plan.remainingAtStart}${task.unit} ÷ ${plan.days}日`;
    daily.append(el("div", "daily-label", "1日にやる量"), num, el("div", "daily-calc", calc));

    // 右：今日の記録
    const todayBox = el("div", "plan-today");
    const text = el("div", "today-text");
    text.append("今日：", el("b", "", `${plan.todayDone} / ${plan.target}${task.unit}`));
    if (plan.achieved) text.append("　", el("span", "today-ok", "✓ 達成"));

    const step = stepOf(task.unit);
    const btns = el("div", "today-btns");
    const minus = el("button", "step-btn", `−${step}`);
    minus.addEventListener("click", () => setDone(task, task.done - step));
    const plus = el("button", "step-btn", `＋${step}`);
    plus.addEventListener("click", () => setDone(task, task.done + step));
    const finish = el("button", "today-btn", plan.achieved ? "今日の分 完了！" : "今日の分をやった");
    finish.disabled = plan.achieved;
    finish.addEventListener("click", () => {
      setDone(task, task.done + (plan.target - plan.todayDone));
    });
    btns.append(minus, plus, finish);
    todayBox.append(text, progressInput(task), btns);

    li.append(main, daily, todayBox);
    list.appendChild(li);
  });

  $("plan-summary").replaceChildren(
    el("span", "", "今日の目標 ".trim()),
    el("strong", "plan-summary-count", `${achievedCount} / ${measuredCount}`),
    el("span", "", " 達成".trim())
  );
  $("plan-summary").hidden = measuredCount === 0;
  $("plan-empty").hidden = active.length > 0;
}

// ================= 提出期限が近い課題 =================
function renderDeadlines() {
  const list = $("deadline-list");
  list.innerHTML = "";

  const upcoming = state.tasks
    .filter(t => statusOf(t) !== "done")
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 3);

  upcoming.forEach(task => {
    const n = daysLeft(task.due);
    const li = el("li", levelOf(n));
    const left = el("div");
    left.append(el("div", "title", task.title), el("div", "detail", task.detail || ""));
    const right = el("div", "right");
    right.append(el("div", "left-days", dueLabel(n)), el("div", "date", formatJP(task.due)));
    li.append(left, right);
    list.appendChild(li);
  });

  $("deadline-empty").hidden = upcoming.length > 0;
}

// ================= 進捗状況 =================
function renderProgress() {
  const count = { todo: 0, doing: 0, done: 0 };
  state.tasks.forEach(t => count[statusOf(t)]++);
  const total = state.tasks.length;
  const percent = total ? Math.round((count.done / total) * 100) : 0;

  $("donut").style.setProperty("--p", percent);
  $("donut-label").innerHTML = `${percent}<small>%</small>`;
  $("count-done").textContent = count.done;
  $("count-doing").textContent = count.doing;
  $("count-todo").textContent = count.todo;
}

// ================= カレンダー =================
function renderCalendar() {
  $("month-label").textContent = `${calYear}年${calMonth + 1}月`;
  const box = $("calendar-days");
  box.innerHTML = "";

  // 未完了の課題がある日
  const activeTasks = state.tasks.filter(t => statusOf(t) !== "done");
  const dueDays = new Set(activeTasks.map(t => t.due));

  const first = new Date(calYear, calMonth, 1);
  const start = new Date(calYear, calMonth, 1 - first.getDay()); // その週の日曜日
  const lastDate = new Date(calYear, calMonth + 1, 0).getDate();
  const cells = Math.ceil((first.getDay() + lastDate) / 7) * 7;

  for (let i = 0; i < cells; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const str = toStr(d);

    const cell = el("div", "day");
    if (d.getMonth() !== calMonth) cell.classList.add("other");
    if (d.getDay() === 0) cell.classList.add("sun");
    if (str === todayStr()) cell.classList.add("today");
    if (dueDays.has(str)) {
      cell.classList.add("has-task");
      cell.title = activeTasks
        .filter(t => t.due === str)
        .map(t => "・" + t.title)
        .join("\n");
    }
    cell.appendChild(el("span", "", d.getDate()));
    box.appendChild(cell);
  }
}

$("prev-month").addEventListener("click", () => {
  calMonth--;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  renderCalendar();
});
$("next-month").addEventListener("click", () => {
  calMonth++;
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderCalendar();
});

// ================= 課題一覧ページ =================
function renderTaskList() {
  const list = $("task-list");
  const filter = $("filter").value;
  list.innerHTML = "";

  const shown = state.tasks
    .filter(t => {
      const done = statusOf(t) === "done";
      return filter === "all" || (filter === "done" ? done : !done);
    })
    .sort((a, b) => a.due.localeCompare(b.due));

  shown.forEach(task => {
    const li = el("li", "status-" + statusOf(task));

    const body = el("div", "body");
    body.append(el("div", "title", task.title), el("div", "detail", task.detail || ""));

    const edit = task.total === null ? completionButton(task) : progressInput(task);

    const del = el("button", "del", "✕");
    del.title = "削除";
    del.addEventListener("click", () => {
      if (!confirm(`「${task.title}」を削除しますか？`)) return;
      state.tasks = state.tasks.filter(t => t.id !== task.id);
      save();
      renderAll();
    });

    li.append(body, el("span", "due", formatJP(task.due)), edit, del);
    list.appendChild(li);
  });

  $("task-empty").hidden = shown.length > 0;
}
$("filter").addEventListener("change", renderTaskList);

// ================= 設定 =================
$("reset-btn").addEventListener("click", () => {
  if (!confirm("すべての課題を削除します。よろしいですか？")) return;
  state = { tasks: [] };
  save();
  renderAll();
});

// ================= ページ切り替え =================
document.querySelectorAll(".nav-item").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    $("view-" + btn.dataset.view).classList.add("active");

    if (btn.dataset.scroll) {
      $(btn.dataset.scroll).scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      window.scrollTo({ top: 0 });
    }
  });
});

// ================= 全体を描画 =================
function renderAll() {
  renderHeader();
  renderPlan();
  renderDeadlines();
  renderProgress();
  renderCalendar();
  renderTaskList();
}
renderAll();
updatePreview();
// 計算式を非表示にする
const customStyle = document.createElement("style");
customStyle.textContent = `
  .daily-calc {
    display: none;
  }

  .days .day {
    height: auto;
    min-height: 110px;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 5px;
    gap: 5px;
    border: 1px solid #edf0f5;
    min-width: 0;
  }

  .days .day.has-task::after {
    display: none;
  }

  .calendar-task {
    box-sizing: border-box;
    width: 100%;
    background: #eaf2ff;
    color: #2456a6;
    padding: 6px;
    border-radius: 6px;
    font-size: 12px;
    text-align: left;
    overflow-wrap: anywhere;
  }

  .calendar-task strong {
    display: block;
    font-size: 13px;
  }

  .calendar-deadline {
    background: #ffe8e8;
    color: #c93636;
  }

  .calendar-done {
    background: #dcfce7;
    color: #15803d;
  }

  .calendar {
    overflow-x: auto;
  }

  .calendar .days,
  .calendar .weekdays {
    min-width: 630px;
  }
`;
document.head.appendChild(customStyle);

// 課題追加画面の計算式を消す
const originalPreview = updatePreview;

updatePreview = function () {
  originalPreview();

  const preview = $("add-preview");

  preview.innerHTML = preview.innerHTML.replace(
    /（残り[^）]*÷[^）]*）/g,
    ""
  );
};

["task-total", "task-done", "task-due", "task-unit"]
  .forEach(id => {
    $(id).addEventListener("input", updatePreview);
  });

// カレンダーに毎日の作業量を表示
const originalCalendar = renderCalendar;

renderCalendar = function () {
  originalCalendar();

  const cells = document.querySelectorAll(
    "#calendar-days .day"
  );

  const first = new Date(calYear, calMonth, 1);
  const start = new Date(
    calYear, calMonth, 1 - first.getDay()
  );

  cells.forEach((cell, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);

    const dateStr = toStr(date);
    const offset = daysLeft(dateStr);

    state.tasks.forEach(task => {
      if (statusOf(task) === "done") return;

      // 提出期限
      if (dateStr === task.due) {
        const deadline = el(
          "div",
          "calendar-task calendar-deadline",
          "提出：" + task.title
        );

        cell.appendChild(deadline);
      }

      if (task.total === null || offset < 0) return;

      const plan = planOf(task);

      if (offset >= plan.days) return;

      let amount;

      if (offset === 0) {
        amount = Math.min(
          round1(task.total - task.done),
          Math.max(0, round1(plan.target - plan.todayDone))
        );
      } else {
        const remaining = Math.max(
          0,
          round1(task.total - task.done -
            Math.max(0, plan.target - plan.todayDone))
        );

        const days = plan.days - 1;
        const scale = task.unit === "時間" ? 2 : 1;

        const before = Math.min(
          remaining,
          Math.ceil(remaining * scale * (offset - 1) / days) / scale
        );

        const after = Math.min(
          remaining,
          Math.ceil(remaining * scale * offset / days) / scale
        );

        amount = round1(after - before);
      }

      const item = el("div", "calendar-task");
      item.appendChild(el("div", "", task.title));

      if (offset === 0 && plan.achieved) {
        item.classList.add("calendar-done");
        item.appendChild(el("strong", "", "✓ 達成"));
      } else {
        if (amount <= 0) return;

        item.appendChild(
          el("strong", "", amount + task.unit)
        );
      }

      cell.appendChild(item);
    });
  });
};

renderAll();
updatePreview();