"use strict";

const subjects = ["C", "Java", "Python", "SQL", "이론"];
const importKey = "exam-practice-import-v1";
const ruleSpecs = {
  window: ["분야별 평가 문항 수", 5, 1],
  up: ["상승 기준 (%)", 80, 1, 100],
  down: ["하락 기준 (%)", 35, 0, 99],
  partial: ["부분 정답 배점", 0.5, 0, 1, 0.01],
  theory: ["이론 출제 비율 (%)", 40, 0, 100],
  retry: ["AI 오답 복습 확률 (%)", 30, 0, 100],
  notes: ["노트 정리 주기", 5, 1]
};
const defaults = Object.fromEntries(Object.entries(ruleSpecs).map(([key, spec]) => [key, spec[1]]));
function stored(key) {
  try { return JSON.parse(learningStorage.getItem(key)); } catch { return null; }
}
let imported = stored(importKey) || [];
let rules = { ...defaults, fixed: {}, ...stored("exam-practice-difficulty-v1")?.rules };

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function loadRuleFields() {
  byId("preload-study").checked = Boolean(rules.preload);
  byId("rule-fields").replaceChildren(...Object.entries(ruleSpecs).map(([key, [label, , min, max, step]]) => {
    const wrapper = element("label", label);
    const input = document.createElement("input");
    Object.assign(input, { type: "number", id: "rule-" + key, min, max: max ?? Number.MAX_SAFE_INTEGER, step: step || 1, required: true, value: rules[key] });
    wrapper.append(input);
    return wrapper;
  }));
  byId("level-fields").replaceChildren(...subjects.map((topic) => {
    const label = element("label", topic);
    const select = document.createElement("select");
    select.id = "fixed-" + topic;
    select.append(new Option("자동", ""), ...stages.map((name, index) => new Option(name, index)));
    select.value = rules.fixed[topic] ?? "";
    label.append(select);
    return label;
  }));
}

function readRuleFields() {
  const next = { fixed: {}, preload: byId("preload-study").checked };
  for (const key of Object.keys(ruleSpecs)) next[key] = byId("rule-" + key).valueAsNumber;
  for (const topic of subjects) {
    const value = byId("fixed-" + topic).value;
    if (value !== "") next.fixed[topic] = Number(value);
  }
  return next;
}

function learningRows(session) {
  const rows = (session?.history || []).filter((item) => grades.includes(item.grade)).map((item) => ({ ...item, source: "맞춤" }));
  for (const [index, entry] of Object.entries(state.entries)) {
    const item = questions[index];
    if (!item || !["correct", "partial", "retry"].includes(entry.status)) continue;
    rows.push({ ...item, number: Number(index) + 1, topic: questionTopic(item), source: "주제별", elapsed: entry.elapsed, input: entry.answer, grade: statusNames[entry.status], recorded: entry.recorded });
  }
  for (const round of allRounds()) rows.push(...roundRows(round));
  const existing = new Set(rows.filter((row) => row.source === "맞춤").map((row) => row.number));
  return rows.concat(imported.filter((row) => !existing.has(row.number)));
}

function dashboard(rows, session) {
  renderGoals(rows);
  const counts = grades.map((grade) => rows.filter((row) => row.grade === grade).length);
  const metrics = [["문항별 기록", rows.length], ...grades.map((grade, index) => [grade, counts[index]])];
  if (session) metrics.push(["맞춤 누적 채점", session.counts.reduce((a, b) => a + b, 0)]);
  byId("metrics").replaceChildren(...metrics.map(([name, count]) => {
    const card = element("div", name);
    card.className = "card";
    card.append(element("strong", count + "문제"));
    return card;
  }));
  const breakdown = byId("breakdown");
  breakdown.replaceChildren();
  if (!rows.length) breakdown.textContent = "문제를 채점하면 분야별 기록이 표시됩니다.";
  for (const topic of new Set(rows.map((row) => row.topic))) {
    const items = rows.filter((row) => row.topic === topic);
    const right = items.filter((row) => row.grade === "정답").length;
    const line = element("div", "");
    line.className = "breakdown";
    const bar = document.createElement("progress");
    bar.max = items.length;
    bar.value = right;
    bar.setAttribute("aria-label", topic + " 정답률");
    line.append(element("strong", topic), bar, element("span", Math.round(right / items.length * 100) + "% · " + right + "/" + items.length));
    breakdown.append(line);
  }
  const weak = new Map();
  for (const item of rows.filter((row) => row.grade !== "정답")) weak.set(item.title, (weak.get(item.title) || 0) + 1);
  byId("weak-topics").textContent = [...weak].sort((a,b) => b[1]-a[1]).slice(0,5).map(([name,count]) => name + " · " + count + "회").join("\n") || "아직 복습할 기록이 없습니다.";
  byId("level-history").textContent = subjects.map((topic) => {
    const history = (session?.history || []).filter((item) => item.topic === topic).map((item) => item.level);
    const current = stages[rules.fixed[topic] ?? session?.levels[topic]];
    if (current) history.push(current);
    return topic + "  " + (history.filter((value,index) => value !== history[index-1]).join(" → ") || "기록 없음");
  }).join("\n");
}

