import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { runInNewContext } from "node:vm";
import { openLearningStore } from "../store.mjs";
import { secureSettings, apiKey } from "../vault.mjs";

function temporary(t) {
  const path = mkdtempSync(join(tmpdir(), "practice-test-"));
  t.after(() => rmSync(path, {recursive:true, force:true}));
  return pathToFileURL(path + "/");
}

test("SQLite persists across restarts, rejects stale writes and retains a pre-restore backup", (t) => {
  const dir = temporary(t);
  const key = "exam-practice-v1";
  const question = {title:"집계",prompt:"개수",answer:"COUNT",explain:"행 수"};
  const data = { [key]: {index:0,entries:{},generated:[question]} };
  const first = openLearningStore(dir);
  try {
    assert.equal(first.write({revision:0,data}).revision,1);
    assert.equal(first.write({revision:0,data}).conflict,true);
    assert.equal(first.bank()[0].answer,"COUNT");
    assert.equal(first.backups().length,1);
    assert.throws(() => first.backup("../connections.json"));
  } finally { first.close(); }
  const reopened = openLearningStore(dir);
  try {
    assert.deepEqual(reopened.read().data[key],data[key]);
    reopened.write({revision:1,data:{[key]:{index:0,entries:{}}},restore:true});
    assert.equal(reopened.bank().length,0);
    assert.deepEqual(reopened.backup(reopened.backups()[0]).data[key],data[key]);
    assert.throws(() => reopened.write({revision:2,data:{[key]:{generated:[null]}}}));
    assert.equal(reopened.read().revision,2);
  } finally { reopened.close(); }
});

test("Windows user encryption protects legacy keys and supports subsequent edits", {skip:process.platform !== "win32"}, async (t) => {
  const dir = temporary(t);
  const key = randomUUID();
  const settings = await secureSettings({profiles:[{name:"test",key}]},dir);
  const saved = readFileSync(new URL("connections.json",dir),"utf8");
  assert.equal(saved.includes(key),false);
  assert.equal(await apiKey(settings.profiles[0]) === key,true);
  const next = await secureSettings(settings,dir);
  assert.equal(next.profiles[0].encryptedKey,settings.profiles[0].encryptedKey);
});

test("first browser migrates once and a second browser reads the committed records", async (t) => {
  const dir = temporary(t);
  const db = openLearningStore(dir);
  const key = "exam-practice-v1";
  const source = readFileSync(new URL("../dist/storage.js", import.meta.url), "utf8");
  function browser(answer) {
    const legacy = new Map([[key, JSON.stringify({index:0, entries:{0:{answer}}})]]);
    const initial = {textContent:JSON.stringify(db.read())};
    return runInNewContext(source + "\nlearningStorage", {
      window:{addEventListener() {}}, location:{protocol:"http:"},
      document:{addEventListener() {}, getElementById:(id) => id === "sqlite-state" ? initial : {}},
      localStorage:{getItem:(name) => legacy.get(name), removeItem:(name) => legacy.delete(name)},
      setTimeout, clearTimeout,
      fetch: async (url, options) => {
        const result = db.write(JSON.parse(options.body));
        return {ok:!result.conflict, json:async () => result};
      }
    });
  }
  try {
    const first = browser("original");
    await first.flush();
    const second = browser("older");
    assert.equal(JSON.parse(second.getItem(key)).entries[0].answer, "original");
    second.setItem(key, JSON.stringify({index:0,entries:{}}));
    await second.flush();
    first.setItem(key, JSON.stringify({index:1,entries:{}}));
    await assert.rejects(first.flush(), /다른 창/);
    assert.equal(db.read().data[key].index,0);
  } finally { db.close(); }
});
