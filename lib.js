// Shared helpers for popup and options pages.
const PF = (() => {
  const DAY = 86400000;
  const send = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, res));
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  function fmtDur(ms) {
    const m = Math.round(ms / 60000);
    if (m < 60) return m + "m";
    return Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m";
  }
  function fmtClock(ms) {
    const t = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
  }
  function startOfDay(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  // Stats over the last `days` days (including today).
  function stats(history, days) {
    const today = startOfDay(Date.now());
    const from = today - (days - 1) * DAY;
    const items = history.filter((h) => h.start >= from);
    const answered = items.filter((h) => h.met !== null);
    const met = answered.filter((h) => h.met).length;
    const perDay = Array.from({ length: days }, (_, i) => ({ day: from + i * DAY, ms: 0, n: 0 }));
    for (const h of items) {
      const i = Math.floor((startOfDay(h.start) - from) / DAY);
      if (perDay[i]) {
        perDay[i].ms += h.ms;
        perDay[i].n++;
      }
    }
    const group = (key) => {
      const map = {};
      for (const h of items) {
        const k = h[key] || "untagged";
        (map[k] ||= { key: k, ms: 0, n: 0, met: 0, answered: 0 });
        map[k].ms += h.ms;
        map[k].n++;
        if (h.met !== null) {
          map[k].answered++;
          if (h.met) map[k].met++;
        }
      }
      return Object.values(map).sort((a, b) => b.ms - a.ms);
    };
    return {
      items,
      sessions: items.length,
      ms: items.reduce((a, h) => a + h.ms, 0),
      metRate: answered.length ? Math.round((met / answered.length) * 100) : null,
      perDay,
      byTag: group("tag"),
      bySite: group("domain")
    };
  }

  function bars(el, perDay, labelFmt) {
    const max = Math.max(1, ...perDay.map((d) => d.ms));
    el.innerHTML = perDay
      .map((d) => {
        const h = Math.round((d.ms / max) * 100);
        const date = new Date(d.day);
        return `<div class="bar" title="${date.toLocaleDateString()} · ${d.n} sessions · ${fmtDur(d.ms)}">
          <div class="fill" style="height:${d.ms ? Math.max(4, h) : 0}%"></div>
          <span>${esc(labelFmt(date))}</span></div>`;
      })
      .join("");
  }

  const get = (keys) => chrome.storage.local.get(keys);
  return { DAY, send, esc, fmtDur, fmtClock, stats, bars, get, startOfDay };
})();
