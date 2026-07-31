(() => {
  const COG = (window.COG = window.COG || {});
  const STORAGE_KEY = "cog_assess_sessions_v1";
  const DRAFT_KEY = "cog_assess_draft_v1";

  function loadSessions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveSessions(sessions) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  }

  function appendSession(session) {
    const sessions = loadSessions();
    sessions.push(session);
    saveSessions(sessions);
    return sessions;
  }

  function clearSessions() {
    localStorage.removeItem(STORAGE_KEY);
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      return obj && typeof obj === "object" ? obj : null;
    } catch {
      return null;
    }
  }

  function saveDraft(draft) {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }

  function clearDraft() {
    localStorage.removeItem(DRAFT_KEY);
  }

  function makeSessionId() {
    const rand = Math.random().toString(36).slice(2, 6);
    return `${new Date().toISOString()}_${rand}`;
  }

  function toCsv(sessions) {
    const header = [
      "sessionId",
      "createdAt",
      "ageBand",
      "appVersion",
      "attention_score",
      "attention_label",
      "thinking_score",
      "thinking_label",
      "sensory_score",
      "sensory_label",
    ];

    const rows = sessions.map((s) => [
      s.sessionId,
      s.createdAt,
      s.ageBand,
      s.appVersion,
      s.scores?.attention?.score ?? "",
      s.scores?.attention?.label ?? "",
      s.scores?.thinking?.score ?? "",
      s.scores?.thinking?.label ?? "",
      s.scores?.sensory?.score ?? "",
      s.scores?.sensory?.label ?? "",
    ]);

    const escape = (v) => {
      const str = String(v ?? "");
      if (/[,"\n]/.test(str)) return `"${str.replaceAll('"', '""')}"`;
      return str;
    };

    return [header, ...rows].map((r) => r.map(escape).join(",")).join("\n");
  }

  COG.storage = {
    loadSessions,
    saveSessions,
    appendSession,
    clearSessions,
    makeSessionId,
    toCsv,
    loadDraft,
    saveDraft,
    clearDraft,
  };
})();
