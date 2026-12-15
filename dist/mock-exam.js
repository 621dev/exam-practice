"use strict";

const mockQuestions = [
  { prompt: "다음 C 코드의 출력을 쓰시오.", material: 'int a[] = {3, 5, 7};\nint *p = a;\nint x = *++p;\nint y = (*p)++;\nprintf("%d %d %d", x, y, a[1]);', answer: "5 5 6", explain: "p를 a[1]로 먼저 이동해 5를 읽습니다. 후위 증가식의 값은 5이고, 원소는 6으로 바뀝니다." },
  { prompt: "다음 Java 메서드에서 value(new int[]{2, 5, 4})의 반환값을 쓰시오.", material: "static int value(int[] a) {\n    int n = 0;\n    for (int x : a) {\n        if (x % 2 == 0) n += x;\n        else n -= x;\n    }\n    return n;\n}", answer: "1", explain: "짝수는 더하고 홀수는 뺍니다. 0 + 2 − 5 + 4는 1입니다." },
  { prompt: "다음 Python 코드의 출력을 쓰시오.", material: "a = [2, 4]\nb = a[:]\na.append(6)\nb[0] = 9\nprint(sum(a), sum(b))", answer: "12 13", explain: "b는 복사본입니다. a는 [2, 4, 6], b는 [9, 4]입니다." },
  { prompt: "다음 C 함수에 f(7)을 전달했을 때 반환값을 쓰시오.", material: "int f(int n) {\n    if (n <= 1) return n;\n    return n + f(n - 2);\n}", answer: "16", explain: "7 + 5 + 3 + 1을 계산합니다." },
  { prompt: "다음 Python 코드의 출력을 쓰시오.", material: "data = {'A': 1, 'B': 3}\nfor key in ['A', 'C', 'A']:\n    data[key] = data.get(key, 0) + 2\nprint(data['A'], data['C'])", answer: "5 2", explain: "A는 1에서 두 번 증가하고 C는 기본값 0에서 한 번 증가합니다." },
  { prompt: "다음 Java 메서드의 출력 결과를 쓰시오.", material: 'String a = "ab";\nString b = new String("ab");\nSystem.out.println((a == b) + " " + a.equals(b));', answer: "false true", explain: "==는 참조의 동일성을 비교하고 String.equals는 문자열 내용을 비교합니다." },
  { prompt: "다음 SQL 결과의 두 값을 순서대로 쓰시오.", material: "PAY(AMOUNT): 100, NULL, 300, 300\n\nSELECT COUNT(DISTINCT AMOUNT), SUM(AMOUNT)\nFROM PAY;", answer: "2 700", explain: "중복을 제거한 금액은 100과 300입니다. SUM은 NULL을 제외한 세 행을 더합니다." },
  { prompt: "다음 쿼리가 반환하는 행 수를 쓰시오.", material: "T(ID): 1, 2, 3\nU(ID): 2, 2, 4\n\nSELECT T.ID FROM T LEFT JOIN U ON T.ID = U.ID;", answer: "4", explain: "T의 1과 3은 각각 한 행을, 2는 U에서 두 행과 일치해 두 행을 만듭니다." },
  { prompt: "SQL에서 팀별 인원수를 집계한 후 인원수가 3 이상인 팀만 남길 때, 그룹 조건에 쓰는 절의 이름을 쓰시오.", answer: "HAVING", aliases: ["HAVING절"], explain: "HAVING은 GROUP BY로 만들어진 그룹에 조건을 적용합니다." },
  { prompt: "기본키가 주문번호인 주문 릴레이션에 주문번호 → 고객번호 → 고객이름이 성립한다. 고객이름이 주문번호에 갖는 함수 종속의 종류를 쓰시오.", answer: "이행적 함수 종속", aliases: ["이행 함수 종속", "이행적 종속"], explain: "주문번호가 고객번호를 결정하고, 고객번호를 거쳐 고객이름을 결정합니다." },
  { prompt: "한 트랜잭션이 커밋한 뒤 시스템에 장애가 발생해도 그 결과가 보존되는 ACID 특성의 이름을 쓰시오.", answer: "지속성", aliases: ["영속성", "Durability"], explain: "지속성은 커밋한 트랜잭션의 결과를 보존하는 성질입니다." },
  { prompt: "192.168.40.150/27이 속한 서브넷의 네트워크 주소와 브로드캐스트 주소를 순서대로 쓰시오.", answer: "192.168.40.128 192.168.40.159", explain: "호스트 비트가 5개라 주소 블록은 32개입니다. 150이 속한 블록은 128~159입니다." },
  { prompt: "도메인 이름에 해당하는 IP 주소를 조회하는 데 쓰는 시스템의 약어를 쓰시오.", answer: "DNS", aliases: ["Domain Name System"], explain: "DNS는 이름에 연결된 A 또는 AAAA 레코드 등을 조회합니다." },
  { prompt: "빈 페이지 프레임이 3개일 때 FIFO로 1, 2, 3, 1, 4, 2, 5를 참조한다. 페이지 부재 수를 쓰시오.", answer: "5", aliases: ["5회"], explain: "처음 1, 2, 3을 넣고 4에서 1, 5에서 2를 교체합니다. 중간의 1과 2 참조는 적중합니다." },
  { prompt: "모든 프로세스가 시각 0에 도착한다. 실행 시간이 A=6, B=2, C=4일 때 비선점 SJF의 실행 순서와 평균 대기 시간을 쓰시오.", answer: "B C A 8/3", aliases: ["B C A 2.67", "B C A 2.6667"], explain: "B, C, A의 대기 시간은 각각 0, 2, 6이므로 평균은 8/3입니다." },
  { prompt: "정수 입력을 30 이상 70 이하에서만 허용한다. 양쪽 경계와 각 경계의 바로 아래·위 테스트값 6개를 오름차순으로 쓰시오.", answer: "29 30 31 69 70 71", explain: "하한 주변의 29·30·31과 상한 주변의 69·70·71입니다." },
  { prompt: "프로그램 내부의 분기와 경로를 고려해 테스트 케이스를 설계하는 테스트 기법의 이름을 쓰시오.", answer: "화이트박스 테스트", aliases: ["화이트 박스 테스트", "백색 상자 테스트", "White-box testing"], explain: "화이트박스 테스트는 내부 제어 흐름을 기준으로 테스트합니다." },
  { prompt: "UML에서 객체 간 메시지와 시간에 따른 호출 순서를 표현하는 다이어그램의 이름을 쓰시오.", answer: "시퀀스 다이어그램", aliases: ["순차 다이어그램", "Sequence Diagram"], explain: "시퀀스 다이어그램은 생명선 사이에 전달되는 메시지를 시간 순서대로 표시합니다." },
  { prompt: "권한을 가진 사용자만 데이터를 볼 수 있도록 하는 정보보안의 3대 요소 중 하나를 쓰시오.", answer: "기밀성", aliases: ["Confidentiality"], explain: "기밀성은 인가된 주체의 접근과 공개만을 허용하는 성질입니다." },
  { prompt: "서로 다른 브랜치의 커밋 이력을 하나의 브랜치로 통합하는 Git 명령의 이름을 쓰시오. 커밋을 다른 기반 위에 다시 적용하는 방식은 사용하지 않는다.", answer: "merge", aliases: ["git merge"], explain: "git merge는 지정한 브랜치의 변경 사항을 현재 브랜치에 통합합니다." }
];

