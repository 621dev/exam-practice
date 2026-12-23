import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const read = (file) => readFileSync(new URL("../dist/" + file, import.meta.url), "utf8");
const html = read("index.html");
const scripts = Array.from(html.matchAll(/<script src="([^"]+)"/g), (match) => read(match[1]));

class Control {
  constructor(label = "", value = "") {
    this.textContent = label;
    this.value = value;
    this.children = [];
    this.dataset = {};
    this.style = {setProperty() {}};
  }
  addEventListener(name, handler) { this[name] = handler; }
  setAttribute(name, value) { this[name] = value; }
  append(...items) { this.children.push(...items); }
  insertRow() { return { insertCell: () => new Control() }; }
  replaceChildren(...items) { this.children = items; }
  setCustomValidity() {}
  focus() {}
  scrollIntoView() {}
}

// Load the same classic scripts in page order using isolated, in-memory storage.
function boot(initial = []) {
  const controls = new Map();
  const storage = new Map(initial);
  const context = createContext({
    assert, Option: Control, confirm: () => true, setInterval() {}, setTimeout,
    location: { protocol: "file:", reload() {} },
    document: {
      documentElement: new Control(),
      querySelectorAll: () => [],
      createElement: () => new Control(),
      getElementById(id) {
        assert.ok(html.includes('id="' + id + '"'), "Missing control " + id);
        if (!controls.has(id)) controls.set(id, new Control());
        return controls.get(id);
      }
    },
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key)
    }
  });
  const run = (source) => runInContext(source, context);
  scripts.forEach(run);
  return run;
}

test("numeric answers preserve decimals and signs, incorrect output separators fail", async () => {
  await boot()(`(async () => {
    await showStudy();
    const question = { topic: "SQL", prompt: "평균을 쓰시오", title: "평균", answer: "1.5", input: "15" };
    study.current = { ...question };
    await gradeStudy(false);
    assert.equal(study.current.grade, "오답");
    study.current = { ...question, exact: true, answer: "7:9", input: "7 9" };
    await gradeStudy(false);
    assert.equal(study.current.grade, "오답");
    assert.equal(automaticScore({answer:"-1.5", exact:true}, "1.5"), 0);
    assert.equal(automaticScore({answer:"1.5", exact:true}, "15"), 0);
  })()`);
});

test("editing clears the grade without double counting daily progress", () => {
  boot()(`
    const input = byId("answer");
    input.value = questions[0].answer;
    byId("form").submit({preventDefault() {}});
    assert.equal(learningRows(null)[0].grade, "정답");
    input.value = "wrong";
    input.input({target:input});
    assert.equal(learningRows(null).length, 0);
    assert.equal(byId("result").hidden, true);
    byId("form").submit({preventDefault() {}});
    assert.equal(learningRows(null)[0].grade, "오답");
    assert.equal(state.daily[dayKey()], 1);
  `);
});

test("generated questions accept exact matches and manual grade corrections", () => {
  boot()(`
    addGeneratedQuestion({ ...questions[0], manual:true, verified:true });
    navigate(questions.length - 1);
    byId("answer").value = questions.at(-1).answer;
    byId("form").submit({preventDefault() {}});
    assert.equal(learningRows(null)[0].grade, "정답");
    byId("self-retry").onclick();
    assert.equal(learningRows(null)[0].grade, "오답");
    assert.equal(state.daily[dayKey()], 1);
  `);
});

const readyPaper = `
  state.draft = {plan:Array(20).fill("C"), paper:Array(20).fill({...questions[0], topic:"C"})};
  save();
  paperType.value = "ai";
  refreshPaper();
`;

test("failed exam save keeps the draft and previous result", () => {
  boot()(`
    startRound();
    submitExam(false);
    const previous = exam;
    ${readyPaper}
    const put = localStorage.setItem;
    localStorage.setItem = (key, value) => {
      if (key === examKey) throw Error("quota");
      put(key, value);
    };
    startRound();
    assert.equal(exam, previous);
    assert.equal(stored(storageKey).draft.paper.length, 20);
    assert.equal(stored(examKey).submitted, true);
  `);
});

test("AI submission resets the builder and allows a second round", () => {
  boot()(`
    ${readyPaper}
    startRound();
    submitExam(false);
    assert.equal(byId("paper-build").hidden, false);
    assert.equal(byId("exam-start").disabled, true);
    paperType.value = "basic";
    refreshPaper();
    startRound();
    assert.equal(exam.round, 2);
    assert.equal(exam.archive.length, 1);
  `);
});

