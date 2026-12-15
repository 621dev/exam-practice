"use strict";

let editing = "";
const serverAvailable = location.protocol === "http:";
const settingsMessage = byId("settings-message");
const aiMessage = byId("ai-message");
const localOnly = "AI 연결을 사용하려면 node server.mjs를 실행하고 표시된 로컬 주소를 여세요.";

async function api(path, payload) {
  if (!serverAvailable) throw new Error(localOnly);
  const response = await fetch(path, payload === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { invalidQuestion: data.invalidQuestion });
  if (path === "/api/settings" && payload) clearPrepared();
  return data;
}

async function run(button, message, action) {
  button.disabled = true;
  message.textContent = "처리 중…";
  try {
    message.textContent = await action();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

function edit(profile) {
  editing = profile?.id || "";
  byId("connection-title").textContent = profile ? "연결 수정" : "새 연결";
  byId("connection-name").value = profile?.name || "";
  byId("connection-kind").value = profile?.kind || "api";
  byId("connection-url").value = profile?.url || "";
  byId("connection-model").value = profile?.model || "";
  byId("connection-key").value = "";
  byId("connection-key").placeholder = profile?.hasKey ? "비워 두면 기존 키 유지" : "키가 필요한 서버만 입력";
  byId("connection-clear").checked = false;
  byId("clear-label").hidden = !profile?.hasKey;
  showConnectionFields();
}

function showConnectionFields() {
  const codex = byId("connection-kind").value === "codex";
  byId("api-fields").hidden = codex;
  byId("api-fields").disabled = codex;
  byId("codex-help").hidden = !codex;
}

byId("connection-kind").addEventListener("change", showConnectionFields);

function updateConnections(data) {
  const list = byId("connections");
  list.replaceChildren();
  if (!data.profiles.length) list.textContent = "저장된 연결이 없습니다.";
  for (const profile of data.profiles) {
    const item = document.createElement("li");
    item.className = "connection";
    const title = document.createElement("span");
    title.textContent = `${profile.name} · ${profile.kind === "codex" ? "ChatGPT 구독" : profile.model}`;
    item.append(title);
    const actions = {
      "수정": () => edit(profile),
      "테스트": (button) => run(button, settingsMessage, async () => {
        const result = await api("/api/ai", { task: "test", id: profile.id });
        return profile.kind === "codex" ? result.text : `${profile.name} 연결 성공`;
      }),
      "삭제": (button) => {
        if (!confirm(`“${profile.name}” 연결과 저장된 키를 삭제할까요?`)) return;
        run(button, settingsMessage, async () => {
          updateConnections(await api("/api/settings", { action: "delete", id: profile.id }));
          if (editing === profile.id) edit();
          return "연결을 삭제했습니다.";
        });
      }
    };
    for (const [label, action] of Object.entries(actions)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", () => action(button));
      item.append(button);
    }
    list.append(item);
  }
  for (const task of ["generate", "feedback", "verify"]) {
    const select = byId(`${task}-route`);
    select.replaceChildren(new Option(task === "verify" ? "문제 생성 연결로 검증" : "사용 안 함", ""), ...data.profiles.map((profile) => new Option(profile.name, profile.id)));
    select.value = data[task] || "";
  }
}

byId("settings-toggle").addEventListener("click", async () => {
  const page = byId("settings-page");
  stopClock();
  page.hidden = !page.hidden;
  byId("practice-page").hidden = !page.hidden;
  byId("settings-toggle").textContent = page.hidden ? "설정" : "문제 풀이";
  byId("difficulty-interval").value = difficultyInterval;
  byId("difficulty-status").textContent = "";
  if (page.hidden) {
    resumeClock();
    if (libraryModes.includes(state.mode)) return byId(state.mode + "-page").querySelector("h1").focus();
    if (!byId("study-page").hidden) return byId("study-title").focus();
    return byId(byId("mock-page").hidden ? "title" : "mock-title").focus();
  }
  byId("settings-title").focus();
  loadRuleFields();
  if (databaseMode) loadBackups();
  await run(byId("settings-toggle"), settingsMessage, async () => {
    updateConnections(await api("/api/settings"));
    return "";
  });
});

byId("new-connection").addEventListener("click", () => edit());
byId("connection-form").addEventListener("submit", (event) => {
  event.preventDefault();
  run(event.submitter, settingsMessage, async () => {
    updateConnections(await api("/api/settings", {
      action: "profile", id: editing, name: byId("connection-name").value,
      kind: byId("connection-kind").value,
      url: byId("connection-url").value, model: byId("connection-model").value,
      key: byId("connection-key").value, clear: byId("connection-clear").checked
    }));
    edit();
    return "연결을 저장했습니다.";
  });
});
byId("routing-form").addEventListener("submit", (event) => {
  event.preventDefault();
  run(event.submitter, settingsMessage, async () => {
    updateConnections(await api("/api/settings", {
      action: "routing", generate: byId("generate-route").value, feedback: byId("feedback-route").value,
      verify: byId("verify-route").value
    }));
    return "용도 설정을 저장했습니다.";
  });
});

byId("ai-generate").addEventListener("click", (event) => {
  const topic = topicFilter.value;
  run(event.currentTarget, aiMessage, async () => {
    const question = await generateChecked("generate", {
      topic: byId("ai-topic").value.trim() || topic, difficulty: byId("ai-difficulty").value
    });
    addGeneratedQuestion({ ...question, topic });
    if (topicFilter.value === topic && !visibleQuestions().includes(state.index)) navigate(questions.length - 1);
    return `생성한 문제를 ${topic === "전체" ? "전체" : topic} 목록에 추가했습니다.`;
  });
});
byId("ai-feedback").addEventListener("click", (event) => {
  const index = state.index;
  const answer = byId("answer").value.trim();
  if (!visibleQuestions().includes(index) || !answer) {
    aiMessage.textContent = "피드백을 받으려면 답안을 입력하세요.";
    return;
  }
  const { title, prompt, material, answer: expected } = questions[index];
  run(event.currentTarget, aiMessage, async () => {
    const data = await api("/api/ai", { task: "feedback", content: { title, prompt, material, expected, answer } });
    return state.index === index && byId("answer").value.trim() === answer ? data.text : "";
  });
});
