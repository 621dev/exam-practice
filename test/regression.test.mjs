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
  replaceChildren(...items) { this.children = items; }
  setCustomValidity() {}
  focus() {}
  scrollIntoView() {}
}

// Load the same classic scripts in page order using isolated, in-memory storage.
function boot() {
  const controls = new Map();
  const storage = new Map();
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

test("numeric answers preserve decimals and signs, output separators earn partial credit", async () => {
  await boot()(`(async () => {
    await showStudy();
    const question = { topic: "SQL", prompt: "평균을 쓰시오", title: "평균", answer: "1.5", input: "15" };
    study.current = { ...question };
    await gradeStudy(false);
    assert.equal(study.current.grade, "오답");
    study.current = { ...question, exact: true, answer: "7:9", input: "7 9" };
    await gradeStudy(false);
    assert.equal(study.current.grade, "부분 정답");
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
    byId("self-partial").onclick();
    assert.equal(learningRows(null)[0].grade, "부분 정답");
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