test("restore validates entries and rolls back a failed write", () => {
  boot()(`
    state.entries[0] = {answer:"test",status:"retry"};
    save();
    const original = localStorage.getItem(storageKey);
    const backup = JSON.parse(JSON.stringify(snapshot()));
    backup[storageKey].entries[0].status = "broken";
    assert.throws(() => restore(backup), /백업/);
    assert.equal(localStorage.getItem(storageKey), original);
    backup[storageKey].entries = {};
    backup[importKey] = [{number:1,title:"개념",topic:"SQL",grade:"오답"}];
    const put = localStorage.setItem;
    localStorage.setItem = (key, value) => {
      if (key === importKey) throw Error("quota");
      put(key, value);
    };
    assert.throws(() => restore(backup), /quota/);
    assert.equal(localStorage.getItem(storageKey), original);
    localStorage.setItem = put;
    restore(snapshot());
  `);
});

test("appearance and question notes survive saving and can be searched", () => {
  boot()(`
    byId("theme-switch").onclick();
    byId("code-larger").onclick();
    const [star, toggle, note] = byId("topic-tools").children[0].children;
    star.onclick();
    toggle.onclick();
    note.value = "복습 키워드";
    note.oninput();
    const savedState = JSON.parse(localStorage.getItem(storageKey));
    assert.equal(savedState.dark, true);
    assert.equal(savedState.codeSize, 16);
    assert.equal(Object.values(savedState.annotations)[0].star, true);
    byId("saved-search").value = "키워드";
    openLearning("saved");
    assert.equal(byId("saved-items").children.length, 1);
    byId("saved-search").value = "missing-test-string";
    renderSaved();
    assert.equal(byId("saved-items").children.length, 0);
  `);
});

test("concept search and weekly dashboard render independently", () => {
  boot()(`
    openLearning("concepts");
    assert.ok(byId("concepts-items").children.length > 0);
    byId("concepts-search").value = "missing-test-string";
    renderConcepts();
    assert.equal(byId("concepts-items").children.length, 0);
    openLearning("dashboard");
    assert.equal(byId("week-chart").children.length, 7);
  `);
});

test("highlighting preserves code and treats markup as text", () => {
  boot()(`
    const code = 'int x = 2;\\n  print("<b>");';
    const pre = materialBlock(code);
    assert.equal(pre.children.length, 2);
    assert.ok(pre.children[0].children.some(t => t.className === "token-keyword"));
    assert.equal(pre.children.map(line => line.children.map(t => t.textContent ?? t).join("")).join("\\n"), code);
  `);
});

test("calendar handles leap days, month navigation and streaks across months", () => {
  boot()(`
    state.goal = 4;
    state.daily = {"2024-02-28":2, "2024-02-29":4};
    renderCalendar(0, new Date(2024, 2, 1));
    assert.match(byId("month-guide").textContent, /현재 2일/);
    byId("month-prev").onclick();
    assert.equal(byId("month-grid").children.length, 36);
    assert.equal(byId("month-grid").children.at(-1).className, "reached");
    assert.equal(byId("month-summary").textContent, "총 6문제 · 학습 2일 · 목표 달성 1일");
    byId("month-next").onclick();
    assert.equal(byId("month-next").disabled, true);
    renderCalendar(0, new Date(2024, 2, 2));
    assert.match(byId("month-guide").textContent, /현재 0일/);
  `);
});

test("topic clock resumes after reload and excludes hidden time and grading", () => {
  const run = boot();
  const saved = run(`
    let now = practiceClock.started + 4000;
    Date.now = () => now;
    stopClock();
    now += 60000;
    resumeClock();
    now += 3000;
    setStatus("retry");
    assert.equal(state.entries[0].elapsed, 7000);
    assert.equal(practiceClock, null);
    localStorage.getItem(storageKey);
  `);
  boot([["exam-practice-v1", saved]])(`
    assert.equal(byId("topic-time").textContent, "풀이 시간 0분 7초");
    assert.equal(learningRows(null)[0].elapsed, 7000);
  `);
});

test("study clock records work before grading", async () => {
  await boot()(`(async () => {
    await showStudy();
    await byId("study-next").click();
    const now = practiceClock.started + 42000;
    Date.now = () => now;
    study.current.input = study.current.answer;
    await gradeStudy(false);
    assert.equal(study.history[0].elapsed, 42000);
  })()`);
});

