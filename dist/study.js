"use strict";

const studyKey = "exam-practice-study-v1";
const stages = ["하", "중하", "중", "중상", "상"];
const grades = ["정답", "오답"];
const rotation = ["C", "이론", "Java", "Python", "이론", "SQL", "이론", "C", "Java", "이론", "Python", "이론", "SQL", "C", "이론", "Java", "이론", "Python", "SQL", "이론"];
const starters = [
  {
    title: "반복 종료 조건", prompt: "다음 C 코드의 실행 결과를 쓰시오.", exact: true,
    material: 'int i, s = 0;\nfor (i = 1; i < 6; i += 2) {\n    s += i;\n}\nprintf("%d:%d", i, s);',
    hint: "for문은 본문 실행 후 증감식을 수행하고 조건을 다시 검사합니다.",
    answer: "7:9", explain: "1, 3, 5를 누적합니다. 마지막 증감 후 i가 7이 되어 반복이 끝납니다. printf의 구분자도 확인하세요.",
    trace: [["초기화", "i=1, s=0"], ["1회", "s=1, i=3"], ["2회", "s=4, i=5"], ["3회", "s=9, i=7"], ["조건 검사", "7 < 6은 거짓"]]
  },
  {
    title: "OSI 계층 순서", prompt: "다음 OSI 계층을 하위 계층부터 순서대로 보기 기호로 쓰시오.",
    material: "ㄱ. 전송 계층   ㄴ. 물리 계층\nㄷ. 네트워크 계층   ㄹ. 데이터 링크 계층",
    hint: "OSI는 통신 기능을 7계층으로 구분합니다. 각 계층이 다루는 데이터 단위를 떠올려 보세요.",
    answer: "ㄴ ㄹ ㄷ ㄱ", explain: "비트, 프레임, 패킷, 전송 계층의 세그먼트 순으로 올라갑니다.",
    trace: [["1계층", "ㄴ 물리"], ["2계층", "ㄹ 데이터 링크"], ["3계층", "ㄷ 네트워크"], ["4계층", "ㄱ 전송"]]
  },
  {
    title: "생성자와 오버라이딩", prompt: "다음 Java 프로그램의 실행 결과를 쓰시오.", exact: true,
    material: 'class A {\n    A() { show(); }\n    void show() { System.out.print("A"); }\n}\nclass B extends A {\n    int n = 4;\n    void show() { System.out.print(n); }\n    public static void main(String[] args) {\n        B b = new B();\n        b.show();\n    }\n}',
    hint: "객체의 필드는 기본값으로 초기화됩니다. 부모 생성자 실행이 끝난 뒤 자식 필드의 명시적 초기화가 진행됩니다.",
    answer: "04", explain: "부모 생성자에서도 B의 show가 실행됩니다. 이때 n은 기본값 0입니다. 생성 후 다시 호출하면 4입니다. print는 줄을 바꾸지 않습니다.",
    trace: [["객체 할당", "n=0"], ["A() → B.show()", "0 출력"], ["B 필드 초기화", "n=4"], ["b.show()", "4 출력"]]
  },
  {
    title: "딕셔너리 항목 순회", prompt: "다음 Python 코드의 실행 결과를 쓰시오.", exact: true,
    material: "d = {'A': 2, 'B': 5}\nfor pair in d.items():\n    if pair[1] > 3:\n        print(pair)",
    hint: "items()를 순회하면 키와 값이 한 쌍인 튜플을 얻습니다.",
    answer: "('B', 5)", explain: "두 번째 항목만 조건을 통과합니다. 튜플의 괄호, 문자열 따옴표, 쉼표 뒤 공백을 확인하세요.",
    trace: [["('A', 2)", "2 > 3은 거짓"], ["('B', 5)", "5 > 3은 참"]]
  },
  {
    title: "이상 현상 분류", prompt: "각 사례에 해당하는 데이터베이스 이상 현상의 이름을 순서대로 쓰시오.",
    material: "① 마지막 수강 내역을 지웠더니 강의 정보도 사라졌다.\n② 담당 교수 이름을 일부 행만 바꿔 서로 달라졌다.\n③ 수강생이 없으면 새 강의를 등록할 수 없다.",
    hint: "한 테이블에 서로 다른 종류의 사실이 중복 저장되면 데이터 변경 과정에서 이상 현상이 생길 수 있습니다.",
    answer: "삭제 이상, 갱신 이상, 삽입 이상", explain: "각 사례에서 문제를 일으킨 연산을 확인합니다. 행 제거, 일부 값 변경, 새 행 추가 순입니다.",
    trace: [["①", "삭제 이상"], ["②", "갱신 이상"], ["③", "삽입 이상"]]
  }
];

