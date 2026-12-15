"use strict";

const paperType = byId("paper-type");
const defaultCounts = [4, 4, 3, 3, 6];
let preparing = false;
let stopRequested = false;
const countInputs = subjects.map((topic, i) => {
  const label = element("label", topic);
  const input = document.createElement("input");
  Object.assign(input, { type: "number", min: 0, max: 20, step: 1, value: state.paperCounts?.[i] ?? defaultCounts[i] });
  label.append(input);
  byId("paper-counts").append(label);
  return input;
});

function refreshPaper(message = "") {
  const ai = paperType.value === "ai";
  const count = state.draft?.paper.length || 0;
  byId("ai-paper").hidden = !ai;
  paperType.disabled = preparing;
  countInputs.forEach((input) => { input.disabled = Boolean(state.draft); });
  byId("paper-build").hidden = preparing || count === 20;
  byId("paper-build").textContent = state.draft ? "이어서 준비" : "시험지 준비";
  byId("paper-stop").hidden = !preparing;
  byId("paper-reset").hidden = preparing || !state.draft;
  byId("paper-status").textContent = `${count} / 20문항 검증 완료 · ${message || (count === 20 ? "응시 가능" : "준비 대기")}`;
  byId("exam-start").disabled = preparing || (ai && count !== 20);
}

function createPlan(counts) {
  const plan = counts.flatMap((count, i) => Array(count).fill(subjects[i]));
  for (let i = plan.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [plan[i], plan[j]] = [plan[j], plan[i]];
  }
  return plan;
}

byId("paper-build").onclick = async () => {
  if (preparing || (exam && !exam.submitted)) return;
  if (!state.draft) {
    const counts = countInputs.map((input) => input.valueAsNumber);
    if (counts.some((n) => !Number.isInteger(n) || n < 0) || counts.reduce((a,b) => a+b,0) !== 20) {
      return refreshPaper("0 이상의 정수로 합계 20문항을 입력하세요.");
    }
    state.paperCounts = counts;
    state.draft = { plan: createPlan(counts), paper: [] };
  }
  if (!save()) return refreshPaper("저장 공간을 확보한 뒤 다시 준비하세요.");
  preparing = true;
  stopRequested = false;
  const { plan, paper } = state.draft;
  let message = "";
  try {
    while (paper.length < 20 && !stopRequested) {
      const topic = plan[paper.length];
      refreshPaper(`${topic} 문항 생성 및 검증 중`);
      const question = await generateChecked("study", {
        topic, difficulty: "중상", format: "정보처리기사 실기 필답형. 정답이 명확하고 자동 채점할 수 있는 문항. 코드 실행 결과 또는 단답형.",
        previous: paper.map((item) => item.title.slice(0, 100))
      });
      paper.push({ ...question, topic });
      if (!save()) {
        message = "최근 문항을 저장하지 못해 준비를 중단했습니다. 백업 후 저장 공간을 확보하세요.";
        break;
      }
    }
    if (paper.length < 20) message = "중단됨";
  } catch (error) {
    message = error.message;
  } finally {
    preparing = false;
    refreshPaper(message);
  }
};
byId("paper-stop").onclick = () => { stopRequested = true; refreshPaper("현재 문항 검증 후 중단합니다."); };
byId("paper-reset").onclick = () => {
  if (preparing || !confirm("준비한 시험지를 삭제할까요?")) return;
  delete state.draft;
  save();
  refreshPaper();
};
paperType.onchange = () => refreshPaper();

function allRounds() {
  return [...(exam?.archive || []), ...(exam?.submitted ? [exam] : [])];
}

function startRound() {
  if (preparing || (exam && !exam.submitted)) return;
  const ai = paperType.value === "ai";
  if (ai && state.draft?.paper.length !== 20) return;
  const archive = allRounds().map(({ archive, ...round }) => round);
  const now = Date.now();
  const candidate = {
    archive, round: archive.length + 1, paper: ai ? state.draft.paper : null,
    index: 0, answers: Array(20).fill(""), flags: Array(20).fill(false), times: Array(20).fill(0),
    last: now, deadline: now + examDuration, submitted: false
  };
  if (!saveExam(candidate)) {
    byId("exam-storage").textContent = "시험을 저장할 공간이 부족해 시작하지 못했습니다. 준비한 시험지와 이전 회차를 유지했습니다.";
    return;
  }
  exam = candidate;
  if (ai) {
    delete state.draft;
    save();
  }
  renderExam();
  byId("exam-number").focus();
}