test("plan uses recent exam losses, due dates and timed samples only", () => {
  boot()(`
    state.examDate = dayKey(Date.now(), 3);
    state.goal = 10;
    state.daily = { [dayKey()]: 5 };
    const rows = Array.from({length: 7}, (_, i) => ({topic:"SQL", grade:"오답", elapsed:i ? undefined : 9000, input:"private-answer", note:"private-note"}));
    const round = {paper:[{topic:"C", answer:"1"}], answers:[""], times:[33000]};
    const plan = planSummary(rows, [round]);
    assert.equal(plan.weak, "C");
    assert.equal(plan.review, 4);
    assert.equal(plan.remaining, 5);
    assert.equal(plan.topics[0].timed, 1);
    assert.equal(roundRows(round)[0].elapsed, 33000);
    assert.doesNotMatch(JSON.stringify(plan), /private/);
    state.daily[dayKey()] = 12;
    assert.equal(planSummary(rows, []).remaining, 0);
    assert.equal(topicStats([{topic:"C",grade:"정답"},{topic:"SQL",grade:"오답"}])[0].topic, "SQL");
    assert.match(mistakeFocus({input:"1 2",answer:"1:2"}), /표기/);
  `);
});

test("diagnosis uses feedback route and excludes notes", async () => {
  await boot()(`(async () => {
    let sent;
    api = async (path, data) => {sent = data; return {text:"AI 설명"};};
    const box = element("div", "");
    addDiagnosis(box, {input:"3",answer:"5",note:"private",topic:"C",grade:"오답"});
    await box.children[1].onclick();
    assert.equal(sent.task, "diagnose");
    assert.equal(sent.content.input, "3");
    assert.doesNotMatch(JSON.stringify(sent), /private/);
    assert.equal(box.children[2].textContent, "AI 설명");
  })()`);
});

test("Codex account response only exposes email and plan", async () => {
  const { accountSummary } = await import("../codex-connection.mjs");
  assert.deepEqual(accountSummary({type:"chatgpt", email:"student@example.org", planType:"plus", id:"private", token:"private"}),
    {status:"chatgpt", email:"student@example.org", plan:"plus"});
  assert.deepEqual(accountSummary(null), {status:"signedOut"});
  assert.deepEqual(accountSummary({type:"apiKey"}), {status:"other"});
  assert.equal(accountSummary({type:"chatgpt", planType:"unknown"}).plan, "");
});

test("subscription panel shows the current account and clears stale data", async () => {
  await boot()(`(async () => {
    byId("codex-account").hidden = true;
    api = async path => {
      assert.equal(path, "/api/codex-account");
      return {status:"chatgpt",email:"student@example.org",plan:"plus"};
    };
    updateConnections({profiles:[{kind:"codex",name:"Study",id:"1"}]});
    await Promise.resolve();
    assert.equal(byId("codex-account").hidden, false);
    assert.match(byId("account-info").textContent, /student@example.org.*Plus/);
    api = async () => ({status:"signedOut"});
    await byId("account-refresh").onclick();
    assert.match(byId("account-info").textContent, /로그인되지/);
    updateConnections({profiles:[]});
    assert.equal(byId("codex-account").hidden, true);
    assert.equal(byId("account-info").textContent, "");
  })()`);
});

test("local grading skips AI for decisive answers and optional feedback never rescores", async () => {
  assert.ok(!html.includes('id="study-fast"'));
  await boot()(`(async () => {
    await showStudy();
    let calls = 0;
    api = async (path, payload) => {
      calls++;
      return { text: payload.content.question ? "feedback" : JSON.stringify({ grade:"정답", reason:"동의어" }) };
    };
    const check = async (answer, input, expected, exact = true) => {
      study.current = {topic:"C", number:study.history.length+1, title:"test", prompt:"result", answer, input, exact, work:"steps", explain:"solution"};
      await gradeStudy(false);
      assert.equal(study.current.grade, expected);
    };
    await check("1", "1", "정답");
    await check("-1.5", "1.5", "오답", false);
    await check("7:9", "7 9", "오답");
    await check("7:9", "7:8", "오답");
    await check("7:9", "9:7", "오답");
    assert.equal(calls, 0);
    await check("원자성", "atomicity", "정답", false);
    assert.equal(calls, 1);
    await field("feedback").click();
    assert.equal(calls, 2);
    assert.equal(study.current.detail, "feedback");
    field("question").value = "예시를 보여줘";
    api = async () => ({ text: "example" });
    await field("ask").click();
    assert.equal(study.current.reply, "example");
    assert.equal(field("detail").textContent, "feedback");
    assert.equal(study.current.grade, "정답");
    assert.equal(study.history.length, 6);
    assert.equal(study.counts.reduce((a,b) => a+b,0), 6);
  })()`);
});