let study;
let busy = false;
let reviewIndex = null;
const questionDrafts = new WeakMap();

function displayedStudy() {
  return reviewIndex === null ? study?.current : study.history[reviewIndex];
}

function previousCount() {
  // The latest graded question is also the last history entry.
  return Math.max(0, study.history.length - (study.current?.grade ? 1 : 0));
}

function browseStudy(index) {
  if (busy || !study?.current || index < 0 || index > previousCount()) return;
  questionDrafts.set(displayedStudy(), field("question").value);
  reviewIndex = index === previousCount() ? null : index;
  field("question").value = questionDrafts.get(displayedStudy()) || "";
  field("message").textContent = "";
  clearRequestStatus();
  renderStudy();
}
const field = (name) => byId("study-" + name);
field("prev").onclick = () => browseStudy((reviewIndex ?? previousCount()) - 1);
field("forward").onclick = () => browseStudy(reviewIndex + 1);
field("return").onclick = () => browseStudy(previousCount());
const intervalKey = "exam-practice-difficulty-v1";
let difficultyInterval = 5;
let intervalStart = 0;
try {
  const config = JSON.parse(learningStorage.getItem(intervalKey));
  if (Number.isSafeInteger(config?.interval) && config.interval > 0) {
    difficultyInterval = config.interval;
    intervalStart = config.start;
  }
} catch {
  // Use the default cycle if browser storage is unavailable.
}

function gradedRecords(session) {
  return session?.history.filter((item) => !item.excluded) || [];
}

byId("difficulty-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const interval = byId("difficulty-interval").valueAsNumber;
  const status = byId("difficulty-status");
  if (!Number.isSafeInteger(interval) || interval < 1) {
    status.textContent = "1 이상의 정수를 입력하세요.";
    return;
  }
  try {
    const session = study || stored(studyKey);
    const start = interval === difficultyInterval ? intervalStart : gradedRecords(session).length;
    const nextRules = readRuleFields();
    if (nextRules.down >= nextRules.up) {
      status.textContent = "하락 기준은 상승 기준보다 낮아야 합니다.";
      return;
    }
    learningStorage.setItem(intervalKey, JSON.stringify({ interval, start, rules: nextRules }));
    rules = nextRules;
    clearPrepared();
    difficultyInterval = interval;
    intervalStart = start;
    status.textContent = `${interval}문제마다 난이도를 조정합니다.`;
    if (study) renderStudy();
  } catch {
    status.textContent = "저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.";
  }
});

function saveStudy() {
  try {
    learningStorage.setItem(studyKey, JSON.stringify(study));
  } catch {
    byId("storage-warning").hidden = false;
  }
}

async function showStudy() {
  selectPage("study");
  if (study) return renderStudy();
  try {
    study = stored(studyKey);
    if (!study) {
      const seed = serverAvailable ? upgradeRecord(studyKey, await api("/api/study-start")) : {};
      study = {
        start: seed.start || 1, counts: seed.counts || [0, 0], weak: seed.weak || {},
        levels: seed.levels || { C: 0, Java: 2, Python: 0, SQL: 3, 이론: 0 }, history: []
      };
      saveStudy();
    }
    renderStudy();
  } catch {
    field("message").textContent = "학습 기록을 열 수 없습니다. 서버를 다시 시작하고 새로고침하세요.";
  }
}

// Older tutor responses sometimes wrapped explanations in the grading envelope.
function explanationText(text) {
  if (typeof text !== "string") return "";
  const raw = text.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "");
  if (!raw.startsWith("{")) return text;
  try {
    const result = JSON.parse(raw);
    if (typeof result.reason === "string" && result.reason.trim() &&
        ("grade" in result || Object.keys(result).length === 1)) return result.reason.trim();
  } catch {
    // Keep prose and code examples intact.
  }
  return text;
}

