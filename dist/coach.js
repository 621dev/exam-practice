"use strict";

let practiceClock;

function stopClock() {
  if (!practiceClock) return;
  const { mode, index, question, started } = practiceClock;
  practiceClock = null;
  const delta = Math.max(0, Date.now() - started);
  if (!delta) return;
  const entry = mode === "study" ? question : (state.entries[index] ||= { answer: "" });
  entry.elapsed = (entry.elapsed || 0) + delta;
  if (mode === "study") saveStudy();
  else save();
}

function paintClock() {
  if (!practiceClock) return;
  const { mode, index, question, started } = practiceClock;
  const item = mode === "study" ? question : state.entries[index];
  byId(mode + "-time").textContent = "풀이 시간 " + duration((item?.elapsed || 0) + Math.max(0, Date.now() - started));
}

function watchQuestion(mode, enabled) {
  stopClock();
  const item = mode === "study" ? displayedStudy() : state.entries[state.index];
  const label = byId(mode + "-time");
  const toggle = byId(mode + "-pause");
  toggle.hidden = !enabled || Boolean(item?.grade || item?.status);
  toggle.textContent = item?.paused ? "재개" : "중지";
  toggle.setAttribute("aria-label", "풀이 시간 " + toggle.textContent);
  label.textContent = item?.elapsed != null || item?.paused ? "풀이 시간 " + duration(item.elapsed || 0) : "";
  if (toggle.hidden || item?.paused || document.hidden || byId("practice-page").hidden) return;
  practiceClock = { mode, index: state.index, question: item, started: Date.now() };
  paintClock();
}

for (const mode of ["topic", "study"]) {
  const toggle = document.getElementById(mode + "-pause");
  toggle.onclick = () => {
    if (toggle.hidden || state.mode !== mode) return;
    stopClock();
    const item = mode === "study" ? study.current : (state.entries[state.index] ||= {answer: ""});
    item.paused = !item.paused;
    if (mode === "study") saveStudy();
    else save();
    resumeClock();
  };
}

function resumeClock() {
  if (state.mode === "topic") watchQuestion("topic", visibleQuestions().includes(state.index));
  if (state.mode === "study") watchQuestion("study", !!study?.current && !busy && reviewIndex === null);
}

document.addEventListener?.("visibilitychange", () => document.hidden ? stopClock() : resumeClock());
setInterval(paintClock, 1000);

function mistakeFocus(row) {
  if (row.skipped || !row.input?.trim()) return "미작성 · 풀이의 첫 단계와 핵심 개념부터 확인하세요.";
  if (row.answer && sameOutputValues(row.input, row.answer) && row.input !== row.answer)
    return "표기 차이 · 값의 순서가 같습니다. 구분자와 줄바꿈을 확인하세요.";
  if (["SQL", "데이터베이스"].includes(row.topic)) return "SQL · 조건 적용 전후의 행과 집계 단위를 확인하세요.";
  if (["C", "Java", "Python", "프로그래밍"].includes(row.topic)) return "코드 추적 · 반복마다 변수 값을 적고 처음 예상과 달라진 지점을 찾으세요.";
  return "개념 구분 · 문제의 핵심 조건과 비슷한 용어의 차이를 적어 보세요.";
}

function coachAction(parent, label, task, content) {
  const button = element("button", label);
  const reply = element("p", "");
  reply.className = "ai-text";
  reply.setAttribute("role", "status");
  button.onclick = () => run(button, reply, async () => (await api("/api/ai", {task, content})).text);
  parent.append(button, reply);
}

function addDiagnosis(details, row) {
  details.append(element("p", mistakeFocus(row) + (row.elapsed != null ? " · " + duration(row.elapsed) : "")));
  if (row.answer) coachAction(details, "AI 원인 분석 (문제·답안 전송)", "diagnose",
    { ...variantSource(row), input: row.input?.slice(0, 1500), grade: row.grade });
}

function topicStats(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.topic || "기타";
    if (!groups.has(key)) groups.set(key, { topic:key, total:0, missed:0, timed:0, ms:0 });
    const group = groups.get(key);
    group.total++;
    if (row.grade !== "정답") group.missed++;
    if (Number.isFinite(row.elapsed) && row.elapsed > 0) {
      group.timed++;
      group.ms += row.elapsed;
    }
  }
  // Smooth sparse samples so a single mistake does not dominate repeated misses.
  const priority = g => g.missed / (g.total + 2);
  return [...groups.values()].sort((a,b) => priority(b) - priority(a) || b.missed - a.missed);
}