test("legacy backups convert incomplete grades once and retain annotations", async () => {
  await boot()(`
    (async () => {
      await showStudy();
      const data = JSON.parse(JSON.stringify(snapshot()));
      data[storageKey].entries[0] = {answer:"x",status:"partial"};
      data[storageKey].annotations = {x:{item:{title:"test"},star:true,note:"keep",source:"test"}};
      const old = {title:"test",topic:"C",prompt:"test",answer:"1",explain:"test",grade:"부분 정답"};
      data[studyKey].history = [old];
      data[studyKey].current = {...old};
      data[studyKey].counts = [4, 3, 2];
      data[importKey] = [{...old}];
      const round = {answers:Array(20).fill("x"),submitted:true,index:0,deadline:1,scores:{0:2.5,1:5,2:0}};
      data[examKey] = {...round,archive:[{...round,scores:{0:4.5}}]};
      restore(data);
      assert.equal(stored(storageKey).entries[0].status,"retry");
      assert.equal(stored(storageKey).annotations.x.note,"keep");
      assert.deepEqual(stored(studyKey).counts,[4,5]);
      assert.equal(stored(studyKey).current.grade,"오답");
      assert.equal(stored(studyKey).history[0].grade,"오답");
      assert.equal(stored(importKey)[0].grade,"오답");
      assert.deepEqual(stored(examKey).scores,{0:0,1:5,2:0});
      assert.equal(stored(examKey).archive[0].scores[0],0);
    })()
`);
});

test("only full answers score and an invalid AI verdict cannot award points", async () => {
  await boot()(`(async () => {
    const item = {answer:"7:9", exact:true};
    assert.equal(automaticScore(item,"7:9"),5);
    for (const input of ["7","7:8","7 9",""]) assert.equal(automaticScore(item,input),0);
    await showStudy();
    api = async () => ({text:JSON.stringify({grade:"부분 정답",reason:"test"})});
    study.current = {topic:"이론",title:"test",prompt:"test",answer:"A B",input:"A"};
    await gradeStudy(false);
    assert.equal(study.current.grade,"오답");
    assert.deepEqual(study.counts,[0,1]);
  })()`);
});

test("study explanations unwrap old and new grading envelopes without changing scores", async () => {
  await boot()(`(async () => {
    await showStudy();
    const reason = "물리 → 데이터 링크 → 네트워크 → 전송";
    const raw = JSON.stringify({grade:"오답", reason});
    study.current = {topic:"이론", title:"OSI", prompt:"순서", answer:"ㄴ ㄹ ㄷ ㄱ", grade:"오답", detail:raw};
    renderStudy();
    assert.equal(field("detail").textContent, reason);
    const fence = String.fromCharCode(96).repeat(3);
    let task;
    api = async (path, payload) => {
      task = payload.task;
      return { text: fence + "json\\n" + raw + "\\n" + fence };
    };
    await field("feedback").click();
    assert.equal(task, "tutor");
    assert.equal(stored(studyKey).current.detail, reason);
    let sent;
    api = async (path, payload) => {
      sent = payload;
      if (payload.task !== "tutor") throw Error("지원하지 않는 AI 작업입니다.");
      return {text:"OSI 7계층 설명"};
    };
    field("question").value = "osi 7계층에 대해 설명해줘";
    await field("ask").click();
    assert.equal(sent.content.question, field("question").value);
    assert.equal(field("reply").textContent, "OSI 7계층 설명");
    assert.equal(field("detail").textContent, reason);
    assert.equal(study.current.grade, "오답");
    assert.equal(study.history.length, 0);
    assert.equal(explanationText('{"example":42}'), '{"example":42}');
    assert.equal(explanationText("일반 해설"), "일반 해설");
  })()`);
});

test("adaptive history protects drafts, timing, results and question-specific replies", async () => {
  await boot()(`(async () => {
    await showStudy();
    const make = number => ({number,topic:"SQL",level:"하",title:"test",prompt:"Q"+number,answer:"A",input:"A",grade:"정답",elapsed:1000});
    study.history = [make(1),make(2)];
    study.counts = [2,0];
    study.current = {...make(2)};
    renderStudy();
    field("prev").onclick();
    assert.equal(field("prompt").textContent,"Q1");
    assert.ok(field("prev").disabled);
    field("return").onclick();
    study.current = {...make(3),grade:null,input:"draft",work:"steps"};
    renderStudy();
    field("prev").onclick();
    assert.equal(field("prompt").textContent,"Q2");
    assert.ok(field("answer").readOnly);
    assert.ok(field("advance").hidden);
    resumeClock();
    assert.equal(practiceClock,null);
    field("prev").onclick();
    field("question").value = "why?";
    api = async (_,payload) => ({text:payload.content.current.prompt});
    await field("ask").click();
    assert.equal(study.history[0].reply,"Q1");
    assert.equal(study.current.reply,undefined);
    field("forward").onclick();
    assert.equal(field("prompt").textContent,"Q2");
    assert.equal(field("question").value,"");
    field("return").onclick();
    assert.equal(field("answer").value,"draft");
    assert.equal(field("work").value,"steps");
    assert.equal(field("answer").readOnly,false);
    assert.ok(practiceClock);
    assert.deepEqual(study.counts,[2,0]);
    assert.equal(study.history.length,2);
  })()`);
});