const examKey = "exam-practice-mock-v1";
const examDuration = 150 * 60 * 1000;
let exam = null;
try {
  const saved = JSON.parse(learningStorage.getItem(examKey));
  if (saved && Array.isArray(saved.answers) && saved.answers.length === mockQuestions.length && mockQuestions[saved.index]) exam = saved;
} catch {
  // The exam can still run without browser storage.
}

function saveExam(attempt = exam) {
  try {
    learningStorage.setItem(examKey, JSON.stringify(attempt));
    byId("exam-storage").textContent = "";
    return true;
  } catch {
    byId("exam-storage").textContent = "저장 공간이 부족합니다. 새로고침하면 최근 답안이 사라질 수 있습니다.";
    return false;
  }
}

function updateExamTime() {
  if (!exam || exam.submitted) {
    byId("exam-clock").textContent = "";
    return;
  }
  const remaining = Math.max(0, Math.ceil((exam.deadline - Date.now()) / 1000));
  if (!remaining) {
    submitExam(true);
    return;
  }
  const minutes = Math.floor(remaining / 60);
  byId("exam-clock").textContent = `남은 시간 ${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;
}

function renderExamNav() {
  const count = exam.answers.filter((answer) => answer.trim()).length;
  byId("exam-progress").textContent = `${count} / 20문항 작성 · ★ 검토 ${exam.flags?.filter(Boolean).length || 0}개`;
  byId("exam-nav").replaceChildren(...mockQuestions.map((_, index) => {
    const button = document.createElement("button");
    const answered = Boolean(exam.answers[index].trim());
    button.type = "button";
    button.textContent = (exam.flags?.[index] ? "★ " : "") + (index + 1);
    button.dataset.answered = answered;
    button.setAttribute("aria-label", `${index + 1}번, ${answered ? "작성 완료" : "미응답"}`);
    if (index === exam.index) button.setAttribute("aria-current", "step");
    button.addEventListener("click", () => goToExamQuestion(index));
    return button;
  }));
}

function renderExamResults(round = exam) {
  const results = roundRows(round);
  const score = roundScore(round);
  byId("exam-summary").textContent = `${round.expired ? "시간 종료 · " : ""}${score} / 100점 · ${score >= 60 ? "합격 기준 충족" : "합격 기준 미달"}`;
  renderAnalysis(round, results);
  byId("exam-results").replaceChildren(...results.map((question, index) => {
    const { input, grade, points } = question;
    const item = document.createElement("li");
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = `${index + 1}번 · ${question.topic} · ${input.trim() ? grade : "미응답"} · ${points}점 · ${duration(round.times?.[index])}`;
    details.append(summary);
    addScoreControl(details, round, index, question);
    const content = [question.prompt, question.material, `내 답안  ${input || "미응답"}`, `모범 답안  ${question.answer}`, question.explain].filter(Boolean);
    for (const text of content) {
      const paragraph = document.createElement("p");
      paragraph.className = "exam-answer";
      paragraph.textContent = text;
      details.append(paragraph);
    }
    item.append(details);
    return item;
  }));
}

function renderExam() {
  const active = exam && !exam.submitted;
  if (!active) refreshPaper();
  byId("exam-setup").hidden = Boolean(active);
  for (const button of document.querySelectorAll(".mode-nav button, #settings-toggle")) {
    button.disabled = Boolean(active);
  }
  byId("exam-start").hidden = Boolean(active);
  byId("exam-start").textContent = exam?.submitted ? "다시 응시" : "모의고사 시작";
  byId("exam-active").hidden = !active;
  byId("exam-review").hidden = !exam?.submitted;
  byId("exam-summary").textContent = "";
  if (exam?.submitted) {
    byId("round-select").replaceChildren(...allRounds().map((item, index) => new Option(roundLabel(item, index), index)));
    byId("round-select").value = allRounds().length - 1;
    renderExamResults();
  }
  if (active) {
    const question = (exam.paper || mockQuestions)[exam.index];
    byId("exam-flag").checked = Boolean(exam.flags?.[exam.index]);
    byId("exam-number").textContent = `${exam.index + 1} / ${mockQuestions.length}번`;
    byId("exam-prompt").textContent = question.prompt;
    byId("exam-material").textContent = question.material || "";
    byId("exam-material").hidden = !question.material;
    byId("exam-answer").value = exam.answers[exam.index];
    byId("exam-previous").disabled = exam.index === 0;
    byId("exam-next").disabled = exam.index === mockQuestions.length - 1;
    renderExamNav();
  }
  updateExamTime();
}

function goToExamQuestion(index) {
  if (!exam || exam.submitted || !mockQuestions[index]) return;
  trackTime();
  exam.index = index;
  saveExam();
  renderExam();
  byId("exam-number").focus();
}

function submitExam(expired) {
  if (!exam || exam.submitted) return;
  trackTime();
  exam.finished = Math.min(Date.now(), exam.deadline);
  exam.submitted = true;
  exam.expired = expired;
  markDaily(exam.answers.filter((value) => value.trim()).length);
  saveExam();
  renderExam();
  byId("exam-summary").scrollIntoView({block:"center"});
}

function showMode(mock) {
  for (const name of ["dashboard", "review", "bank"]) {
    byId(name + "-page").hidden = true;
    byId(name + "-mode").setAttribute("aria-pressed", false);
  }
  byId("study-page").hidden = true;
  byId("study-mode").setAttribute("aria-pressed", false);
  byId("mock-page").hidden = !mock;
  byId("topic-page").hidden = mock;
  byId("mock-mode").setAttribute("aria-pressed", mock);
  byId("topic-mode").setAttribute("aria-pressed", !mock);
  state.mode = mock ? "mock" : "topic";
  save();
}

byId("topic-mode").addEventListener("click", () => showMode(false));
byId("mock-mode").addEventListener("click", () => showMode(true));
byId("exam-start").addEventListener("click", () => {
  startRound();
});
byId("exam-answer").addEventListener("input", (event) => {
  if (exam.submitted || Date.now() >= exam.deadline) return submitExam(true);
  exam.answers[exam.index] = event.target.value;
  saveExam();
  renderExamNav();
});
byId("exam-previous").addEventListener("click", () => goToExamQuestion(exam.index - 1));
byId("exam-next").addEventListener("click", () => goToExamQuestion(exam.index + 1));
byId("exam-submit").addEventListener("click", () => {
  const unanswered = exam.answers.flatMap((answer, i) => answer.trim() ? [] : [i + 1]);
  const flagged = (exam.flags || []).flatMap((flag, i) => flag ? [i + 1] : []);
  const question = `미응답 문항  ${unanswered.join(", ") || "없음"}\n검토 표시  ${flagged.join(", ") || "없음"}\n모의고사를 제출할까요?`;
  if (confirm(question)) submitExam(Date.now() >= exam.deadline);
});
