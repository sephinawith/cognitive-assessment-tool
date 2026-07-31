function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

const flashFeedback = window.COG?.ui?.flashFeedback;

function makeAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const playTone = async (freq, ms = 380, type = "sine", gainValue = 0.08) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = freq;
    o.type = type;
    g.gain.value = gainValue;
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    await sleep(ms);
    o.stop();
  };

  const speakWord = async (text) => {
    if (!("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance === "undefined") {
      return false;
    }
    return await new Promise((resolve) => {
      try {
        const synth = window.speechSynthesis;
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = "zh-CN";
        utter.rate = 0.9;
        utter.pitch = 1.0;
        utter.volume = 1.0;
        utter.onend = () => resolve(true);
        utter.onerror = () => resolve(false);
        synth.speak(utter);
      } catch {
        resolve(false);
      }
    });
  };

  const fallbackCue = async (key) => {
    // 兼容回退：如果浏览器不支持语音播报，再退回到辨识度较高的提示音
    if (key === "dong") {
      await playTone(220, 460, "triangle", 0.11);
      return;
    }
    if (key === "dingding") {
      await playTone(640, 140, "sine", 0.09);
      await sleep(120);
      await playTone(640, 140, "sine", 0.09);
      return;
    }
    if (key === "jiu") {
      await playTone(920, 120, "square", 0.06); // 啾一声：高、尖、短
      await sleep(40);
      await playTone(1080, 90, "square", 0.05);
    }
  };

  const playCue = async (key) => {
    const textMap = {
      dong: "咚",
      dingding: "叮叮",
      jiu: "啾",
    };
    const spoken = await speakWord(textMap[key] ?? "");
    if (!spoken) {
      await fallbackCue(key);
    }
  };

  return { ctx, playTone, playCue };
}

async function unlockAudio(stageEl, ctx, onExitRequested) {
  // 许多平板/浏览器会阻止“非用户手势”播放声音，所以这里显式要一次点击
  stageEl.innerHTML = "";
  const center = document.createElement("div");
  center.className = "center";
  const btn = document.createElement("button");
  btn.className = "stimulus";
  btn.type = "button";
  btn.style.fontSize = "44px";
  btn.textContent = "点一下开启声音";
  center.appendChild(btn);

  const tip = document.createElement("div");
  tip.style.marginTop = "10px";
  tip.style.color = "rgba(243,255,239,0.74)";
  tip.style.fontSize = "14px";
  tip.textContent = "如果还是没声音：检查平板音量/静音键。";
  center.appendChild(tip);
  stageEl.appendChild(center);

  await new Promise((resolve) => {
    const commit = () => resolve();
    btn.addEventListener("click", commit, { once: true });
    btn.addEventListener("pointerdown", commit, { once: true, passive: true });
    const timer = setInterval(() => {
      if (!onExitRequested?.()) return;
      clearInterval(timer);
      resolve();
    }, 120);
  });

  try {
    if (ctx.state === "suspended") await ctx.resume();
  } catch {
    // 忽略：后续仍会继续跑，只是可能没有声音
  }
}

async function askChoice({ stageEl, prompt, choices, correctKey, onExitRequested }) {
  stageEl.innerHTML = "";
  const center = document.createElement("div");
  center.className = "center";

  const title = document.createElement("div");
  title.style.fontSize = "18px";
  title.style.fontWeight = "900";
  title.style.marginBottom = "10px";
  title.textContent = prompt;
  title.style.color = "rgba(243,255,239,0.92)";

  const grid = document.createElement("div");
  grid.className = "choice-grid";

  center.appendChild(title);
  center.appendChild(grid);
  stageEl.appendChild(center);

  const start = performance.now();
  return await new Promise((resolve) => {
    const btns = choices.map((c) => {
      const btn = document.createElement("button");
      btn.className = "choice-btn";
      btn.textContent = c.label;
      const commit = () => resolve({ key: c.key, rtMs: Math.round(performance.now() - start) });
      btn.addEventListener("click", commit);
      btn.addEventListener("pointerdown", commit, { passive: true });
      grid.appendChild(btn);
      return btn;
    });

    const timer = setInterval(() => {
      if (!onExitRequested?.()) return;
      clearInterval(timer);
      btns.forEach((b) => (b.disabled = true));
      resolve({ key: "__EXIT__", rtMs: Math.round(performance.now() - start) });
    }, 120);
  });
}