function renderMistakes() {
  const topic = byId("review-topic").value;
  const grade = byId("review-grade").value;
  const query = byId("review-query").value.trim().toLowerCase();
  const items = learningRows(study || stored(studyKey)).filter((row) =>
    (!byId("due-only").checked || isDue(row)) &&
    row.grade !== "정답" && (!topic || topic === row.topic) && (!grade || grade === row.grade) &&
    [row.title,row.input,row.prompt,row.answer,row.explain].join(" ").toLowerCase().includes(query));
  byId("review-count").textContent = "복습할 문제 " + items.length + "개";
  byId("mistakes").replaceChildren(...items.map((row) => {
    const details = document.createElement("details");
    details.append(element("summary", [row.source + " " + row.number + "번", row.topic, row.grade, row.title].join(" · ")));
    addReviewSchedule(details, row);
    addDiagnosis(details, row);
    if (row.prompt && row.prompt !== row.title) details.append(element("p", row.prompt));
    if (row.material) details.append(materialBlock(row.material));
    details.append(annotationTools(row, row.source + " " + row.number + "번"));
    for (const text of ["내 답안  " + (row.input || "미작성"),
      "정답  " + (row.answer || "기록 없음"), row.reason, row.explain]) {
      if (text) details.append(element("p", text));
    }
    const retry = element("button", "AI 변형 문제 풀기");
    const message = element("p", "");
    message.setAttribute("role", "status");
    retry.onclick = () => run(retry, message, async () => {
      const question = await generateChecked("generate", {
        topic: row.topic, difficulty: row.level || "보통", variant: { ...variantSource(row), focus: mistakeFocus(row) }
      });
      const topic = topics.includes(row.topic) ? row.topic : questionTopic(row);
      addGeneratedQuestion({ ...question, topic, originLabel: row.source + " " + row.number + "번" });
      topicFilter.value = state.topic = "전체";
      showMode(false);
      navigate(questions.length - 1);
      return "주제별 연습에 변형 문제를 추가했습니다.";
    });
    details.append(retry, message);
    return details;
  }));
}

function openLearning(name) {
  selectPage(name);
  if (name === "saved") return renderSaved();
  if (name === "concepts") return renderConcepts(true);
  if (name === "bank") return openBank();
  const session = study || stored(studyKey);
  const rows = learningRows(session);
  if (name === "dashboard") return dashboard(rows, session);
  const topics = new Set(rows.filter((row) => row.grade !== "정답").map((row) => row.topic));
  byId("review-topic").replaceChildren(new Option("전체", ""), ...Array.from(topics, (topic) => new Option(topic, topic)));
  renderMistakes();
}

function parseMarkdown(text) {
  const rows = [];
  let header = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.includes("|")) continue;
    const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((value) => value.trim().replaceAll("**",""));
    if (cells.includes("결과") && cells.includes("번호")) { header = cells; continue; }
    const cell = (key) => cells[header.indexOf(key)] || "";
    const number = Number(cell("번호").replace(/번$/, ""));
    const grade = cell("결과");
    if (Number.isSafeInteger(number) && number > 0 && grades.includes(grade) && cell("분야") && cell("개념")) {
      rows.push({ number, grade, source: "가져옴", topic: cell("분야"), title: cell("개념"), prompt: cell("문제"), input: cell("내 답안"), answer: cell("정답"), explain: cell("해설") });
    }
  }
  return rows;
}

function backupKeys() { return [storageKey, studyKey, examKey, intervalKey, importKey]; }
function snapshot() {
  return {
    [storageKey]: state, [studyKey]: study || stored(studyKey), [examKey]: exam,
    [intervalKey]: stored(intervalKey), [importKey]: imported
  };
}