function trackTime() {
  if (!exam || exam.submitted) return;
  const now = Math.min(Date.now(), exam.deadline);
  exam.times ||= Array(20).fill(0);
  exam.times[exam.index] += Math.max(0, now - (exam.last || now));
  exam.last = now;
}

function duration(ms) {
  if (ms == null) return "시간 기록 없음";
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + "분 " + seconds % 60 + "초";
}

byId("exam-flag").onchange = (event) => {
  if (!exam || exam.submitted) return;
  (exam.flags ||= Array(20).fill(false))[exam.index] = event.target.checked;
  saveExam();
  renderExamNav();
};

function automaticScore(question, input) {
  if (!input.trim()) return 0;
  if (question.exact && input === question.answer) return 5;
  if (!question.exact && isCorrect(question, input)) return 5;
  const expected = outputValues(question.answer);
  const actual = outputValues(input);
  if (sameOutputValues(input, question.answer)) return 2.5;
  if (expected.length < 2 || actual.length > expected.length || !/[\d,\n]/.test(question.answer)) return 0;
  const correct = expected.filter((value, index) => value === actual[index]).length;
  return Math.round(10 * correct / expected.length) / 2;
}

function roundRows(round) {
  return (round.paper || mockQuestions).map((item, index) => {
    const input = round.answers[index];
    const topic = item.topic || ["C","Java","Python","C","Python","Java","SQL","SQL","SQL"][index] || "이론";
    const points = round.scores?.[index] ?? automaticScore(item, input);
    const grade = points === 5 ? "정답" : points > 0 ? "부분 정답" : "오답";
    return { ...item, elapsed: round.times?.[index], input, points, grade, topic, title: item.title || item.prompt, number: index + 1,
      source: "모의고사 " + (round.round || 1) + "회", recorded: round.finished || round.deadline };
  });
}
function roundScore(round) {
  return roundRows(round).reduce((sum, row) => sum + row.points, 0);
}
function roundLabel(round, index) {
  return `${index + 1}회 · ${round.paper ? "AI" : "기본"} · ${roundScore(round)}점`;
}
function renderAnalysis(round, rows) {
  const lines = [];
  for (const topic of subjects) {
    const items = rows.filter((item) => item.topic === topic);
    if (!items.length) continue;
    const right = items.filter((item) => item.points === 5).length;
    const spent = items.reduce((sum, item) => sum + (round.times?.[item.number - 1] || 0), 0);
    lines.push(`${topic} · 정답 ${right}/${items.length} (${Math.round(100 * right / items.length)}%)` +
      (round.times ? " · 평균 " + duration(spent / items.length) : ""));
  }
  const slow = rows.filter((row) => round.times?.[row.number - 1] > examDuration / 20);
  if (round.times) {
    const total = round.times.reduce((sum, time) => sum + time, 0);
    lines.unshift("총 소요 시간 " + duration(total) + " · 문항 평균 " + duration(total / rows.length));
  }
  if (slow.length) lines.push("7분 30초 초과  " + slow.map((item) => item.number + "번 " + item.topic).join(", "));
  lines.push("부분 점수는 답안 요소와 출력 형식으로 추정합니다. 아래에서 직접 수정할 수 있습니다.");
  byId("round-analysis").textContent = lines.join("\n");
}
function addScoreControl(details, round, index, item) {
  if (!item.input.trim()) {
    details.append(element("p", round.expired ? "제한 시간 종료 시 미작성" : "미작성으로 제출"));
    return;
  }
  if (item.points < 5) {
    const actual = normalize(item.input).split(" ");
    const expected = normalize(item.answer).split(" ");
    const index = expected.findIndex((value, i) => value !== actual[i]);
    let reason = "실제 출력의 공백과 구분자, 대소문자를 확인하세요.";
    if (index >= 0) reason = `${index + 1}번째 항목에서 차이가 납니다. 입력값은 ‘${actual[index] || "미작성"}’, 기대값은 ‘${expected[index]}’입니다.`;
    else if (actual.length > expected.length) reason = "모범 답안 뒤에 추가로 입력한 항목이 있습니다.";
    details.append(element("p", reason));
  }
  const label = element("label", "문항 점수");
  const select = document.createElement("select");
  select.append(new Option("자동 채점", ""), ...Array.from({length:11}, (_, i) => new Option(i/2 + "점", i/2)));
  select.value = round.scores?.[index] ?? "";
  select.onchange = () => {
    round.scores ||= {};
    if (select.value === "") delete round.scores[index];
    else round.scores[index] = Number(select.value);
    saveExam();
    const position = allRounds().indexOf(round);
    byId("round-select").options[position].textContent = roundLabel(round, position);
    renderExamResults(round);
    const reopened = byId("exam-results").children[index].firstElementChild;
    reopened.open = true;
    reopened.querySelector("select").focus();
  };
  label.append(select);
  details.append(label);
}
byId("round-select").onchange = (event) => renderExamResults(allRounds()[Number(event.target.value)]);