function renderStudy() {
  const current = displayedStudy();
  const reviewing = reviewIndex !== null;
  if (state.mode === "study") watchQuestion("study", !!current && !busy && !reviewing);
  field("prev").disabled = busy || (reviewIndex ?? previousCount()) === 0;
  field("forward").hidden = !reviewing || reviewIndex + 1 >= previousCount();
  field("return").hidden = !reviewing;
  field("advance").hidden = reviewing;
  field("forward").disabled = field("return").disabled = busy;
  field("position").textContent = reviewing ? "복습 중 · 읽기 전용" : "";
  const graded = Boolean(current?.grade);
  for (const id of ["ask", "feedback", "advance", "next", "grade", "skip", "hint", "learn"]) {
    field(id).disabled = busy;
  }
  field("question").readOnly = busy;
  const totals = grades.map((grade, index) => grade + " " + study.counts[index]);
  const levels = Object.entries(study.levels).map(([topic, level]) => topic + " " + stages[rules.fixed[topic] ?? level]);
  const progress = (gradedRecords(study).length - intervalStart) % difficultyInterval;
  field("stats").textContent = totals.join(" · ") + "  |  " + levels.join(" · ") +
    `  |  난이도 조정까지 ${difficultyInterval - progress}문제`;
  field("notes").textContent = study.notes || "채점 후 기록을 정리할 수 있습니다.";
  field("next").hidden = Boolean(current);
  field("body").hidden = !current;
  if (!current) return;
  field("number").textContent = `문제 ${current.number}`;
  field("topic").textContent = current.topic;
  field("level-name").textContent = current.level || "미지정";
  const level = stages.indexOf(current.level);
  field("meter").hidden = level < 0;
  field("meter").replaceChildren(...stages.map((_, i) => {
    const bar = document.createElement("span");
    bar.style.height = (6 + i * 2) + "px";
    bar.style.opacity = i <= level ? "1" : ".22";
    return bar;
  }));
  field("verified").hidden = !current.verified;
  field("prompt").textContent = current.prompt;
  showMaterial(field("material"), current.material);
  field("tools").replaceChildren(annotationTools(current, "맞춤 " + current.number + "번", { inline: true }));
  field("help").textContent = current.help ? current.hint + (current.excluded ? " (채점 제외)" : " (개념 설명 후)") : "";
  for (const id of ["answer", "work"]) {
    field(id).value = current[id === "answer" ? "input" : "work"] || "";
    field(id).readOnly = graded || busy;
  }
  for (const id of ["grade", "skip", "learn", "hint"]) field(id).hidden = graded;
  field("result").hidden = !graded;
  field("detail").textContent = explanationText(current.detail);
  field("reply").textContent = explanationText(current.reply);
  if (!graded) return;
  field("grade-label").dataset.grade = current.grade;
  field("grade-label").textContent = current.grade + (current.skipped ? " (미작성)" : "") + (current.help && !current.excluded ? " · 개념 설명 후" : "");
  field("solution").textContent = current.answer;
  field("reason").textContent = [current.originLabel && current.originLabel + " 변형 복습", current.reason, current.explain].filter(Boolean).join("\n");
  const table = field("trace");
  table.replaceChildren();
  if (current.trace?.length) {
    for (const [step, value] of [["단계", "값·판단"], ...current.trace]) {
      const row = table.insertRow();
      row.insertCell().textContent = step;
      row.insertCell().textContent = value;
    }
  }
}

async function buildStudyQuestion() {
  const index = study.history.length;
  const theory = Math.round((index + 1) * rules.theory / 100) > Math.round(index * rules.theory / 100);
  const practical = study.history.filter((item) => item.topic !== "이론").length;
  const topic = rules.theory === 40 ? rotation[index % rotation.length] : theory ? "이론" : subjects[practical % 4];
  const level = stages[rules.fixed[topic] ?? study.levels[topic]];
  const missed = learningRows(study).filter((item) => item.topic === topic && item.grade !== "정답");
  const variant = Math.random() * 100 < rules.retry ? missed[Math.floor(Math.random() * missed.length)] : null;
  const starter = topic === rotation[index] && level === ["하", "하", "중", "하", "하"][index] ? starters[index] : null;
  const question = starter || await generateChecked("study", {
    topic, difficulty: level, weak: study.weak[topic], variant: variant && variantSource(variant)
  });
  const originLabel = !starter && variant ? variant.source + " " + variant.number + "번" : "";
  return { ...question, topic, level, originLabel, number: study.start + index };
}

