// ================================================
//  StudyHub  —  課題の提出期限と今日やることの管理
//  データはブラウザの localStorage に保存します
// ================================================

const STORAGE_KEY = "studyhub";
const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
const STATUS_LABEL = { todo: "未着手", doing: "進行中", done: "完了" };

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
  const t = todayStr();
  return {
    tasks: [
      { id: 1, title: "PHPのレポート", detail: "脆弱性の調査・まとめ", due: addDays(2), status: "doing" },
      { id: 2, title: "ポスター課題", detail: "進級展のポスター制作", due: addDays(4), status: "doing" },
      { id: 3, title: "Scratchゲーム制作", detail: "完成・提出", due: addDays(7), status: "todo" },
      { id: 4, title: "Webデザインの課題", detail: "トップページのデザイン", due: addDays(-3), status: "done" },
      { id: 5, title: "英語の小テスト対策", detail: "単語 Unit 5", due: addDays(-5), status: "done" },
      { id: 6, title: "情報リテラシー", detail: "振り返りシート", due: addDays(-8), status: "done" },
    ],
    todos: [
      { id: 1, text: "Webデザインの課題 修正", done: true, date: t },
      { id: 2, text: "ポスター課題のラフ作成", done: false, date: t },
      { id: 3, text: "PHPのレポート調査・まとめ", done: false, date: t },
      { id: 4, text: "授業の課題を提出（Googleフォーム）", done: false, date: t },
    ],
  };
}

let state = load() || sampleData();

// 前の日に「完了」したやることは消し、終わっていないものは今日に持ち越す
state.todos = state.todos
  .filter(t => t.date === todayStr() || !t.done)
  .map(t => ({ ...t, date: todayStr() }));
save();

// カレンダーで表示中の年月
const now = new Date();
let calYear = now.getFullYear();
let calMonth = now.getMonth();

// 要素を作る小さな関数
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
const $ = id => document.getElementById(id);

// ================= ヘッダー =================
function renderHeader() {
  const d = new Date();
  $("date-big").innerHTML =
    `<span class="num">${d.getMonth() + 1}</span>月<span class="num">${d.getDate()}</span>日 (${WEEK[d.getDay()]})`;
  const h = d.getHours();
  $("greeting").textContent =
    h >= 4 && h < 11 ? "おはようございます" : h < 18 && h >= 11 ? "こんにちは" : "こんばんは";
}

// ================= 今日やること =================
function renderTodos() {
  const list = $("todo-list");
  list.innerHTML = "";

  state.todos.forEach(todo => {
    const li = el("li", todo.done ? "done" : "");

    const check = el("input", "check");
    check.type = "checkbox";
    check.checked = todo.done;
    check.addEventListener("change", () => {
      todo.done = check.checked;
      save();
      renderTodos();
    });

    const del = el("button", "del", "✕");
    del.title = "削除";
    del.addEventListener("click", () => {
      state.todos = state.todos.filter(t => t.id !== todo.id);
      save();
      renderTodos();
    });

    li.append(check, el("span", "text", todo.text), del);
    list.appendChild(li);
  });

  $("todo-empty").hidden = state.todos.length > 0;
}

$("todo-add-btn").addEventListener("click", () => {
  const form = $("todo-form");
  form.hidden = !form.hidden;
  if (!form.hidden) $("todo-input").focus();
});

$("todo-form").addEventListener("submit", e => {
  e.preventDefault();
  const text = $("todo-input").value.trim();
  if (!text) return;
  state.todos.push({ id: Date.now(), text, done: false, date: todayStr() });
  $("todo-input").value = "";
  save();
  renderTodos();
});

// ================= 提出期限が近い課題 =================
function renderDeadlines() {
  const list = $("deadline-list");
  list.innerHTML = "";

  const upcoming = state.tasks
    .filter(t => t.status !== "done")
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 3);

  upcoming.forEach(task => {
    const n = daysLeft(task.due);
    const level = n <= 2 ? "urgent" : n <= 5 ? "near" : "later";
    const label = n < 0 ? `${-n}日 超過` : n === 0 ? "今日まで" : `あと${n}日`;

    const li = el("li", level);
    const left = el("div");
    left.append(el("div", "title", task.title), el("div", "detail", task.detail || ""));
    const right = el("div", "right");
    right.append(el("div", "left-days", label), el("div", "date", formatJP(task.due)));
    li.append(left, right);
    list.appendChild(li);
  });

  $("deadline-empty").hidden = upcoming.length > 0;
}

// ================= 進捗状況 =================
function renderProgress() {
  const count = { todo: 0, doing: 0, done: 0 };
  state.tasks.forEach(t => count[t.status]++);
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
  const dueDays = new Set(state.tasks.filter(t => t.status !== "done").map(t => t.due));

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
      cell.title = state.tasks
        .filter(t => t.due === str && t.status !== "done")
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
    .filter(t => filter === "all" || (filter === "done" ? t.status === "done" : t.status !== "done"))
    .sort((a, b) => a.due.localeCompare(b.due));

  shown.forEach(task => {
    const li = el("li", "status-" + task.status);

    const body = el("div", "body");
    body.append(el("div", "title", task.title), el("div", "detail", task.detail || ""));

    const select = el("select");
    Object.entries(STATUS_LABEL).forEach(([value, label]) => {
      const opt = el("option", "", label);
      opt.value = value;
      select.appendChild(opt);
    });
    select.value = task.status;
    select.addEventListener("change", () => {
      task.status = select.value;
      save();
      renderAll();
    });

    const del = el("button", "del", "✕");
    del.title = "削除";
    del.addEventListener("click", () => {
      if (!confirm(`「${task.title}」を削除しますか？`)) return;
      state.tasks = state.tasks.filter(t => t.id !== task.id);
      save();
      renderAll();
    });

    li.append(body, el("span", "due", formatJP(task.due)), select, del);
    list.appendChild(li);
  });

  $("task-empty").hidden = shown.length > 0;
}

$("task-due").value = todayStr();
$("task-form").addEventListener("submit", e => {
  e.preventDefault();
  state.tasks.push({
    id: Date.now(),
    title: $("task-title").value.trim(),
    detail: $("task-detail").value.trim(),
    due: $("task-due").value,
    status: $("task-status").value,
  });
  save();
  renderAll();
  $("task-title").value = "";
  $("task-detail").value = "";
  $("task-title").focus();
});
$("filter").addEventListener("change", renderTaskList);

// ================= 設定 =================
$("reset-btn").addEventListener("click", () => {
  if (!confirm("すべての課題とやることを削除します。よろしいですか？")) return;
  state = { tasks: [], todos: [] };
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
  renderTodos();
  renderDeadlines();
  renderProgress();
  renderCalendar();
  renderTaskList();
}
renderAll();