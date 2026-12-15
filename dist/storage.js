"use strict";

// The server embeds a consistent snapshot before the existing synchronous UI starts.
const initialStore = location.protocol === "http:" ? document.getElementById("sqlite-state").textContent : "";
const databaseMode = initialStore.startsWith("{");
const learningStorage = databaseMode ? createStorage(JSON.parse(initialStore)) : {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key)
};

function createStorage({ revision, data }) {
  const values = new Map();
  const dirty = new Set();
  const notice = document.getElementById("sync-status");
  const retry = document.getElementById("sync-retry");
  let timer;
  let writing = null;
  let blocked = false;
  const journalKey = "exam-practice-pending-v1";
  const keys = Object.keys(data);
  const migration = revision === 0;
  function browserValue(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  for (const key of keys) {
    const raw = migration ? browserValue(key) : JSON.stringify(data[key]);
    if (raw != null && raw !== "null") {
      try { values.set(key, JSON.stringify(JSON.parse(raw))); }
      catch {
        notice.textContent = "이전 브라우저 기록을 읽을 수 없습니다. 설정에서 백업을 복원하세요.";
        continue;
      }
      if (migration) dirty.add(key);
    }
  }
  function batch(names) {
    return Object.fromEntries([...names].map((key) => [key, JSON.parse(values.get(key) ?? "null")]));
  }
  function journal() {
    try {
      if (!dirty.size) localStorage.removeItem(journalKey);
      else localStorage.setItem(journalKey, JSON.stringify({revision, data:batch(dirty)}));
    } catch {
      notice.textContent = "브라우저 임시 저장 공간이 부족합니다. DB 저장 완료까지 창을 열어 두세요.";
    }
  }
  const pending = browserValue(journalKey);
  if (pending) {
    let previous;
    try { previous = JSON.parse(pending); } catch { previous = null; }
    if (previous?.revision === revision && previous.data) {
      for (const [key, value] of Object.entries(previous.data)) {
        if (!keys.includes(key)) continue;
        values.set(key, JSON.stringify(value));
        dirty.add(key);
      }
    }
  }
  async function send(changes, restore = false) {
    const response = await fetch("/api/learning", {
      method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({revision, data: changes, restore})
    });
    const result = await response.json();
    if (!response.ok) {
      blocked = Boolean(result.conflict);
      throw new Error(result.error || "학습 기록 저장 실패");
    }
    revision = result.revision;
    notice.textContent = result.warning || "이 PC에 저장됨";
    retry.hidden = true;
  }
  async function flush() {
    clearTimeout(timer);
    while (writing) await writing;
    if (blocked) throw new Error("다른 창의 변경 사항을 확인한 뒤 새로고침하세요.");
    if (!dirty.size) return;
    const changes = batch(dirty);
    writing = send(changes).then(() => {
      for (const [key,value] of Object.entries(changes)) {
        if ((values.get(key) ?? "null") === JSON.stringify(value)) dirty.delete(key);
      }
      journal();
    }).finally(() => { writing = null; });
    await writing;
    if (dirty.size) await flush();
  }
  function sync() {
    flush().catch((error) => {
      notice.textContent = error.message;
      retry.hidden = blocked;
    });
  }
  function setItem(key, raw) {
    if (values.get(key) === raw) return;
    values.set(key, raw);
    dirty.add(key);
    notice.textContent = "저장 중…";
    clearTimeout(timer);
    timer = setTimeout(sync, 250);
  }
  retry.onclick = sync;
  window.addEventListener("pagehide", () => { if (dirty.size && !blocked) journal(); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && dirty.size && !blocked) { journal(); sync(); }
  });
  if (dirty.size) timer = setTimeout(sync, 0);
  else notice.textContent = "이 PC의 학습 기록을 불러왔습니다.";
  return {
    getItem: (key) => values.get(key) ?? null, setItem, flush,
    async restore(changes) {
      await flush();
      await send(changes, true);
      try { localStorage.removeItem(journalKey); } catch { /* Storage can be disabled. */ }
      location.reload();
    }
  };
}

// Convert pre-binary grading records in memory, leaving original backup files intact.
function legacyGrade(value) {
  return value === "부분 정답" ? "오답" : value;
}

function upgradeRecord(key, data) {
  if (!data || typeof data !== "object") return data;
  if (key === "exam-practice-v1") {
    for (const entry of Object.values(data.entries || {})) {
      if (entry?.status === "partial") entry.status = "retry";
    }
  } else if (key === "exam-practice-study-v1" || key === "exam-practice-import-v1") {
    const rows = Array.isArray(data) ? data : Array.isArray(data.history) ? data.history : [];
    for (const row of [...rows, data.current]) {
      if (row?.grade) row.grade = legacyGrade(row.grade);
    }
    if (Array.isArray(data.counts) && data.counts.length === 3 &&
        data.counts.every(n => Number.isSafeInteger(n) && n >= 0)) {
      const [right, incomplete, wrong] = data.counts;
      data.counts = [right, incomplete + wrong];
    }
    if (typeof data.notes === "string") data.notes = data.notes.replace(/(번 · [^\n]+ · )부분 정답$/gm, "$1오답");
  } else if (key === "exam-practice-mock-v1") {
    for (const round of [data, ...(Array.isArray(data.archive) ? data.archive : [])]) {
      for (const [i, score] of Object.entries(round?.scores || {})) {
        if (Number.isFinite(score) && score > 0 && score < 5 && Number.isInteger(score * 2)) round.scores[i] = 0;
      }
    }
  } else if (key === "exam-practice-difficulty-v1" && data.rules) {
    delete data.rules.partial;
  }
  return data;
}

function stored(key) {
  try { return upgradeRecord(key, JSON.parse(learningStorage.getItem(key))); }
  catch { return null; }
}
