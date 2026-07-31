(() => {
  const COG = (window.COG = window.COG || {});

  function $(sel) {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`找不到元素: ${sel}`);
    return el;
  }

  function showScreen(id) {
    const screens = document.querySelectorAll(".screen");
    screens.forEach((s) => s.classList.add("hidden"));
    $(id).classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function setProgress(ratio, labelText) {
    const fill = $("#progress-fill");
    const label = $("#progress-label");
    fill.style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;
    if (labelText) label.textContent = labelText;
  }

  function flashFeedback(stageEl, ok, text) {
    const el = document.createElement("div");
    el.className = `feedback ${ok ? "ok" : "bad"}`;
    el.textContent = text ?? (ok ? "棒" : "再试一次");
    stageEl.appendChild(el);
    setTimeout(() => el.remove(), 520);
  }

  function downloadText(filename, content, mime = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 800);
  }

  function formatTs(iso) {
    try {
      const d = new Date(iso);
      const pad = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch {
      return iso;
    }
  }

  function confirmExit(message) {
    return window.confirm(message);
  }

  COG.ui = { $, showScreen, setProgress, flashFeedback, downloadText, formatTs, confirmExit };
})();