async function previewAuditory({ stageEl, audio, onExitRequested }) {
  stageEl.innerHTML = "";
  const center = document.createElement("div");
  center.className = "center";

  const wrap = document.createElement("div");
  wrap.style.width = "min(720px, 92vw)";

  const title = document.createElement("div");
  title.style.fontSize = "20px";
  title.style.fontWeight = "900";
  title.style.marginBottom = "10px";
  title.textContent = "先试听三种声音";
  title.style.color = "rgba(243,255,239,0.92)";

  const tip = document.createElement("div");
  tip.style.color = "rgba(243,255,239,0.76)";
  tip.style.fontSize = "15px";
  tip.style.lineHeight = "1.7";
  tip.style.marginBottom = "14px";
  tip.textContent = "先点一遍，记住它们的样子：咚、叮叮、啾。记住后再开始正式题。";

  const grid = document.createElement("div");
  grid.className = "choice-grid";

  const items = [
    { key: "dong", label: "咚" },
    { key: "dingding", label: "叮叮" },
    { key: "jiu", label: "啾" },
  ];

  for (const item of items) {
    const btn = document.createElement("button");
    btn.className = "choice-btn";
    btn.textContent = item.label;
    const play = async () => {
      btn.disabled = true;
      await audio.playCue(item.key);
      await sleep(120);
      btn.disabled = false;
    };
    btn.addEventListener("click", play);
    grid.appendChild(btn);
  }

  const startBtn = document.createElement("button");
  startBtn.className = "primary-btn";
  startBtn.style.marginTop = "16px";
  startBtn.textContent = "我记住了，开始正式题";

  wrap.appendChild(title);
  wrap.appendChild(tip);
  wrap.appendChild(grid);
  wrap.appendChild(startBtn);
  center.appendChild(wrap);
  stageEl.appendChild(center);

  await new Promise((resolve) => {
    const commit = () => resolve();
    startBtn.addEventListener("click", commit, { once: true });
    startBtn.addEventListener("pointerdown", commit, { once: true, passive: true });
    const timer = setInterval(() => {
      if (!onExitRequested?.()) return;
      clearInterval(timer);
      resolve("__EXIT__");
    }, 120);
  });

  if (onExitRequested?.()) throw new Error("USER_EXIT");
}

async function showBig(stageEl, text, ms) {
  stageEl.innerHTML = "";
  const center = document.createElement("div");
  center.className = "center";
  const box = document.createElement("div");
  box.className = "stimulus";
  box.textContent = text;
  center.appendChild(box);
  stageEl.appendChild(center);
  await sleep(ms);
}

async function runAuditory({ stageEl, items, onExitRequested }) {
  const audio = makeAudio();
  const mapping = [
    { key: "dong", label: "咚" },
    { key: "dingding", label: "叮叮" },
    { key: "jiu", label: "啾" },
  ];
  const raw = [];

  // 关键：先要一次点击来“解锁”音频
  await unlockAudio(stageEl, audio.ctx, onExitRequested);
  await showBig(stageEl, "🎧", 220);
  await previewAuditory({ stageEl, audio, onExitRequested });

  for (let i = 0; i < items; i++) {
    if (onExitRequested?.()) throw new Error("USER_EXIT");

    const correct = pick(mapping);
    await showBig(stageEl, "听一听", 380);
    await audio.playCue(correct.key);
    await sleep(220);

    // 生成 3 选项（打乱）
    const choices = [...mapping].sort(() => Math.random() - 0.5);
    const ans = await askChoice({
      stageEl,
      prompt: "你听到的是哪一个声音？",
      choices,
      correctKey: correct.key,
      onExitRequested,
    });
    if (ans.key === "__EXIT__") throw new Error("USER_EXIT");

    const ok = ans.key === correct.key;
    flashFeedback(stageEl, ok, ok ? "对啦！" : "再试一次");
    raw.push({ round: "auditory", itemId: `a_${i + 1}`, correct: ok, rtMs: ans.rtMs, meta: { correctKey: correct.key } });
    await sleep(360);
  }

  await audio.ctx.close();
  return raw;
}

async function runVisual({ stageEl, items, onExitRequested }) {
  const stimuli = [
    { key: "star", show: "⭐" },
    { key: "moon", show: "🌙" },
    { key: "leaf", show: "🍀" },
  ];
  const raw = [];
  for (let i = 0; i < items; i++) {
    if (onExitRequested?.()) throw new Error("USER_EXIT");

    const correct = pick(stimuli);
    await showBig(stageEl, correct.show, 650);
    await sleep(220);

    const choices = [...stimuli].sort(() => Math.random() - 0.5).map((s) => ({ key: s.key, label: s.show }));
    const ans = await askChoice({ stageEl, prompt: "刚才看到的是哪一个？", choices, correctKey: correct.key, onExitRequested });
    if (ans.key === "__EXIT__") throw new Error("USER_EXIT");

    const ok = ans.key === correct.key;
    flashFeedback(stageEl, ok, ok ? "棒！" : "再试一次");
    raw.push({ round: "visual", itemId: `v_${i + 1}`, correct: ok, rtMs: ans.rtMs, meta: { correctKey: correct.key } });
    await sleep(320);
  }
  return raw;
}

