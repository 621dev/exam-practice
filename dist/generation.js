"use strict";

function variantSource(item) {
  return {
    concept: item.title, prompt: item.prompt?.slice(0, 1500),
    material: item.material?.slice(0, 2500), answer: item.answer?.slice(0, 800)
  };
}

function questionKey(item) {
  const normalizeText = (value) => (value || "").normalize("NFKC").toLowerCase()
    .replace(/[\s\p{P}]+/gu, "").replace(/\d+/g, "#");
  const material = normalizeText(item.material);
  return material.length > 24 ? material : normalizeText(item.prompt) + "|" + material;
}

function knownQuestions() {
  const session = study || stored(studyKey);
  const papers = [...(exam?.archive || []), exam].flatMap((round) => round?.paper || []);
  return [...questions, ...mockQuestions, ...papers, ...(state.draft?.paper || []), ...imported, ...(session?.history || []), session?.current].filter(Boolean);
}

function isDuplicate(question) {
  const key = questionKey(question);
  return knownQuestions().some((item) => questionKey(item) === key);
}

async function generateChecked(task, request) {
  const history = (study || stored(studyKey))?.history || [];
  const recent = [...questions, ...history].filter((item) => item.prompt).slice(-8).map((item) => ({
    prompt: item.prompt.slice(0, 300), material: item.material?.slice(0, 450)
  }));
  const content = { ...request, recent };
  for (let attempt = 0; attempt < 2; attempt++) {
    let question;
    try {
      ({ question } = await api("/api/ai", { task, content }));
    } catch (error) {
      if (attempt || !error.invalidQuestion) throw error;
      content.correction = "필수 항목과 자료형을 확인해 유효한 JSON 객체로 다시 작성하세요.";
      continue;
    }
    if (isDuplicate(question)) {
      content.correction = "기존 문항과 중복됩니다. 구성과 해결 방식을 변경하세요.";
      continue;
    }
    if (task === "study" && question.exact && !question.trace?.length) {
      content.correction = "실행 결과 문제에 단계별 추적표가 필요합니다.";
      continue;
    }
    const check = await api("/api/ai", { task: "verify", content: { ...content, question } });
    if (check.valid === true && !isDuplicate(question)) return { ...question, verified: true };
    content.correction = check.reason || "정답과 풀이를 다시 검산하고 다른 문제를 작성하세요.";
    content.rejected = variantSource(question);
  }
  throw new Error("중복 또는 검증 오류로 문제를 추가하지 못했습니다. 다시 시도하세요.");
}

let prepared = null;

function clearPrepared() {
  prepared = null;
  field("ready").textContent = "";
}

function prepareStudy() {
  if (prepared) return prepared;
  const slot = { index: study.history.length };
  prepared = slot;
  field("ready").textContent = "다음 문제를 준비하고 있습니다.";
  slot.result = buildStudyQuestion().then((question) => {
    if (prepared === slot) {
      field("ready").textContent = "다음 문제 준비 완료";
    }
    return { question };
  }).catch((error) => {
    if (prepared === slot) {
      clearPrepared();
      field("ready").textContent = "준비 실패 · 다음 문제를 누르면 다시 시도합니다.";
    }
    return { error };
  });
  return slot;
}
