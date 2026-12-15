import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, unlinkSync } from "node:fs";
import { randomUUID } from "node:crypto";

const keys = ["exam-practice-v1", "exam-practice-study-v1", "exam-practice-mock-v1",
  "exam-practice-difficulty-v1", "exam-practice-import-v1"];

export function openLearningStore(directory) {
  const folder = new URL("backups/", directory);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(new URL("learning.sqlite", directory));
  db.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS records (name TEXT PRIMARY KEY, content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS questions (source TEXT, number INTEGER, content TEXT NOT NULL,
      PRIMARY KEY(source, number));
    CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL);
    INSERT OR IGNORE INTO metadata VALUES (1, 0);
  `);
  const revision = () => db.prepare("SELECT revision FROM metadata WHERE id=1").get().revision;
  function read() {
    const data = Object.fromEntries(keys.map((key) => [key, null]));
    for (const row of db.prepare("SELECT * FROM records").all()) data[row.name] = JSON.parse(row.content);
    return { revision: revision(), data };
  }
  function backups() {
    return readdirSync(folder).filter((name) => /^\d{13}-\d+\.json$/.test(name)).sort().reverse();
  }
  function backup(name) {
    if (!backups().includes(name)) throw new Error("백업 파일을 찾을 수 없습니다.");
    return JSON.parse(readFileSync(new URL(name, folder), "utf8"));
  }
  function checkpoint(force) {
    const names = backups();
    const now = Date.now();
    if (!force && names.length && now - Number(names[0].slice(0, 13)) < 3600000) return;
    const snapshot = read();
    if (!snapshot.data[keys[0]]) return;
    const temp = new URL(randomUUID() + ".tmp", folder);
    writeFileSync(temp, JSON.stringify({version: 1, data: snapshot.data}), {mode: 0o600});
    renameSync(temp, new URL(`${now}-${snapshot.revision}.json`, folder));
    for (const old of backups().slice(20)) unlinkSync(new URL(old, folder));
  }
  const insert = db.prepare("INSERT OR REPLACE INTO questions VALUES (?, ?, ?)");
  function indexQuestions(key, record, previous) {
    const add = (source, number, item) => {
      const { title, prompt, material, hint, answer, explain, topic, level, exact, trace, verified } = item;
      if (!prompt || !answer) return;
      insert.run(source, number, JSON.stringify({title, prompt, material, hint, answer, explain, topic, level, exact, trace, verified}));
    };
    if (key === keys[0]) {
      if (JSON.stringify(record?.generated) === JSON.stringify(previous?.generated)) return;
      db.exec("DELETE FROM questions WHERE source='주제별 AI'");
      record?.generated?.forEach((item, index) => add("주제별 AI", index + 1, item));
    }
    if (key === keys[1]) {
      if (JSON.stringify(record?.history) === JSON.stringify(previous?.history)) return;
      db.exec("DELETE FROM questions WHERE source='맞춤'");
      record?.history?.forEach((item) => add("맞춤", item.number, item));
    }
    if (key === keys[2]) {
      if (!record?.submitted && !previous?.submitted && JSON.stringify(record?.archive) === JSON.stringify(previous?.archive)) return;
      db.exec("DELETE FROM questions WHERE source LIKE '모의고사 %'");
      for (const round of [...(record?.archive || []), record]) {
        if (round?.submitted) round.paper?.forEach((item, index) => add("모의고사 " + round.round + "회", index + 1, item));
      }
    }
  }
  function write({revision: expected, data, restore = false}) {
    if (!data || !Object.keys(data).length || Object.keys(data).some((key) => !keys.includes(key))) {
      throw new Error("학습 데이터 항목이 올바르지 않습니다.");
    }
    if (expected !== revision()) return { conflict: true, error: "다른 창에서 학습 기록을 변경했습니다. 현재 기록을 JSON으로 백업한 뒤 새로고침하세요." };
    if (restore) checkpoint(true);
    let finishedExam = false;
    db.exec("BEGIN IMMEDIATE");
    try {
      const put = db.prepare("INSERT OR REPLACE INTO records VALUES (?, ?)");
      for (const [key, value] of Object.entries(data)) {
        const content = JSON.stringify(value);
        const raw = db.prepare("SELECT content FROM records WHERE name=?").get(key)?.content;
        if (raw === content) continue;
        const previous = raw ? JSON.parse(raw) : null;
        if (key === keys[2] && value?.submitted && !previous?.submitted) finishedExam = true;
        put.run(key, content);
        indexQuestions(key, value, previous);
      }
      db.exec("UPDATE metadata SET revision=revision+1 WHERE id=1; COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    let warning = "";
    try { checkpoint(finishedExam && !restore); } catch { warning = "학습 기록은 저장했지만 자동 백업을 만들지 못했습니다."; }
    return { revision: revision(), warning };
  }
  return {
    read, write, backups, backup, close: () => db.close(),
    bank: () => db.prepare("SELECT * FROM questions ORDER BY source, number").all()
      .map(({source, number, content}) => ({source, number, ...JSON.parse(content)}))
  };
}