test("question and explanation progress appears locally, blocks duplicates and clears on completion", async () => {
  await boot()(`(async () => {
    await showStudy();
    study.current = {number:1,topic:"SQL",title:"SQL",prompt:"test",answer:"A",grade:"정답"};
    renderStudy();
    field("question").value = "why?";
    for (const id of ["ask", "feedback"]) {
      let finish, calls = 0;
      api = () => new Promise(resolve => { finish = resolve; calls++; });
      const pending = field(id).click();
      const local = field(id + "-status");
      assert.ok(local.textContent);
      assert.equal(local.textContent, field("message").textContent);
      assert.equal(local.dataset.state, "pending");
      assert.equal(field(id)["aria-busy"], "true");
      assert.ok(field("advance").disabled);
      await field(id).click();
      assert.equal(calls, 1);
      finish({text:"ok"});
      await pending;
      assert.equal(local.textContent, "");
      assert.equal(field(id)["aria-busy"], "false");
      assert.equal(field("advance").disabled, false);
      api = async () => { throw Error("offline"); };
      await field(id).click();
      assert.equal(local.dataset.state, "error");
      assert.equal(local.textContent, "offline");
      assert.equal(field(id).disabled, false);
    }
  })()`);
});

test("manual pause survives rerenders and excludes paused time in both practice modes", async () => {
  await boot()(`(async () => {
    let now = practiceClock.started;
    Date.now = () => now;
    for (const mode of ["topic", "study"]) {
      if (mode === "study") {
        await showStudy();
        await field("next").click();
      }
      const toggle = byId(mode + "-pause");
      now += 3000;
      toggle.onclick();
      assert.equal(toggle.textContent, "재개");
      if (mode === "topic") byId("answer").input({target:byId("answer")});
      now += 60000;
      resumeClock();
      assert.equal(practiceClock, null);
      assert.equal(byId(mode + "-time").textContent, "풀이 시간 0분 3초");
      toggle.onclick();
      assert.equal(toggle.textContent, "중지");
      now += 2000;
      if (mode === "topic") setStatus("retry");
      else await field("skip").click();
      assert.equal(toggle.hidden, true);
      assert.equal(byId(mode + "-time").textContent, "풀이 시간 0분 5초");
    }
  })()`);
});

test("study heading shows difficulty and clears verification when browsing history", async () => {
  await boot()(`(async () => {
    await showStudy();
    study.current = { number:99, topic:"SQL", level:"중상", verified:true };
    study.history = [{number:98, topic:"Python", level:"하", grade:"정답"}];
    renderStudy();
    assert.equal(field("number").textContent, "문제 99");
    assert.equal(field("topic").textContent, "SQL");
    assert.equal(field("level-name").textContent, "중상");
    assert.equal(field("meter").children.filter(bar => bar.style.opacity === "1").length, 4);
    assert.equal(field("verified").hidden, false);
    field("prev").onclick();
    assert.equal(field("verified").hidden, true);
    assert.equal(field("level-name").textContent, "하");
    assert.equal(field("topic").textContent, "Python");
  })()`);
});

test("study writing panel keeps editable notes separate from graded work and drafts", async () => {
  await boot()(`(async () => {
    await showStudy();
    const note = () => field("tools").children[0].children[2];
    study.history = [{number:1, prompt:"first",grade:"정답", work:"old work"}];
    study.current = {number:2,prompt:"second",work:"draft"};
    renderStudy();
    assert.equal(note().hidden, false);
    note().value = "second note";
    note().oninput();
    field("prev").onclick();
    assert.equal(note().value, "");
    assert.equal(field("work").value, "old work");
    assert.ok(field("work").readOnly);
    note().value = "first note";
    note().oninput();
    field("return").onclick();
    assert.equal(note().value, "second note");
    assert.equal(field("work").value, "draft");
    assert.equal(field("work").readOnly, false);
  })()`);
});
