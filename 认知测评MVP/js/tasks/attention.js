function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

(() => {
  const flashFeedback = window.COG?.ui?.flashFeedback;

  async function runAttention({ stageEl, ageBand, onProgress, onHint, onExitRequested }) {
  stageEl.innerHTML = "";
  const center = document.createElement("div");
  center.className = "center";
  const stim = document.createElement("button");
  stim.className = "stimulus";
  stim.type = "button";
  center.appendChild(stim);
  stageEl.appendChild(center);

  const debug = new URLSearchParams(window.location.search).get("debug") === "1";
  const cfg = ageBand === "A"
    ? { trials: 45, showMs: 950, isiMs: 520 }
    : ageBand === "B"
      ? { trials: 55, showMs: 900, isiMs: 460 }
      : { trials: 65, showMs: 850, isiMs: 420 };
  if (debug) cfg.trials = 12;

  onHint?.("看到⭐就点一下。不是⭐就别点。");

  const distractors = ["🌙", "🔺", "🟦", "🍀"];
  const raw = [];

  let active = false;
  let activeTrial = null;
  let activeStart = 0;

  const onTap = () => {
    if (!active || !activeTrial) return;
    if (activeTrial.clicked) return;
    activeTrial.clicked = true;
    activeTrial.rtMs = Math.round(performance.now() - activeStart);
    flashFeedback(stageEl, activeTrial.stimType === "target", activeTrial.stimType === "target" ? "棒！" : "再试一次");
  };

  stim.addEventListener("click", onTap);
  stim.addEventListener("pointerdown", onTap, { passive: true });

  for (let i = 0; i < cfg.trials; i++) {
    if (onExitRequested?.()) {
      stim.removeEventListener("pointerdown", onTap);
      throw new Error("USER_EXIT");
    }

    onProgress?.((i + 1) / cfg.trials, `任务 1/3 · 注意力 ${i + 1}/${cfg.trials}`);

    const isTarget = Math.random() < 0.4;
    const stimType = isTarget ? "target" : "distractor";
    stim.textContent = isTarget ? "⭐" : pick(distractors);

    active = true;
    activeStart = performance.now();
    activeTrial = {
      trialIndex: i + 1,
      stimType,
      clicked: false,
      rtMs: null,
      timestamp: Math.round(activeStart),
    };

    await sleep(cfg.showMs);

    // 结束本 trial
    active = false;
    stim.textContent = "";
    raw.push(activeTrial);
    activeTrial = null;

    await sleep(cfg.isiMs);
  }

  stim.removeEventListener("click", onTap);
  stim.removeEventListener("pointerdown", onTap);
  onHint?.("完成啦！");

  return { raw };
}

  const COG = (window.COG = window.COG || {});
  COG.tasks = COG.tasks || {};
  COG.tasks.runAttention = runAttention;
})();
