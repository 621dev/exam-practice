"use strict";

const byId = (id) => document.getElementById(id);
const storageKey = "exam-practice-v1";
let state = { index: 0, entries: {} };
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved?.entries) {
    if (Array.isArray(saved.generated)) questions.push(...saved.generated);
    if (questions[saved.index]) state = saved;
  }
} catch {
  // The quiz still works when browser storage is unavailable.
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Keep the current session usable without storage.
  }
}

function normalize(value) {
  return value.normalize("NFKC").trim().toLowerCase()
    .replace(/^dept\s+n\s+m\s*/i, "")
    .replace(/[~～,;|\\\[\]\s]+/g, " ").trim();
}

const statusNames = { correct: "정답", retry: "오답", manual: "직접 확인", reveal: "해설 확인" };

function render(focus = false) {
  const question = questions[state.index];
  const entry = state.entries[state.index] || {};
  const reviewed = Object.values(state.entries).filter((item) => item.status).length;
  byId("stats").textContent = `${reviewed} / ${questions.length}문제 확인`;
  byId("progress").max = questions.length;
  byId("progress").value = reviewed;
  byId("number").textContent = `문제 ${state.index + 1} / ${questions.length}`;
  byId("title").textContent = question.title;
  byId("prompt").textContent = question.prompt;
  byId("material").textContent = question.material || "";
  byId("material").hidden = !question.material;
  byId("hint").textContent = question.hint;
  if (focus) byId("concept").open = false;
  byId("answer").value = entry.answer || "";
  byId("answer").setCustomValidity("");
  byId("result").hidden = !entry.status;
  byId("verdict").textContent = statusNames[entry.status] || "";
  byId("solution").textContent = question.answer;
  byId("explanation").textContent = question.explain;
  byId("next").textContent = state.index === questions.length - 1 ? "마지막 문제" : "다음";
  byId("next").disabled = state.index === questions.length - 1;
  byId("list").replaceChildren(...questions.map((item, index) => {
    const row = document.createElement("li");
    const button = document.createElement("button");
    const title = document.createElement("span");
    const status = document.createElement("span");
    button.className = "jump";
    title.textContent = `${index + 1}. ${item.title.split(" · ")[0]}`;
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

function setStatus(status) {
  state.entries[state.index] = { answer: byId("answer").value, status };
  save();
  render();
}

byId("answer").addEventListener("input", (event) => {
  event.target.setCustomValidity("");
  const entry = state.entries[state.index] || {};
  state.entries[state.index] = { ...entry, answer: event.target.value };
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
  const accepted = [question.answer, ...(question.aliases || [])].map(normalize);
  setStatus(question.manual ? "manual" : accepted.includes(normalize(input.value)) ? "correct" : "retry");
});
byId("reveal").addEventListener("click", () => {
  if (!state.entries[state.index]?.status) setStatus("reveal");
});
byId("next").addEventListener("click", () => navigate(state.index + 1));
render();