function dayKey(time = Date.now(), offset = 0) {
  const date = new Date(time);
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}
function markDaily(n) {
  state.daily ||= {};
  const day = dayKey();
  state.daily[day] = (state.daily[day] || 0) + n;
  save();
}
const intervals = [1,3,7,14];
function schedule(row) {
  const key = [row.source,row.number,row.recorded || 0].join("/");
  return { key, ...(state.reviews?.[key] || { step: 0, due: row.recorded ? dayKey(row.recorded,1) : dayKey() }) };
}
function isDue(row) {
  const entry = schedule(row);
  return row.grade !== "정답" && entry.step < intervals.length && entry.due <= dayKey();
}
function addReviewSchedule(details, row) {
  const { key, step, due } = schedule(row);
  const done = step >= intervals.length;
  details.append(element("p", done ? "반복 복습 완료" : `복습 ${step + 1}/4 · 예정일 ${due}`));
  if (!isDue(row)) return;
  const button = element("button","복습 완료");
  button.onclick = () => {
    state.reviews ||= {};
    state.reviews[key] = { step: step + 1, due: dayKey(Date.now(), intervals[step + 1] || 0) };
    save();
    renderMistakes();
  };
  details.append(button);
}

function renderGoals(rows) {
  renderWeek();
  renderCoach(rows);
  byId("test-date").value = state.examDate || "";
  byId("daily-goal").value = state.goal || 10;
  const days = (Date.parse(state.examDate) - Date.parse(dayKey())) / 86400000;
  const prefix = !state.examDate ? "" : days === 0 ? "D-Day · " : `D${days > 0 ? "-" : "+"}${Math.abs(days)} · `;
  byId("daily-progress").textContent = prefix + `오늘 ${state.daily?.[dayKey()] || 0} / ${state.goal || 10}문제`;
  byId("due-link").textContent = "오늘의 복습 " + rows.filter(isDue).length + "문제";
  const chart = byId("score-chart");
  chart.replaceChildren();
  if (!allRounds().length) chart.textContent = "모의고사를 제출하면 회차별 점수가 표시됩니다.";
  allRounds().forEach((round, index) => {
    const line = element("div", "");
    line.className = "breakdown";
    const bar = document.createElement("progress");
    bar.max = 100;
    bar.value = roundScore(round);
    bar.setAttribute("aria-label", roundLabel(round,index));
    line.append(element("span", `${index+1}회 · ${round.paper ? "AI" : "기본"}`), bar, element("strong", bar.value + "점"));
    chart.append(line);
  });
}
byId("goal-form").onsubmit = (event) => {
  event.preventDefault();
  state.examDate = byId("test-date").value;
  state.goal = byId("daily-goal").valueAsNumber;
  save();
  renderGoals(learningRows(study || stored(studyKey)));
};
byId("due-link").onclick = () => {
  byId("due-only").checked = true;
  byId("review-query").value = byId("review-grade").value = "";
  openLearning("review");
};

if (state.draft) paperType.value = "ai";
refreshPaper();
renderExam();
if (exam && !exam.submitted) showMode(true);
else if (state.mode === "study") showStudy();
else if (libraryModes.includes(state.mode)) openLearning(state.mode);
else showMode(state.mode === "mock");
setInterval(updateExamTime, 1000);
