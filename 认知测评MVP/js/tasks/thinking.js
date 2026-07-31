function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shapeSvg(shape, color, size) {
  const s = size === "big" ? 96 : 76;
  const fill = color;
  if (shape === "circle") {
    return `<svg width="${s}" height="${s}" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="38" fill="${fill}"/></svg>`;
  }
  if (shape === "square") {
    return `<svg width="${s}" height="${s}" viewBox="0 0 100 100" aria-hidden="true"><rect x="18" y="18" width="64" height="64" rx="10" fill="${fill}"/></svg>`;
  }
  // triangle
  return `<svg width="${s}" height="${s}" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 14 L88 84 H12 Z" fill="${fill}"/></svg>`;
}

function makeItem(i) {
  const shapes = ["circle", "square", "triangle"];
  const colors = ["#7c5cff", "#4dd7ff", "#2fe3b6", "#ffcc4d"];
  const sizes = ["small", "big"];

  const base = {
    shape: pick(shapes),
    color: pick(colors),
    size: pick(sizes),
  };

  const dimension = pick(["shape", "color", "size"]);
  const odd = { ...base };
  if (dimension === "shape") odd.shape = pick(shapes.filter((x) => x !== base.shape));
  if (dimension === "color") odd.color = pick(colors.filter((x) => x !== base.color));
  if (dimension === "size") odd.size = pick(sizes.filter((x) => x !== base.size));

  // 3 个相同 + 1 个不同
  const options = [base, base, base, odd].map((o, idx) => ({ ...o, idx }));
  // shuffle
  for (let k = options.length - 1; k > 0; k--) {
    const j = Math.floor(Math.random() * (k + 1));
    [options[k], options[j]] = [options[j], options[k]];
  }
  const correctIndex = options.findIndex((o) => o.shape === odd.shape && o.color === odd.color && o.size === odd.size);

  return {
    itemId: `odd_${String(i + 1).padStart(2, "0")}`,
    options,
    correctIndex,
    dimension,
  };
}

(() => {
  const flashFeedback = window.COG?.ui?.flashFeedback;

  async function runThinking({ stageEl, ageBand, onProgress, onHint, onExitRequested }) {
  stageEl.innerHTML = "";
  const center = document.createElement("div");
  center.className = "center";

  const title = document.createElement("div");
  title.style.fontSize = "18px";
  title.style.fontWeight = "900";
  title.style.marginBottom = "10px";
  title.textContent = "找不同：点那个不一样的";

  const grid = document.createElement("div");
  grid.className = "choice-grid";

  center.appendChild(title);
  center.appendChild(grid);
  stageEl.appendChild(center);

  const debug = new URLSearchParams(window.location.search).get("debug") === "1";
  const cfg = ageBand === "A" ? { items: 14, pauseMs: 450 } : ageBand === "B" ? { items: 18, pauseMs: 400 } : { items: 22, pauseMs: 360 };
  if (debug) cfg.items = 6;
  onHint?.("看清楚再点。点完就进入下一题。");

  const raw = [];

  for (let i = 0; i < cfg.items; i++) {
    if (onExitRequested?.()) throw new Error("USER_EXIT");
    onProgress?.((i + 1) / cfg.items, `任务 2/3 · 思维风格 ${i + 1}/${cfg.items}`);

    const item = makeItem(i);
    grid.innerHTML = "";

    const start = performance.now();
    const answer = await new Promise((resolve) => {
      const btns = item.options.map((opt, idx) => {
        const btn = document.createElement("button");
        btn.className = "choice-btn";
        btn.innerHTML = shapeSvg(opt.shape, opt.color, opt.size);
        const commit = () => resolve({ idx, rtMs: Math.round(performance.now() - start), item });
        btn.addEventListener("click", commit);
        btn.addEventListener("pointerdown", commit, { passive: true });
        grid.appendChild(btn);
        return btn;
      });

      // 防止退出后悬挂
      const timer = setInterval(() => {
        if (!onExitRequested?.()) return;
        clearInterval(timer);
        btns.forEach((b) => b.disabled = true);
        resolve({ idx: -1, rtMs: Math.round(performance.now() - start), item, exit: true });
      }, 120);
    });

    if (answer.exit) throw new Error("USER_EXIT");

    const correct = answer.idx === item.correctIndex;
    flashFeedback(stageEl, correct, correct ? "对啦！" : "再试一次");

    raw.push({
      itemId: item.itemId,
      correct,
      rtMs: answer.rtMs,
      meta: { dimension: item.dimension },
    });

    await sleep(cfg.pauseMs);
  }

  return { raw };
}

  const COG = (window.COG = window.COG || {});
  COG.tasks = COG.tasks || {};
  COG.tasks.runThinking = runThinking;
})();
