"use strict";

let catalog = [];

async function openBank() {
  const status = byId("bank-status");
  status.textContent = "문제 목록을 불러오는 중…";
  try {
    const extra = [];
    if (databaseMode) {
      await learningStorage.flush();
      extra.push(...await api("/api/learning", { action: "bank" }));
    } else {
      extra.push(...learningRows(study || stored(studyKey)).filter((row) => row.source === "맞춤" || row.verified));
    }
    const builtins = questions.map((item, index) => ({
      ...item, source: index < questions.length - (state.generated?.length || 0) ? "기본 연습" : "주제별 AI",
      index, number: index + 1
    }));
    const mocks = mockQuestions.map((item, index) => ({
      ...item, source: "기본 모의고사", number: index + 1, title: item.prompt
    }));
    const unique = new Map();
    for (const item of [...builtins, ...mocks, ...extra]) {
      const key = JSON.stringify([item.prompt, item.material || ""]);
      if (!unique.has(key)) unique.set(key, item);
    }
    catalog = [...unique.values()];
    const sources = new Set(catalog.map((item) => item.source));
    byId("bank-source").replaceChildren(new Option("전체", ""), ...Array.from(sources, (source) => new Option(source, source)));
    renderBank();
  } catch (error) {
    status.textContent = error.message;
  }
}

function renderBank() {
  const query = byId("bank-query").value.trim().toLowerCase();
  const source = byId("bank-source").value;
  const matches = catalog.filter((item) => (!source || item.source === source) &&
    [item.topic, item.title, item.prompt, item.material].join(" ").toLowerCase().includes(query));
  byId("bank-status").textContent = matches.length + "문제";
  byId("bank-list").replaceChildren(...matches.map((item) => {
    const details = document.createElement("details");
    details.append(element("summary", [item.source, item.number + "번", item.topic, item.title].filter(Boolean).join(" · ")));
    if (item.prompt !== item.title) details.append(element("p", item.prompt));
    if (item.material) details.append(element("pre", item.material));
    const practice = element("button", "주제별 연습에서 풀기");
    practice.onclick = () => {
      let index = questions.findIndex((question) => question.prompt === item.prompt && (question.material || "") === (item.material || ""));
      if (index < 0) {
        const { title, prompt, material, answer, explain, hint, aliases, verified } = item;
        addGeneratedQuestion({ title, prompt, material, answer, explain, aliases, verified,
          hint: hint || "등록된 힌트가 없습니다.", manual: true, topic: questionTopic(item), originLabel: item.source + " " + item.number + "번" });
        index = questions.length - 1;
      }
      topicFilter.value = state.topic = "전체";
      showMode(false);
      navigate(index);
    };
    details.append(practice);
    return details;
  }));
}

byId("bank-mode").onclick = () => openLearning("bank");
byId("bank-query").oninput = renderBank;
byId("bank-source").onchange = renderBank;

async function loadBackups() {
  try {
    await learningStorage.flush();
    const names = await api("/api/learning", { action: "backups" });
    byId("auto-panel").hidden = false;
    try { byId("legacy-load").hidden = !localStorage.getItem(storageKey); } catch { byId("legacy-load").hidden = true; }
    byId("auto-list").replaceChildren(...names.map((name) =>
      new Option(new Date(Number(name.slice(0, 13))).toLocaleString("ko-KR"), name)));
    byId("auto-restore").disabled = !names.length;
  } catch (error) {
    byId("data-status").textContent = error.message;
  }
}

byId("legacy-load").onclick = (event) => run(event.currentTarget, byId("data-status"), async () => {
  const data = Object.fromEntries(backupKeys().map((key) => [key, JSON.parse(localStorage.getItem(key))]));
  await restore(data);
  return "";
});

byId("auto-restore").onclick = (event) => run(event.currentTarget, byId("data-status"), async () => {
  const backup = await api("/api/learning", { action: "read", name: byId("auto-list").value });
  await restore(backup.data);
  return "";
});