function planSummary(rows, rounds, today = dayKey()) {
  const days = (Date.parse(state.examDate) - Date.parse(today)) / 86400000;
  const remaining = Math.max(0, (state.goal || 10) - (state.daily?.[today] || 0));
  const topics = topicStats(rows);
  const scores = rounds.slice(-2).map(roundScore);
  const latest = rounds.length ? topicStats(roundRows(rounds.at(-1))) : [];
  const weak = latest.find(g => g.missed)?.topic || topics.find(g => g.missed)?.topic;
  const urgent = days >= 0 && days <= 7;
  const review = Math.min(rows.filter(isDue).length, Math.ceil(remaining * (urgent ? .7 : .4)));
  return { days: Number.isFinite(days) ? days : null, remaining, review, practice: remaining,
    topics, scores, weak, urgent };
}

function renderCoach(rows) {
  const plan = planSummary(rows, allRounds());
  const { days, remaining, review, practice, topics, scores, weak, urgent } = plan;
  const box = byId("coach-plan");
  box.replaceChildren();
  const phase = days === null ? "시험일을 설정하면 남은 기간에 맞춰 계획을 조정합니다."
    : days < 0 ? "시험일이 지났습니다. 다음 시험일을 설정하세요."
    : days === 0 ? "시험 당일에는 익숙한 개념과 실수만 가볍게 확인하세요."
    : urgent ? "마지막 주에는 오답을 먼저 복습하고 시간 제한을 두고 풀어 보세요."
    : "기초 개념과 취약 분야를 번갈아 연습하고 마지막 7일은 오답 복습에 집중하세요.";
  box.append(element("p", phase));
  box.append(element("strong", remaining ? "오늘 남은 연습 " + practice + "문제 · 별도 복습 추천 " + review + "문제" : "오늘 목표를 달성했습니다."));
  if (days > 0) {
    const goal = state.goal || 10;
    const early = Math.max(0, days - 7);
    const capacity = n => n * goal - (goal - remaining);
    const stages = [];
    if (early) stages.push("오늘부터 D-8까지 취약 분야 연습 " + capacity(early) + "문제");
    stages.push((early ? "D-7" : "오늘") + "부터 시험 전날까지 실전 연습 " + (early ? goal * 7 : capacity(days)) + "문제");
    box.append(element("p", stages.join(" · ")));
  }
  const last = scores.at(-1);
  let tip = "모의고사를 제출하면 최근 회차의 취약 분야를 우선 추천합니다.";
  if (scores.length) {
    const diff = last - scores[0];
    tip = "최근 모의고사 " + last + "점" + (scores.length > 1 ? " (직전 대비 " + (diff > 0 ? "+" : "") + diff + "점)" : "") +
      " · " + (last < 60 ? "기본 개념부터 다시 확인하세요." : diff < 0 ? "직전 회차와 비교해 감점 원인을 확인하세요." : "오답과 풀이 시간을 점검하세요.");
  }
  box.append(element("p", tip));
  if (weak) {
    box.append(element("p", "우선 학습 분야 · " + weak + " (최근 모의고사 우선)"));
    const button = element("button", weak + " 오답 복습");
    button.className = "primary";
    button.onclick = () => {
      byId("due-only").checked = false;
      byId("review-query").value = "";
      openLearning("review");
      byId("review-topic").value = weak;
      renderMistakes();
    };
    box.append(button);
  }
  const list = element("div", "");
  list.className = "coach-stats";
  for (const g of topics) {
    const average = g.timed ? "평균 " + duration(g.ms / g.timed) + " (" + g.timed + "문제)" : "시간 기록 없음";
    const card = element("div", "");
    card.append(element("strong", g.topic), element("div", "오답 " + g.missed + " / 총 " + g.total), element("small", average));
    list.append(card);
  }
  box.append(list);
  if (topics.length) coachAction(box, "AI 학습 계획 받기 (집계 통계 전송)", "plan", { ...plan, goal: state.goal || 10 });
}