async function nextStudy() {
  const slot = prepareStudy();
  const { question, error } = await slot.result;
  if (error) throw error;
  if (prepared !== slot || slot.index !== study.history.length) throw new Error("설정이 변경되었습니다. 다시 시도하세요.");
  clearPrepared();
  if (question.verified && isDuplicate(question)) throw new Error("이미 추가된 문제입니다. 다시 시도하세요.");
  const last = study.history.at(-1);
  if (last && last.number === study.current?.number) {
    last.detail = study.current.detail;
    last.reply = study.current.reply;
  }
  study.current = question;
  field("question").value = "";
  saveStudy();
}

function adjustLevels(records) {
  for (const topic of new Set(records.slice(-difficultyInterval).map((item) => item.topic))) {
    if (rules.fixed[topic] != null) continue;
    const last = records.filter((item) => item.topic === topic).slice(-rules.window);
    const mean = last.filter(item => item.grade === "정답").length / last.length;
    const level = study.levels[topic];
    if (mean >= rules.up / 100) study.levels[topic] = Math.min(4, level + 1);
    if (mean <= rules.down / 100 && last.at(-1).grade !== "정답") study.levels[topic] = Math.max(0, level - 1);
  }
}

function organizeStudy() {
  if (!study) return;
  field("note-status").textContent = "정리 중…";
  setTimeout(() => {
    const concepts = new Map();
    const mistakes = [];
    const log = study.history.map((item) => {
      if (!concepts.has(item.title)) concepts.set(item.title, { ...item, numbers: [] });
      concepts.get(item.title).numbers.push(item.number);
      if (item.grade === "오답") mistakes.push(`□ ${item.number}번 ${item.title} · ${item.reason || item.explain}`);
      return `${item.number}번 ${item.topic} · ${item.title} · ${item.grade}${item.skipped ? " (미작성)" : ""}${item.help && !item.excluded ? " (개념 설명 후)" : ""}\n내 답안  ${item.input || "미작성"}\n정답  ${item.answer}`;
    });
    const entries = [...concepts.values()];
    study.notes = ["오답노트", field("stats").textContent, ...log, "\n실수 패턴과 체크리스트", ...mistakes,
      "\n개념정리", ...entries.map((item) => `${item.title} (${item.numbers.join(", ")}번) · ${item.hint}`),
      "\n이론 요약노트", ...entries.filter((item) => item.topic === "이론").map((item) => item.title + " · " + item.explain.split("\n")[0])].join("\n");
    field("notes").textContent = study.notes;
    field("note-status").textContent = "학습 기록 정리 완료";
    saveStudy();
  }, 0);
}


async function gradeStudy(skip) {
  const current = study.current;
  if (current.grade) return;
  const input = current.input || "";
  const skipped = skip || /^(모르겠다|넘어가자|모르겠어요|모름)$/.test(input.trim());
  if (!skipped && !input.trim()) throw new Error("답안을 입력하거나 모르겠다를 선택하세요.");
  stopClock();
  const matched = current.exact ? input === current.answer : isCorrect(current, input);
  const format = current.exact && !matched && sameOutputValues(input, current.answer);
  let grade = matched ? "정답" : "오답";
  let reason = format ? "출력 형식이 다릅니다. 구분자, 대소문자, 따옴표와 공백을 대조하세요." : "";
  if (skipped) {
    grade = "오답";
    reason = "미작성입니다. 아래 풀이를 단계별로 확인하세요.";
  } else if (!current.excluded && !matched && !format) {
    if (current.exact) {
      reason = "출력값과 순서를 모범 답안과 대조하세요.";
    } else if (Number.isFinite(Number(current.answer)) && Number.isFinite(Number(input)) && Number(current.answer) !== Number(input)) {
      reason = "계산 결과가 모범 답안과 다릅니다.";
    } else {
      field("message").textContent = "AI가 답안의 의미를 확인하고 있습니다…";
      try {
        const result = await api("/api/ai", { task: "tutor", content: { request: "채점", current } });
        const assessment = JSON.parse(result.text.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""));
        if (!grades.includes(assessment.grade) || typeof assessment.reason !== "string") throw new Error();
        grade = assessment.grade;
        reason = assessment.reason;
      } catch {
        reason += " AI 피드백을 사용할 수 없어 답안 대조로 채점했습니다. 모범 답안과 풀이를 확인하세요.";
      }
    }
  }
  if (current.prompt.includes("보기 기호") && /[가-힣]/.test(input) && !skipped) {
    reason += " 보기 기호 대신 이름을 쓰면 오답입니다.";
    grade = "오답";
  }
  const previous = study.history.filter((item) => item.title === current.title && item.grade === "오답");
  if (previous.length) reason += " 이전 실수 문항 " + previous.map((item) => item.number).join(", ") + "번";
  Object.assign(current, { grade: current.excluded ? "채점 제외" : grade, reason, skipped });
  study.history.push({ ...current, recorded: Date.now() });
  if (!current.excluded) {
    markDaily(1);
    study.counts[grades.indexOf(grade)]++;
    const records = gradedRecords(study);
    if ((records.length - intervalStart) % difficultyInterval === 0) adjustLevels(records);
    if (records.length % rules.notes === 0) organizeStudy();
  }
  saveStudy();
  if (rules.preload) prepareStudy();
}

