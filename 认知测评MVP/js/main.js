(() => {
const APP_VERSION = "0.2";

const { $, confirmExit, downloadText, formatTs, setProgress, showScreen } = window.COG.ui;
const { appendSession, clearSessions, loadSessions, makeSessionId, toCsv, loadDraft, saveDraft, clearDraft } = window.COG.storage;
const { buildKidMessage, buildParentAdvice, scoreAttention, scoreSensory, scoreThinking } = window.COG.scoring;
const { runAttention, runThinking, runSensory } = window.COG.tasks;

const state = {
  ageBand: null,
  currentTaskIndex: 0,
  exitRequested: false,
  draft: null, // 草稿：可从中途继续/重做某部分
  latestSession: null,
};

const tasks = [
  {
    key: "attention",
    title: "任务一：注意力",
    hero: "⭐",
    text: [
      "看到 ⭐ 就点一下。",
      "不是 ⭐ 就不要点。",
      "不用追求特别快，稳一点就好。",
    ],
    run: runAttention,
  },
  {
    key: "thinking",
    title: "任务二：思维风格",
    hero: "🧩",
    text: [
      "找不同：点那个“不一样”的图形。",
      "看清楚再点。",
      "点完会自动进入下一题。",
    ],
    run: runThinking,
  },
  {
    key: "sensory",
    title: "任务三：感官通道",
    hero: "👀👂✋",
    text: [
      "分三轮：听一听、看一看、滑一滑。",
      "听觉轮会直接读出三种语气词：咚、叮叮、啾。",
      "滑动轮会直接显示箭头，并提示按箭头方向滑动。",
      "每轮都很短，跟着提示做就行。",
    ],
    run: runSensory,
  },
];

function renderInstructions(task) {
  $("#inst-title").textContent = task.title;
  $("#inst-hero").textContent = task.hero;
  $("#inst-text").innerHTML = `<ul style="margin:0;padding-left:18px;color:rgba(243,255,239,0.88);line-height:1.7;font-size:16px;">${task.text
    .map((t) => `<li>${t}</li>`)
    .join("")}</ul>`;
}

function resetForNewSession() {
  state.currentTaskIndex = 0;
  state.exitRequested = false;
  state.latestSession = null;
  setProgress(0, "进度");
}

function newDraft(ageBand) {
  return {
    draftId: makeSessionId(),
    createdAt: new Date().toISOString(),
    ageBand,
    appVersion: APP_VERSION,
    raw: { attention: [], thinking: [], sensory: [] },
    completed: { attention: false, thinking: false, sensory: false },
  };
}

function ensureDraftForAge(ageBand) {
  const d = loadDraft();
  if (d && d.ageBand === ageBand && d.appVersion === APP_VERSION && d.raw && d.completed) {
    state.draft = d;
    return d;
  }
  const nd = newDraft(ageBand);
  state.draft = nd;
  saveDraft(nd);
  return nd;
}

function getDraftStatusText(d) {
  const a = d.completed.attention ? "已完成" : "未完成";
  const t = d.completed.thinking ? "已完成" : "未完成";
  const s = d.completed.sensory ? "已完成" : "未完成";
  return `任务1 注意力：${a} ｜ 任务2 思维风格：${t} ｜ 任务3 感官通道：${s}`;
}

function showStartMode() {
  const d = ensureDraftForAge(state.ageBand);
  $("#draft-status").textContent = getDraftStatusText(d);
  showScreen("#screen-start-mode");
}

function pruneFromTaskIndex(startIndex) {
  // 从 startIndex 开始重做：清空该任务及其后的原始数据，并把完成状态置为 false
  const d = state.draft;
  const keys = ["attention", "thinking", "sensory"];
  for (let i = startIndex; i < keys.length; i++) {
    d.raw[keys[i]] = [];
    d.completed[keys[i]] = false;
  }
  saveDraft(d);
}

function buildSession(scores) {
  return {
    sessionId: makeSessionId(),
    createdAt: new Date().toISOString(),
    ageBand: state.ageBand,
    appVersion: APP_VERSION,
    device: { ua: navigator.userAgent, screen: [window.screen.width, window.screen.height] },
    scores,
    raw: state.draft?.raw ?? { attention: [], thinking: [], sensory: [] },
  };
}

function renderResults(session) {
  const kid = buildKidMessage(session.scores);
  $("#kid-card").innerHTML = `
    <div class="kid-title">${kid.title}</div>
    <div class="kid-line">${kid.line1}</div>
    <div class="kid-line" style="margin-top:6px;color:rgba(243,255,239,0.80)">${kid.line2}</div>
    <div style="margin-top:10px;color:rgba(243,255,239,0.58);font-size:13px;">本次测评时间：${formatTs(session.createdAt)}</div>
  `;

  const advice = buildParentAdvice(session.scores);
  const a = session.scores.attention;
  const t = session.scores.thinking;
  const s = session.scores.sensory;
  $("#parent-card").innerHTML = `
    <div class="parent-title">家长版（可直接读给家长听）</div>
    <div class="parent-item"><span class="k">注意力模式</span>${a.label} · 命中率 ${Math.round(a.metrics.hitRate * 100)}% · 误报率 ${Math.round(
      a.metrics.falseAlarmRate * 100,
    )}%</div>
    <div class="parent-item"><span class="k">思维风格</span>${t.label} · 正确率 ${Math.round(t.metrics.acc * 100)}% · 反应中位数 ${t.metrics.rtMedian}ms</div>
    <div class="parent-item"><span class="k">优势通道</span>${s.label} · 听觉 ${s.metrics.auditory} · 视觉 ${s.metrics.visual} · 动觉 ${
      s.metrics.kinesthetic
    }</div>
    <div style="height:10px"></div>
    ${advice
      .map(
        (x) =>
          `<div class="parent-item"><span class="k">${x.k}建议</span>${x.v}</div>`,
      )
      .join("")}
    <div style="margin-top:10px;color:rgba(243,255,239,0.60);font-size:13px;">提示：这些标签不是“好/坏”，只是更舒服的学习方式和注意方式。</div>
  `;
}

async function runCurrentTask() {
  const task = tasks[state.currentTaskIndex];
  renderInstructions(task);
  showScreen("#screen-instructions");
}

async function startTaskExecution() {
  const task = tasks[state.currentTaskIndex];
  const stageEl = $("#task-stage");
  $("#footer-hint").textContent = "";
  state.exitRequested = false;
  showScreen("#screen-task");

  try {
    const res = await task.run({
      stageEl,
      ageBand: state.ageBand,
      onProgress: (ratio, label) => setProgress(ratio, label),
      onHint: (t) => ($("#footer-hint").textContent = t),
      onExitRequested: () => state.exitRequested,
    });

    // 写入草稿并落盘：误触/退出后可以从后面继续，也可重做某一段
    state.draft.raw[task.key] = res.raw;
    state.draft.completed[task.key] = true;
    saveDraft(state.draft);

    state.currentTaskIndex++;

    if (state.currentTaskIndex < tasks.length) {
      await runCurrentTask();
      return;
    }

    // 全部完成：计分 + 保存
    const scores = {
      attention: scoreAttention(state.draft.raw.attention, state.ageBand),
      thinking: scoreThinking(state.draft.raw.thinking, state.ageBand),
      sensory: scoreSensory(state.draft.raw.sensory),
    };
    const session = buildSession(scores);
    appendSession(session);
    state.latestSession = session;
    // 完整 session 保存后清掉草稿，避免下次“沿用旧结果”
    clearDraft();
    state.draft = null;

    renderResults(session);
    showScreen("#screen-results");
  } catch (e) {
    if (String(e?.message) === "USER_EXIT") {
      // 退出时不清空草稿：回到“从哪里开始”选择页
      resetForNewSession();
      showStartMode();
      return;
    }
    alert(`运行出错：${e?.message ?? e}`);
    resetForNewSession();
    showStartMode();
  }
}

function openDataDialog() {
  const sessions = loadSessions();
  const list = $("#data-list");
  list.innerHTML = sessions.length
    ? sessions
        .slice()
        .reverse()
        .map((s) => {
          const a = s.scores?.attention?.label ?? "-";
          const t = s.scores?.thinking?.label ?? "-";
          const se = s.scores?.sensory?.label ?? "-";
          return `<div class="data-row">
            <div><b>${formatTs(s.createdAt)}</b> · 年龄段 ${s.ageBand ?? "-"}</div>
            <div style="color:rgba(243,255,239,0.72);margin-top:4px;">注意力：${a} ｜ 思维：${t} ｜ 通道：${se}</div>
          </div>`;
        })
        .join("")
    : `<div class="data-row">还没有记录。</div>`;
  $("#data-dialog").showModal();
}

function bindEvents() {
  const onAgeSelect = async (btn) => {
    state.ageBand = btn.getAttribute("data-age");
    resetForNewSession();
    ensureDraftForAge(state.ageBand);
    showStartMode();
  };
  document.querySelectorAll("[data-age]").forEach((btn) => {
    btn.addEventListener("click", () => onAgeSelect(btn));
    btn.addEventListener("pointerdown", () => onAgeSelect(btn), { passive: true });
  });

  $("#btn-back").addEventListener("click", () => showStartMode());
  $("#btn-start-task").addEventListener("click", () => startTaskExecution());

  $("#btn-exit").addEventListener("click", () => {
    const ok = confirmExit("要退出吗？当前任务的数据不会保存。");
    if (ok) state.exitRequested = true;
  });

  $("#btn-new-session").addEventListener("click", () => {
    resetForNewSession();
    showScreen("#screen-welcome");
  });

  $("#btn-back-to-welcome").addEventListener("click", () => showScreen("#screen-welcome"));

  $("#btn-reset-draft").addEventListener("click", () => {
    const ok = confirmExit("确定从头重来吗？已完成的部分会被清空。");
    if (!ok) return;
    state.draft = newDraft(state.ageBand);
    saveDraft(state.draft);
    $("#draft-status").textContent = getDraftStatusText(state.draft);
    alert("已重置。");
  });

  const startFrom = async (startIndex) => {
    // startIndex: 0/1/2
    if (!state.draft) ensureDraftForAge(state.ageBand);
    pruneFromTaskIndex(startIndex);
    state.currentTaskIndex = startIndex;
    await runCurrentTask();
  };
  $("#btn-start-from-1").addEventListener("click", () => startFrom(0));
  $("#btn-start-from-2").addEventListener("click", () => startFrom(1));
  $("#btn-start-from-3").addEventListener("click", () => startFrom(2));

  $("#btn-view-data").addEventListener("click", () => openDataDialog());
  $("#btn-close-dialog").addEventListener("click", () => $("#data-dialog").close());

  $("#btn-clear-data").addEventListener("click", () => {
    const ok = confirmExit("确定要清空本机所有记录吗？清空后无法恢复。");
    if (!ok) return;
    clearSessions();
    alert("已清空。");
  });

  $("#btn-download-json").addEventListener("click", () => {
    const sessions = loadSessions();
    const name = `cog_sessions_${new Date().toISOString().slice(0, 10)}.json`;
    downloadText(name, JSON.stringify(sessions, null, 2), "application/json;charset=utf-8");
  });

  $("#btn-download-csv").addEventListener("click", () => {
    const sessions = loadSessions();
    const name = `cog_sessions_${new Date().toISOString().slice(0, 10)}.csv`;
    downloadText(name, toCsv(sessions), "text/csv;charset=utf-8");
  });
}

bindEvents();
showScreen("#screen-welcome");

})();