function restore(data) {
  const practice = data?.[storageKey];
  const session = data?.[studyKey];
  const attempt = data?.[examKey];
  const config = data?.[intervalKey];
  const validQuestion = (item) => item && ["title", "prompt", "answer", "explain"].every((key) => typeof item[key] === "string");
  const validGrade = (item) => item && grades.includes(item.grade) && typeof item.title === "string" && typeof item.topic === "string";
  const invalid = () => { throw new Error("학습 백업 파일의 항목을 확인하세요."); };
  if (practice?.codeSize != null && (!Number.isInteger(practice.codeSize) || practice.codeSize < 12 || practice.codeSize > 26)) invalid();
  if (practice?.annotations && (!dictionary(practice.annotations) || Object.values(practice.annotations).some((record) =>
    !dictionary(record?.item) || typeof record.item.title !== "string" || typeof record.note !== "string" ||
    typeof record.star !== "boolean" || typeof record.source !== "string"))) invalid();
  const dictionary = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const nonnegative = (value) => Number.isSafeInteger(value) && value >= 0;
  const validLevel = (value) => nonnegative(value) && value < stages.length;
  const validIndex = (key, length) => nonnegative(Number(key)) && String(Number(key)) === key && Number(key) < length;
  const count = questions.length - (state.generated?.length || 0) + (practice?.generated?.length || 0);
  if (!dictionary(practice?.entries) || Object.entries(practice.entries).some(([key, entry]) =>
    !validIndex(key, count) || typeof entry?.answer !== "string" ||
    (entry.status != null && !Object.hasOwn(statusNames, entry.status)))) invalid();
  if (practice.daily && (!dictionary(practice.daily) || !Object.values(practice.daily).every(nonnegative))) invalid();
  if (practice.reviews && (!dictionary(practice.reviews) || Object.values(practice.reviews).some((review) =>
    !nonnegative(review?.step) || review.step > 4 || !Number.isFinite(Date.parse(review.due))))) invalid();
  if (session != null && (!dictionary(session) || !nonnegative(session.start) || !dictionary(session.weak) ||
      !Array.isArray(session.counts) || session.counts.length !== 3 || !session.counts.every(nonnegative) ||
      !subjects.every((topic) => validLevel(session.levels?.[topic])) || !Array.isArray(session.history) ||
      session.history.some((item) => !subjects.includes(item?.topic) || ![...grades, "채점 제외"].includes(item.grade)))) invalid();
  const validPaper = (paper) => Array.isArray(paper) && paper.every((item) => validQuestion(item) && subjects.includes(item.topic));
  const validRound = (round) => round && Array.isArray(round.answers) && round.answers.length === 20 &&
    round.answers.every((answer) => typeof answer === "string") && Number.isFinite(round.deadline) &&
    Number.isInteger(round.index) && mockQuestions[round.index] &&
    (!round.paper || (validPaper(round.paper) && round.paper.length === 20)) &&
    (!round.times || (Array.isArray(round.times) && round.times.length === 20 && round.times.every(Number.isFinite))) &&
    typeof round.submitted === "boolean" &&
    (!round.flags || (Array.isArray(round.flags) && round.flags.length === 20 && round.flags.every((flag) => typeof flag === "boolean"))) &&
    (!round.scores || (dictionary(round.scores) && Object.entries(round.scores).every(([key, score]) =>
      validIndex(key, 20) && Number.isFinite(score) && score >= 0 && score <= 5 && Number.isInteger(score * 2))));
  if (practice?.draft && (!Array.isArray(practice.draft.plan) || practice.draft.plan.length !== 20 ||
      !practice.draft.plan.every((topic) => subjects.includes(topic)) ||
      !validPaper(practice.draft.paper) || practice.draft.paper.length > 20)) invalid();
  if (attempt?.archive && (!Array.isArray(attempt.archive) || !attempt.archive.every((item) => validRound(item) && item.submitted && !item.archive))) invalid();
  if (!backupKeys().every((key) => Object.hasOwn(data || {}, key))) invalid();
  if (config != null && (!Number.isSafeInteger(config.interval) || config.interval < 1 ||
      !nonnegative(config.start) || config.start > gradedRecords(session).length)) invalid();
  if (config?.rules) {
    if (!dictionary(config.rules.fixed) || !Object.entries(config.rules.fixed).every(([name, level]) => subjects.includes(name) && validLevel(level)) || config.rules.down >= config.rules.up) invalid();
    for (const [key, [, , min, max, step]] of Object.entries(ruleSpecs)) {
      const value = config.rules[key];
      if (!Number.isFinite(value) || value < min || value > (max ?? Number.MAX_SAFE_INTEGER) || (!step && !Number.isInteger(value))) invalid();
    }
  }
  if (!practice?.entries || !Number.isInteger(practice.index) || practice.index < 0 ||
      practice.index >= questions.length - (state.generated?.length || 0) + (practice.generated?.length || 0) ||
      (practice.generated && (!Array.isArray(practice.generated) || !practice.generated.every(validQuestion))) ||
      (session && (!Array.isArray(session.history) || !session.history.every(validQuestion) || !session.levels || !Array.isArray(session.counts) || (session.current && !validQuestion(session.current)))) ||
      (attempt && !validRound(attempt)) ||
      (data[importKey] && (!Array.isArray(data[importKey]) || !data[importKey].every(validGrade)))) invalid();
  if (!confirm("현재 학습 기록과 설정을 백업 내용으로 교체할까요?")) return;
  if (databaseMode) return learningStorage.restore(data);
  const changes = backupKeys().map((key) => ({
    key, before: learningStorage.getItem(key), after: data[key] == null ? null : JSON.stringify(data[key])
  }));
  const growth = (change) => (change.after?.length || 0) - (change.before?.length || 0);
  changes.sort((a, b) => growth(a) - growth(b));
  function write(key, value) {
    if (value === null) learningStorage.removeItem(key);
    else learningStorage.setItem(key, value);
  }
  const applied = [];
  try {
    for (const change of changes) {
      write(change.key, change.after);
      applied.push(change);
    }
  } catch (error) {
    for (const change of applied.reverse()) write(change.key, change.before);
    throw error;
  }
  location.reload();
}

