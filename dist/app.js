"use strict";

const byId = (id) => document.getElementById(id);
const storageKey = "exam-practice-v1";
let state = { index: 0, entries: {} };
try {
  const saved = JSON.parse(learningStorage.getItem(storageKey));
  if (saved?.entries) {
    if (Array.isArray(saved.generated)) questions.push(...saved.generated);
    if (questions[saved.index]) state = saved;
  }
} catch {
  // The quiz still works when browser storage is unavailable.
}

function save() {
  try {
    learningStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    byId("storage-warning").hidden = false;
    return false;
  }
}

function normalize(value) {
  return value.normalize("NFKC").trim().toLowerCase()
    .replace(/^dept\s+n\s+m\s*/i, "")
    .replace(/[~～,;|\\\[\]\s]+/g, " ").trim();
}

const statusNames = { correct: "정답", partial: "부분 정답", retry: "오답", manual: "직접 확인", reveal: "해설 확인" };
const topics = ["전체", "프로그래밍", "데이터베이스", "네트워크", "소프트웨어 테스트", "운영체제", "정보보안", "기타"];
const topicFilter = byId("topic-filter");
topicFilter.replaceChildren(...topics.map((topic) => new Option(topic, topic)));
topicFilter.value = topics.includes(state.topic) ? state.topic : "전체";

function questionTopic(item) {
  if (topics.includes(item.topic)) return item.topic;
  const subject = item.title.split(" · ")[0];
  if (["C 언어", "Java", "Python"].includes(subject)) return "프로그래밍";
  if (subject === "SQL") return "데이터베이스";
  return topics.includes(subject) ? subject : "기타";
}

function visibleQuestions() {
  return questions.map((_, index) => index).filter((index) => topicFilter.value === "전체" || questionTopic(questions[index]) === topicFilter.value);
}

function isCorrect(question, value) {
  return [question.answer, ...(question.aliases || [])].some((answer) => normalize(answer) === normalize(value));
}

function outputValues(text) {
  return text.toLowerCase().match(/[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?|[\p{L}_]+|[^\s,;:'"()\[\]]/gu) || [];
}

function sameOutputValues(input, expected) {
  const values = outputValues(expected);
  const actual = outputValues(input);
  return values.length > 0 && values.length === actual.length && values.every((value, i) => value === actual[i]);
}

function render(focus = false, editing = false) {
  const visible = visibleQuestions();
  const position = visible.indexOf(state.index);
  const hasQuestions = position !== -1;
  if (state.mode === "topic") watchQuestion("topic", hasQuestions);
  const reviewed = visible.filter((index) => state.entries[index]?.status).length;
  byId("stats").textContent = `${reviewed} / ${visible.length}문제 확인`;
  byId("progress").max = visible.length || 1;
  byId("progress").value = reviewed;
  byId("list").hidden = !hasQuestions;
  byId("number").hidden = !hasQuestions;
  byId("form").hidden = !hasQuestions;
  if (!hasQuestions) {
    byId("topic-tools").replaceChildren();
    byId("title").textContent = "이 주제에 등록된 문제가 없습니다.";
    for (const id of ["prompt", "material", "concept", "result"]) byId(id).hidden = true;
    return;
  }
  const question = questions[state.index];
  const entry = state.entries[state.index] || {};
  byId("number").textContent = `문제 ${position + 1} / ${visible.length}` +
    (question.verified ? " · AI 검증 완료" : "") + (question.originLabel ? " · " + question.originLabel + " 변형" : "");
  byId("prompt").hidden = false;
  byId("concept").hidden = false;
  byId("title").textContent = question.title;
  byId("prompt").textContent = question.prompt;
  showMaterial(byId("material"), question.material);
  if (!editing) byId("topic-tools").replaceChildren(annotationTools(question, "주제별 연습"));
  byId("hint").textContent = question.hint;
  if (focus) byId("concept").open = false;
  if (!editing) byId("answer").value = entry.answer || "";
  byId("answer").setCustomValidity("");
  byId("result").hidden = !entry.status;
  byId("self-grade").hidden = !question.manual || !entry.answer?.trim() || !entry.status;
  byId("verdict").textContent = statusNames[entry.status] || "";
  byId("solution").textContent = question.answer;
  byId("explanation").textContent = question.explain;
  byId("next").disabled = position === visible.length - 1;
  byId("next").textContent = byId("next").disabled ? "마지막 문제" : "다음";
  byId("list").replaceChildren(...visible.map((index, positionInList) => {
    const row = document.createElement("li");
    const button = document.createElement("button");
    const title = document.createElement("span");
    const status = document.createElement("span");
    button.className = "jump";
    title.textContent = `${positionInList + 1}. ${questions[index].title}`;
    status.textContent = statusNames[state.entries[index]?.status] || "";
    if (index === state.index) button.setAttribute("aria-current", "step");
    button.append(title, status);
    button.addEventListener("click", () => navigate(index));
    row.append(button);
    return row;
  }));
  if (focus) byId("title").focus();
}

function navigate(index) {
  if (!questions[index]) return;
  state.index = index;
  byId("ai-message").textContent = "";
  save();
  render(true);
}

function addGeneratedQuestion(question) {
  questions.push(question);
  (state.generated ||= []).push(question);
  save();
  render();
}

topicFilter.addEventListener("change", () => {
  state.topic = topicFilter.value;
  const visible = visibleQuestions();
  state.index = visible[0] ?? state.index;
  byId("ai-message").textContent = "";
  if (state.topic !== "전체") byId("ai-topic").value = state.topic;
  save();
  render(true);
});

function setStatus(status) {
  stopClock();
  const entry = state.entries[state.index];
  const counted = entry?.counted ?? Boolean(entry?.status && entry.status !== "reveal");
  if (status !== "reveal" && !counted) markDaily(1);
  state.entries[state.index] = { elapsed: entry?.elapsed, answer: byId("answer").value, status, recorded: Date.now(), counted: counted || status !== "reveal" };
  save();
  render();
}

byId("answer").addEventListener("input", (event) => {
  event.target.setCustomValidity("");
  const entry = state.entries[state.index] || {};
  state.entries[state.index] = {
    elapsed: entry.elapsed, answer: event.target.value,
    counted: entry.counted ?? Boolean(entry.status && entry.status !== "reveal")
  };
  if (entry.status) render(false, true);
  byId("ai-message").textContent = "";
  save();
});
byId("form").addEventListener("submit", (event) => {
  event.preventDefault();
  const question = questions[state.index];
  const input = byId("answer");
  if (!input.value.trim()) {
    input.setCustomValidity("답안을 입력해 주세요.");
    input.reportValidity();
    return;
  }
  if (question.manual) setStatus(input.value === question.answer ? "correct" : "manual");
  else setStatus(isCorrect(question, input.value) ? "correct" : "retry");
});
for (const grade of ["correct", "partial", "retry"]) {
  byId("self-" + grade).onclick = () => setStatus(grade);
}
byId("reveal").addEventListener("click", () => {
  if (!state.entries[state.index]?.status) setStatus("reveal");
});
byId("next").addEventListener("click", () => {
  const visible = visibleQuestions();
  navigate(visible[visible.indexOf(state.index) + 1]);
});
setupAppearance();
// rounds.js restores the active page once all scripts have loaded.
