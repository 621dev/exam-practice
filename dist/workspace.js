"use strict";

const libraryModes = ["dashboard", "review", "bank", "saved", "concepts"];
const practiceModes = ["topic", "study", "mock", ...libraryModes];

function selectPage(name) {
  stopClock();
  for (const mode of practiceModes) {
    byId(mode + "-page").hidden = mode !== name;
    byId(mode + "-mode").setAttribute("aria-pressed", mode === name);
  }
  state.mode = name;
  save();
}

function updateAppearance() {
  const size = state.codeSize ?? 15;
  const dark = Boolean(state.dark);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.style.setProperty("--code-size", size + "px");
  byId("code-size").textContent = size + "px";
  byId("code-smaller").disabled = size <= 12;
  byId("code-larger").disabled = size >= 26;
  byId("theme-switch").setAttribute("aria-pressed", dark);
  byId("theme-switch").textContent = dark ? "라이트 모드" : "다크 모드";
}

function setupAppearance() {
  updateAppearance();
  for (const [id, delta] of [["code-smaller", -1], ["code-larger", 1]]) {
    byId(id).onclick = () => {
      state.codeSize = Math.min(26, Math.max(12, (state.codeSize ?? 15) + delta));
      updateAppearance();
      save();
    };
  }
  byId("theme-switch").onclick = () => {
    state.dark = !state.dark;
    updateAppearance();
    save();
  };
}

const syntax = /(?<comment>\/\/.*|#(?!include).*|--\s.*)|(?<string>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(?<keyword>\b(?:int|double|float|char|long|void|return|if|else|for|while|break|continue|class|public|private|static|new|extends|super|this|boolean|def|in|and|or|not|is|as|from|import|select|where|group|by|order|having|join|left|right|on|distinct|union|all|insert|update|delete|case|when|then|end|null|true|false|none)\b)|(?<number>\b\d+(?:\.\d+)?\b)|(?<call>\b[A-Za-z_]\w*(?=\s*\())/gi;

function showMaterial(pre, text) {
  pre.hidden = !text;
  pre.textContent = text || "";
  pre.className = "";
  if (!text || !/(?:[;{}]|\b(?:select|class|def|print|for|while|printf|return|if|import)\b|\w+\s*=)/i.test(text)) return;
  pre.className = "source-code";
  const lines = text.split("\n").map((line) => {
    const row = document.createElement("span");
    row.className = "code-line";
    let position = 0;
    for (const match of line.matchAll(syntax)) {
      const token = document.createElement("span");
      token.className = "token-" + Object.keys(match.groups).find((key) => match.groups[key] !== undefined);
      token.textContent = match[0];
      row.append(line.slice(position, match.index), token);
      position = match.index + match[0].length;
    }
    row.append(line.slice(position));
    return row;
  });
  pre.replaceChildren(...lines);
}

function materialBlock(text) {
  const pre = document.createElement("pre");
  showMaterial(pre, text);
  return pre;
}

function itemKey(item) {
  return JSON.stringify([item.prompt || item.title, item.material || ""]);
}

function annotationTools(item, source, { inline = false } = {}) {
  const key = itemKey(item);
  const container = document.createElement("div");
  container.className = "annotations";
  const star = document.createElement("button");
  const toggle = document.createElement("button");
  star.type = toggle.type = "button";
  const note = document.createElement("textarea");
  note.hidden = !inline;
  note.placeholder = "풀이 팁이나 헷갈린 부분을 적어보세요. 자동 저장됩니다.";
  note.setAttribute("aria-label", "개인 메모");
  note.value = state.annotations?.[key]?.note || "";
  function refresh() {
    const record = state.annotations?.[key];
    star.textContent = record?.star ? "★ 즐겨찾기" : "☆ 즐겨찾기";
    star.setAttribute("aria-pressed", Boolean(record?.star));
    toggle.textContent = !note.hidden ? "메모 닫기" : record?.note ? "메모 보기" : "메모 추가";
    toggle.setAttribute("aria-expanded", !note.hidden);
  }
  function write(starred) {
    state.annotations ||= {};
    if (!starred && !note.value.trim()) delete state.annotations[key];
    else {
      const { title, prompt, material, hint, answer, explain, topic, aliases } = item;
      state.annotations[key] = {
        item: { title: title || prompt || source, prompt, material, hint, answer, explain, topic, aliases },
        source, star: starred, note: note.value, updated: Date.now()
      };
    }
    save();
    refresh();
  }
  star.onclick = () => {
    write(!state.annotations?.[key]?.star);
    if (state.mode === "saved") renderSaved();
  };
  toggle.onclick = () => {
    note.hidden = !note.hidden;
    refresh();
    if (!note.hidden) note.focus();
    else if (state.mode === "saved") renderSaved();
  };
  note.oninput = () => write(Boolean(state.annotations?.[key]?.star));
  refresh();
  if (inline) {
    const label = document.createElement("label");
    label.htmlFor = note.id = "study-note";
    label.textContent = "개인 메모";
    container.append(label, star, note);
  } else container.append(star, toggle, note);
  return container;
}

function practiceButton(item) {
  const button = element("button", "주제별 연습에서 풀기");
  button.onclick = () => {
    let index = questions.findIndex((question) => itemKey(question) === itemKey(item));
    if (index < 0) {
      const { title, prompt, material, answer, explain, hint, aliases, verified } = item;
      addGeneratedQuestion({ title: title || prompt, prompt, material, answer, explain: explain || "",
        aliases, verified, hint: hint || "등록된 힌트가 없습니다.", manual: true, topic: questionTopic(item) });
      index = questions.length - 1;
    }
    topicFilter.value = state.topic = "전체";
    showMode(false);
    navigate(index);
  };
  return button;
}

function renderSaved() {
  const query = byId("saved-search").value.trim().toLowerCase();
  const filter = byId("saved-filter").value;
  const entries = Object.values(state.annotations || {}).filter(({ item, star, note }) =>
    (filter !== "star" || star) && (filter !== "note" || note.trim()) &&
    [item.title, item.prompt, item.material, note].join(" ").toLowerCase().includes(query)
  ).sort((a, b) => b.updated - a.updated);
  byId("saved-count").textContent = entries.length ? entries.length + "개" : "표시할 항목이 없습니다. 문제에서 즐겨찾기를 누르거나 메모를 작성하세요.";
  byId("saved-items").replaceChildren(...entries.map(({item, source, star, note}) => {
    const details = document.createElement("details");
    details.append(element("summary", (star ? "★ " : "") + item.title + " · " + source));
    if (item.prompt && item.prompt !== item.title) details.append(element("p", item.prompt));
    if (item.material) details.append(materialBlock(item.material));
    const preview = element("p", note);
    preview.className = "ai-text";
    const tools = annotationTools(item, source);
    tools.addEventListener("input", (event) => { preview.textContent = event.target.value; });
    details.append(preview, tools);
    if (item.prompt && item.answer) details.append(practiceButton(item));
    return details;
  }));
}

function renderConcepts(reset = false) {
  const session = study || stored(studyKey);
  const groups = new Map();
  const records = [...questions, ...(session?.history || []), ...imported];
  for (const item of records) {
    if (!item.title || !(item.hint || item.explain)) continue;
    const topic = item.topic || questionTopic(item);
    const key = topic + "/" + item.title.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, {topic, item, related:[]});
    groups.get(key).related.push(item);
  }
  const filter = byId("concepts-filter");
  const categories = new Set([...groups.values()].map((group) => group.topic));
  if (reset) filter.replaceChildren(new Option("전체", ""), ...Array.from(categories, (name) => new Option(name, name)));
  const search = byId("concepts-search").value.trim().toLowerCase();
  const matches = [...groups.values()].filter(({topic, related}) =>
    (!filter.value || filter.value === topic) && related.some((item) =>
      [item.title, item.hint, item.explain, topic].join(" ").toLowerCase().includes(search)));
  byId("concepts-count").textContent = matches.length + "개 개념";
  byId("concepts-items").replaceChildren(...matches.map(({topic, item, related}) => {
    const details = document.createElement("details");
    details.append(element("summary", topic + " · " + item.title));
    if (item.hint) details.append(element("p", item.hint));
    for (const question of related) {
      if (question.explain) details.append(element("p", question.explain));
      if (question.prompt && question.answer) {
        const button = practiceButton(question);
        if (question.number) button.textContent = question.number + "번 다시 풀기";
        details.append(button);
      }
    }
    details.append(annotationTools(item, "개념정리"));
    return details;
  }));
}