byId("export-data").onclick = () => {
  const content = JSON.stringify({ version: 1, data: snapshot() }, null, 2);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], {type:"application/json"}));
  link.download = "exam-practice-" + new Date().toISOString().slice(0,10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
const picker = byId("data-file");
byId("local-save").onclick = (event) => {
  if (!confirm("현재 기록으로 이 PC의 학습 백업을 갱신할까요?")) return;
  run(event.currentTarget, byId("data-status"), async () => {
    await api("/api/backup", { version: 1, data: snapshot() });
    return "프로젝트의 .local/learning-backup.json에 저장했습니다.";
  });
};
byId("local-restore").onclick = (event) => {
  run(event.currentTarget, byId("data-status"), async () => {
    const backup = await api("/api/backup", { action: "read" });
    await restore(backup.data);
    return "";
  });
};
for (const [id, ext] of [["import-md",".md"],["restore-data",".json"]]) {
  byId(id).onclick = () => { picker.value = ""; picker.accept = ext; picker.click(); };
}
picker.onchange = async () => {
  const file = picker.files[0];
  if (!file) return;
  const status = byId("data-status");
  try {
    const text = await file.text();
    if (picker.accept === ".json") {
      const backup = JSON.parse(text);
      if (backup.version !== 1) throw new Error("지원하지 않는 백업 버전입니다.");
      return await restore(backup.data);
    }
    const rows = parseMarkdown(text);
    if (!rows.length) throw new Error("가져올 문항이 없습니다. Markdown 표의 열 이름을 확인하세요.");
    const unique = new Map(imported.map((item) => [item.number,item]));
    for (const item of rows) if (!unique.has(item.number)) unique.set(item.number,item);
    const added = unique.size - imported.length;
    learningStorage.setItem(importKey, JSON.stringify([...unique.values()]));
    imported = [...unique.values()];
    status.textContent = added + "문항을 가져왔습니다.";
    if (["review","dashboard"].includes(state.mode)) openLearning(state.mode);
  } catch (error) { status.textContent = error.message; }
};
for (const mode of ["review","dashboard","saved","concepts"]) byId(mode + "-mode").onclick = () => openLearning(mode);
for (const id of ["saved-filter","saved-search"]) byId(id).oninput = renderSaved;
for (const id of ["concepts-filter","concepts-search"]) byId(id).oninput = () => renderConcepts();
for (const id of ["review-topic","review-grade","review-query","due-only"]) byId(id).oninput = renderMistakes;