const requestLabels = { ask: "AI가 질문에 답변하고 있습니다…", feedback: "AI가 상세 해설을 작성하고 있습니다…" };

function clearRequestStatus() {
  for (const id of Object.keys(requestLabels)) {
    field(id + "-status").textContent = "";
    field(id).setAttribute("aria-busy", "false");
  }
}

function studyAction(id, action) {
  field(id).addEventListener("click", async () => {
    if (busy || !study || (reviewIndex !== null && !["ask", "feedback"].includes(id))) return;
    busy = true;
    clearRequestStatus();
    const local = requestLabels[id] && field(id + "-status");
    field("message").textContent = requestLabels[id] || "처리 중…";
    if (local) {
      local.textContent = requestLabels[id];
      local.dataset.state = "pending";
      field(id).setAttribute("aria-busy", "true");
    }
    renderStudy();
    try {
      await action();
      field("message").textContent = "";
      if (local) local.textContent = "";
    } catch (error) {
      field("message").textContent = error.message;
      if (local) {
        local.dataset.state = "error";
        local.textContent = error.message;
      }
    } finally {
      if (local) field(id).setAttribute("aria-busy", "false");
      busy = false;
      renderStudy();
    }
  });
}

for (const id of ["answer", "work"]) {
  field(id).addEventListener("input", (event) => {
    if (reviewIndex !== null) return;
    study.current[id === "answer" ? "input" : "work"] = event.target.value;
    saveStudy();
  });
}
for (const id of ["hint", "learn"]) {
  studyAction(id, () => {
    const current = study.current;
    current.help = true;
    current.excluded ||= id === "learn" || current.exclude || current.hint.includes(current.answer);
    saveStudy();
  });
}
studyAction("grade", () => gradeStudy(false));
studyAction("skip", () => gradeStudy(true));
studyAction("next", nextStudy);
studyAction("advance", nextStudy);
async function askStudy(question, target = "reply") {
  if (!question) throw new Error("질문을 입력하세요.");
  const item = displayedStudy();
  const { reply, detail, ...current } = item;
  if (target === "reply" && detail) current.detail = explanationText(detail);
  const result = await api("/api/ai", { task: "tutor", content: { question, current } });
  item[target] = explanationText(result.text);
  const last = study.history.at(-1);
  if (last && item === study.current && item.grade && last.number === item.number) {
    last[target] = item[target];
  }
  saveStudy();
}
studyAction("ask", () => askStudy(field("question").value.trim()));
studyAction("feedback", () => askStudy("채점 결과를 유지하고 핵심 개념과 단계별 풀이를 설명해 주세요. 제출한 풀이가 있으면 단계별로 검토하고, 오답이면 답안의 차이와 가능한 실수 원인, 검산법을 설명해 주세요. 미작성한 풀이 과정은 추측하지 마세요.", "detail"));
field("organize").addEventListener("click", organizeStudy);
field("mode").addEventListener("click", showStudy);