function renderWeek() {
  renderCalendar();
  const today = Date.now();
  const days = Array.from({length:7}, (_, i) => dayKey(today, i - 6));
  const max = Math.max(1, ...days.map((day) => state.daily?.[day] || 0));
  byId("goal-progress").max = state.goal || 10;
  byId("goal-progress").value = state.daily?.[dayKey(today)] || 0;
  byId("week-chart").replaceChildren(...days.map((day, index) => {
    const count = state.daily?.[day] || 0;
    const column = element("div", "");
    const bar = element("div", "");
    bar.className = "day-bar";
    bar.style.height = Math.max(2, 78 * count / max) + "px";
    column.setAttribute("aria-label", day + " " + count + "문제");
    column.append(element("strong", count), bar, element("span", index === 6 ? "오늘" : day.slice(5).replace("-", "/")));
    return column;
  }));
}

function renderCalendar(offset = 0, today = new Date()) {
  const year = today.getFullYear();
  const month = today.getMonth() + offset;
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0).getDate();
  const goal = state.goal || 10;
  const count = key => Number(state.daily?.[key]) || 0;
  const current = dayKey(today);
  let streak = 0;
  // An unfinished day does not break yesterday's streak.
  const start = count(current) > 0 ? 0 : -1;
  while (count(dayKey(today, start - streak)) > 0) streak++;

  byId("month-title").textContent = first.getFullYear() + "년 " + (first.getMonth() + 1) + "월 학습";
  byId("month-prev").onclick = () => renderCalendar(offset - 1, today);
  byId("month-next").onclick = () => renderCalendar(offset + 1, today);
  byId("month-now").onclick = () => renderCalendar(0, today);
  byId("month-next").disabled = byId("month-now").disabled = offset === 0;
  const cells = Array.from("일월화수목금토", day => element("strong", day));
  let total = 0, active = 0, reached = 0;
  for (let i = 1; i <= last; i++) {
    const key = dayKey(first, i - 1);
    const n = count(key);
    total += n;
    if (n > 0) active++;
    if (n >= goal) reached++;
    const cell = element("div", String(i));
    if (i === 1) cell.style.gridColumnStart = first.getDay() + 1;
    if (key === current) cell.setAttribute("aria-current", "date");
    cell.className = n >= goal ? "reached" : n ? "active-day" : "";
    cell.append(element("small", n ? n + "문제" : key > current ? "" : "–"));
    cells.push(cell);
  }
  byId("month-grid").replaceChildren(...cells);
  byId("month-summary").textContent = `총 ${total}문제 · 학습 ${active}일 · 목표 달성 ${reached}일`;
  byId("month-guide").textContent = `현재 ${streak}일 연속 학습 · 진한 배경은 현재 하루 목표(${goal}문제)를 달성한 날입니다.`;
}