async function runKinesthetic({ stageEl, items, onExitRequested }) {
  const dirs = [
    { key: "left", arrow: "⬅️" },
    { key: "right", arrow: "➡️" },
    { key: "up", arrow: "⬆️" },
    { key: "down", arrow: "⬇️" },
  ];
  const raw = [];

  for (let i = 0; i < items; i++) {
    if (onExitRequested?.()) throw new Error("USER_EXIT");

    const correct = pick(dirs);
    stageEl.innerHTML = "";
    const center = document.createElement("div");
    center.className = "center";
    center.style.gap = "12px";

    const title = document.createElement("div");
    title.style.fontSize = "18px";
    title.style.fontWeight = "900";
    title.style.color = "rgba(243,255,239,0.92)";
    title.textContent = "按箭头方向滑动";

    const arrowBox = document.createElement("div");
    arrowBox.className = "stimulus";
    arrowBox.textContent = correct.arrow;
    arrowBox.style.fontSize = "108px";

    const hint = document.createElement("div");
    hint.style.fontSize = "16px";
    hint.style.color = "rgba(243,255,239,0.76)";
    hint.textContent = "把手指顺着箭头滑一下";

    center.appendChild(title);
    center.appendChild(arrowBox);
    center.appendChild(hint);
    stageEl.appendChild(center);

    await sleep(220);
    const start = performance.now();

    const ans = await new Promise((resolve) => {
      let down = null;
      const onDown = (e) => {
        down = { x: e.clientX, y: e.clientY };
      };
      const onUp = (e) => {
        if (!down) return;
        const dx = e.clientX - down.x;
        const dy = e.clientY - down.y;
        const ax = Math.abs(dx);
        const ay = Math.abs(dy);
        let key = "none";
        if (Math.max(ax, ay) < 40) key = "none";
        else if (ax > ay) key = dx > 0 ? "right" : "left";
        else key = dy > 0 ? "down" : "up";
        cleanup();
        resolve({ key, rtMs: Math.round(performance.now() - start) });
      };
      const timer = setInterval(() => {
        if (!onExitRequested?.()) return;
        clearInterval(timer);
        cleanup();
        resolve({ key: "__EXIT__", rtMs: Math.round(performance.now() - start) });
      }, 120);

      const cleanup = () => {
        center?.removeEventListener("pointerdown", onDown);
        center?.removeEventListener("pointerup", onUp);
        clearInterval(timer);
      };

      center?.addEventListener("pointerdown", onDown, { passive: true });
      center?.addEventListener("pointerup", onUp, { passive: true });
    });

    if (ans.key === "__EXIT__") throw new Error("USER_EXIT");

    const ok = ans.key === correct.key;
    flashFeedback(stageEl, ok, ok ? "对啦！" : "再试一次");
    raw.push({ round: "kinesthetic", itemId: `k_${i + 1}`, correct: ok, rtMs: ans.rtMs, meta: { correctKey: correct.key } });
    await sleep(340);
  }

  return raw;
}

(() => {
  async function runSensory({ stageEl, ageBand, onProgress, onHint, onExitRequested }) {
  const debug = new URLSearchParams(window.location.search).get("debug") === "1";
  const cfg = ageBand === "A" ? { per: 5 } : ageBand === "B" ? { per: 6 } : { per: 7 };
  if (debug) cfg.per = 2;
  const raw = [];

  onHint?.("分三轮：听一听、看一看、滑一滑。");

  onProgress?.(0.02, "任务 3/3 · 感官通道 1/3（听觉）");
  raw.push(...(await runAuditory({ stageEl, items: cfg.per, onExitRequested })));

  onProgress?.(0.36, "任务 3/3 · 感官通道 2/3（视觉）");
  raw.push(...(await runVisual({ stageEl, items: cfg.per, onExitRequested })));

  onProgress?.(0.70, "任务 3/3 · 感官通道 3/3（动觉）");
  raw.push(...(await runKinesthetic({ stageEl, items: cfg.per, onExitRequested })));

  onProgress?.(1.0, "任务 3/3 · 完成");
  return { raw };
}

  const COG = (window.COG = window.COG || {});
  COG.tasks = COG.tasks || {};
  COG.tasks.runSensory = runSensory;
})();
