// Pause First — content script. Runs on every http(s) page, but only shows UI
// on sites the user listed (the background decides which domain matches).
(() => {
  if (window.top !== window || window.__pauseFirstLoaded) return;
  window.__pauseFirstLoaded = true;

  let hostEl = null; // element holding our shadow root
  let root = null;
  let mode = null; // "prompt" | "checkin" | "pill" | null
  let state = null;
  let pillTimer = null;
  let mediaTimer = null;
  const pausedMedia = new Set();
  let savedOverflow = null;

  // Registered at document_start, before the page's own scripts, so keys
  // typed into our overlay never reach site shortcuts (e.g. Space/M/K/J/L).
  const guard = (e) => {
    if (hostEl && mode && mode !== "pill" && e.target === hostEl) e.stopImmediatePropagation();
  };
  // Only key events: typing (a default action) and form submit still work.
  for (const t of ["keydown", "keyup", "keypress"]) {
    window.addEventListener(t, guard, true);
  }

  const send = (msg) =>
    new Promise((res) => {
      try {
        chrome.runtime.sendMessage(msg, (r) => {
          void chrome.runtime.lastError;
          res(r);
        });
      } catch {
        res(null); // extension reloaded; this page's script is orphaned
      }
    });

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const fmtClock = (ms) => {
    const t = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = t % 60;
    const mm = String(m).padStart(h ? 2 : 1, "0");
    return (h ? h + ":" : "") + mm + ":" + String(s).padStart(2, "0");
  };

  // ---------- media + scroll control ----------
  function pauseMedia() {
    const sweep = () =>
      document.querySelectorAll("video, audio").forEach((m) => {
        if (!m.paused) {
          m.pause();
          pausedMedia.add(m);
        }
      });
    sweep();
    clearInterval(mediaTimer);
    mediaTimer = setInterval(sweep, 400); // catch autoplay that starts later
  }
  function resumeMedia() {
    clearInterval(mediaTimer);
    mediaTimer = null;
    pausedMedia.forEach((m) => {
      if (m.isConnected) m.play().catch(() => {});
    });
    pausedMedia.clear();
  }
  function lockScroll() {
    if (savedOverflow === null) {
      savedOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
    }
  }
  function unlockScroll() {
    if (savedOverflow !== null) {
      document.documentElement.style.overflow = savedOverflow;
      savedOverflow = null;
    }
  }

  // ---------- shadow host ----------
  function ensureHost() {
    if (hostEl && hostEl.isConnected) return;
    hostEl = document.createElement("pause-first-ui");
    hostEl.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
    root = hostEl.attachShadow({ mode: "closed" });
    (document.documentElement || document.body).appendChild(hostEl);
  }
  function clearUI() {
    clearInterval(pillTimer);
    pillTimer = null;
    if (root) root.innerHTML = "";
    mode = null;
  }
  function teardownModal(resume) {
    clearUI();
    unlockScroll();
    if (resume) resumeMedia();
    else {
      clearInterval(mediaTimer);
      pausedMedia.clear();
    }
  }

  const STYLE = `
    :host{all:initial}
    *{box-sizing:border-box;font-family:ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
    .scrim{position:fixed;inset:0;pointer-events:auto;display:flex;align-items:center;justify-content:center;
      background:rgba(18,24,22,.55);backdrop-filter:blur(14px) saturate(.8);-webkit-backdrop-filter:blur(14px) saturate(.8);
      animation:fade .25s ease-out}
    @keyframes fade{from{opacity:0}to{opacity:1}}
    @keyframes rise{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
    .card{width:min(440px,calc(100vw - 32px));background:#fbfaf6;color:#1e2a26;border-radius:20px;padding:28px 28px 22px;
      box-shadow:0 24px 70px rgba(0,0,0,.35);animation:rise .3s cubic-bezier(.2,.8,.2,1)}
    .eyebrow{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6c7c76;margin:0 0 6px}
    h1{font-size:22px;line-height:1.25;font-weight:650;margin:0 0 18px;color:#1e2a26}
    h1 b{color:#3d6b5c;font-weight:650}
    input[type=text],input[type=number]{width:100%;font-size:16px;padding:12px 14px;border-radius:12px;border:1.5px solid #d9ddd6;
      background:#fff;color:#1e2a26;outline:none;transition:border-color .15s}
    input:focus{border-color:#3d6b5c}
    .label{font-size:12px;font-weight:600;color:#6c7c76;margin:18px 0 8px}
    .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
    .chip{border:1.5px solid #d9ddd6;background:#fff;color:#1e2a26;border-radius:999px;padding:7px 13px;font-size:13px;cursor:pointer;
      transition:all .12s}
    .chip:hover{border-color:#3d6b5c}
    .chip[aria-pressed=true]{background:#3d6b5c;border-color:#3d6b5c;color:#fff}
    .custom{width:74px !important;padding:7px 10px !important;font-size:13px !important;border-radius:999px !important}
    .actions{display:flex;gap:10px;margin-top:22px}
    button.primary{flex:1;background:#3d6b5c;color:#fff;border:0;border-radius:12px;padding:12px 16px;font-size:15px;font-weight:600;cursor:pointer}
    button.primary:hover{background:#335b4e}
    button.primary:disabled{opacity:.45;cursor:not-allowed}
    button.ghost{background:transparent;border:0;color:#6c7c76;font-size:13px;cursor:pointer;padding:10px 6px;text-decoration:underline;text-underline-offset:3px}
    button.ghost:hover{color:#1e2a26}
    .quote{font-size:17px;line-height:1.4;margin:0 0 6px;color:#1e2a26}
    .meta{font-size:13px;color:#6c7c76;margin:0 0 20px}
    .yn{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .yn button{border-radius:12px;padding:14px;font-size:15px;font-weight:600;cursor:pointer;border:1.5px solid #d9ddd6;background:#fff;color:#1e2a26}
    .yn .yes{background:#3d6b5c;border-color:#3d6b5c;color:#fff}
    .more{display:flex;gap:8px;justify-content:center;margin-top:14px;font-size:13px;color:#6c7c76;align-items:center}
    .pill{position:fixed;right:18px;bottom:18px;pointer-events:auto;display:flex;align-items:center;gap:10px;max-width:320px;
      background:rgba(30,42,38,.92);color:#fff;border-radius:999px;padding:8px 8px 8px 14px;font-size:13px;
      box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:default;animation:rise .3s ease-out;user-select:none}
    .pill .dot{width:8px;height:8px;border-radius:50%;background:#8fd1b4;flex:none}
    .pill .txt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.85}
    .pill .clock{font-variant-numeric:tabular-nums;font-weight:650}
    .pill button{background:rgba(255,255,255,.14);border:0;color:#fff;border-radius:999px;padding:5px 10px;font-size:12px;cursor:pointer}
    .pill button:hover{background:rgba(255,255,255,.26)}
    .pill.min .txt,.pill.min .done{display:none}
    .sw{position:fixed;pointer-events:auto;min-width:220px;padding:14px 18px 12px;border-radius:18px;
      background:rgba(20,28,25,.88);color:#fff;box-shadow:0 12px 40px rgba(0,0,0,.35);cursor:grab;user-select:none;
      transition:opacity .2s ease;animation:fade .3s ease-out;touch-action:none}
    .sw:hover,.sw.dragging{opacity:1 !important}
    .sw.dragging{cursor:grabbing;transition:none}
    .sw .top{display:flex;align-items:center;gap:8px;font-size:12px;opacity:.75;max-width:300px}
    .sw .top span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .sw .big{font-size:56px;line-height:1.05;font-weight:650;font-variant-numeric:tabular-nums;letter-spacing:-.02em;margin:4px 0 8px}
    .sw .btns{display:flex;gap:6px}
    .sw button{background:rgba(255,255,255,.14);border:0;color:#fff;border-radius:999px;padding:5px 12px;font-size:12px;cursor:pointer}
    .sw button:hover{background:rgba(255,255,255,.26)}
    .sw.min .big{font-size:28px;margin:2px 0 0}
    .sw.min .btns,.sw.min .top{display:none}
  `;

  // ---------- intention prompt ----------
  function showPrompt() {
    ensureHost();
    clearUI();
    mode = "prompt";
    lockScroll();
    pauseMedia();
    const { domain, settings } = state;
    const durations = settings.durations || [];
    root.innerHTML = `<style>${STYLE}</style>
      <div class="scrim"><form class="card" autocomplete="off">
        <p class="eyebrow">Pause First · ${esc(domain)}</p>
        <h1>What are you here to do on <b>${esc(domain)}</b>?</h1>
        <input type="text" name="intent" maxlength="140" placeholder="e.g. watch the lecture on hooks" required>
        <div class="label">For how long?</div>
        <div class="row" data-group="dur">
          ${durations.map((d, i) => `<button type="button" class="chip" data-min="${d}" aria-pressed="${i === 0}">${d} min</button>`).join("")}
          <input class="custom" type="number" min="1" max="600" placeholder="min" aria-label="Custom minutes">
          <button type="button" class="chip" data-min="0" aria-pressed="false">Stopwatch</button>
        </div>
        ${settings.tags && settings.tags.length ? `
        <div class="label">Tag (optional)</div>
        <div class="row" data-group="tag">
          ${settings.tags.map((t) => `<button type="button" class="chip" data-tag="${esc(t)}" aria-pressed="false">${esc(t)}</button>`).join("")}
        </div>` : ""}
        <div class="actions"><button class="primary" type="submit" disabled>Start focus</button></div>
        <div class="more"><button type="button" class="ghost skip">Continue without a timer</button></div>
      </form></div>`;

    const form = root.querySelector("form");
    const intent = form.querySelector('input[name="intent"]');
    const custom = form.querySelector(".custom");
    const submit = form.querySelector(".primary");
    let minutes = durations[0] ?? 0;
    let tag = "";

    const syncSubmit = () => {
      submit.disabled = !intent.value.trim() || (minutes !== 0 && !(minutes > 0));
      submit.textContent = minutes === 0 ? "Start stopwatch" : `Start ${minutes}-min focus`;
    };
    if (!durations.length) {
      minutes = 0;
      form.querySelector('[data-min="0"]').setAttribute("aria-pressed", "true");
    }

    form.querySelector('[data-group="dur"]').addEventListener("click", (e) => {
      const b = e.target.closest("button[data-min]");
      if (!b) return;
      form.querySelectorAll("[data-min]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      custom.value = "";
      minutes = Number(b.dataset.min);
      syncSubmit();
    });
    custom.addEventListener("input", () => {
      form.querySelectorAll("[data-min]").forEach((x) => x.setAttribute("aria-pressed", "false"));
      minutes = Math.min(600, Math.round(Number(custom.value)));
      syncSubmit();
    });
    const tagRow = form.querySelector('[data-group="tag"]');
    if (tagRow)
      tagRow.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-tag]");
        if (!b) return;
        const on = b.getAttribute("aria-pressed") !== "true";
        tagRow.querySelectorAll("[data-tag]").forEach((x) => x.setAttribute("aria-pressed", "false"));
        b.setAttribute("aria-pressed", String(on));
        tag = on ? b.dataset.tag : "";
      });
    intent.addEventListener("input", syncSubmit);
    syncSubmit();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      await send({ type: "start", domain, intention: intent.value, tag, minutes: minutes || null });
      teardownModal(true);
      refresh();
    });
    form.querySelector(".skip").addEventListener("click", async () => {
      await send({ type: "skip", domain });
      teardownModal(true);
    });
    setTimeout(() => intent.focus(), 50);
  }

  // ---------- time's-up check-in ----------
  function showCheckin() {
    ensureHost();
    clearUI();
    mode = "checkin";
    lockScroll();
    pauseMedia();
    const s = state.active;
    const planned = s.end ? Math.round((s.end - s.start) / 60000) : null;
    root.innerHTML = `<style>${STYLE}</style>
      <div class="scrim"><div class="card">
        <p class="eyebrow">${s.end ? "Time's up" : "Session check-in"} · ${esc(state.domain)}</p>
        <h1>Did you do what you came for?</h1>
        ${s.intention ? `<p class="quote">“${esc(s.intention)}”</p>` : ""}
        <p class="meta">${planned ? planned + " min session" : fmtClock(Date.now() - s.start) + " on the stopwatch"}${s.tag ? " · " + esc(s.tag) : ""}</p>
        <div class="yn"><button class="yes">Yes, done</button><button class="no">Not really</button></div>
        <div class="more">Need a little longer?
          <button class="chip" data-ext="5">+5 min</button><button class="chip" data-ext="10">+10 min</button></div>
      </div></div>`;
    const finish = async (met) => {
      await send({ type: "finish", domain: state.domain, met });
      teardownModal(false);
      refresh();
    };
    root.querySelector(".yes").addEventListener("click", () => finish(true));
    root.querySelector(".no").addEventListener("click", () => finish(false));
    root.querySelectorAll("[data-ext]").forEach((b) =>
      b.addEventListener("click", async () => {
        await send({ type: "extend", domain: state.domain, minutes: Number(b.dataset.ext) });
        teardownModal(true);
        refresh();
      })
    );
  }

  // ---------- stopwatch overlay (stopwatch mode) ----------
  async function showStopwatchOverlay() {
    ensureHost();
    clearUI();
    mode = "pill";
    const s = state.active;
    const opacity = Math.min(100, Math.max(20, Number(state.settings.overlayOpacity) || 50)) / 100;
    const { overlayPos } = await chrome.storage.local.get("overlayPos").catch(() => ({}));
    if (mode !== "pill" || state.active !== s) return; // state changed while loading
    root.innerHTML = `<style>${STYLE}</style>
      <div class="sw" style="opacity:${opacity}" title="Drag to move · double-click to shrink">
        <div class="top"><span class="dot"></span><span>${esc(s.intention || state.domain)}${s.tag ? " · " + esc(s.tag) : ""}</span></div>
        <div class="big"></div>
        <div class="btns"><button class="done">Done</button><button class="hide">Shrink</button></div>
      </div>`;
    const sw = root.querySelector(".sw");
    const big = root.querySelector(".big");
    const place = (x, y) => {
      const r = sw.getBoundingClientRect();
      x = Math.min(Math.max(8, x), innerWidth - r.width - 8);
      y = Math.min(Math.max(8, y), innerHeight - r.height - 8);
      sw.style.left = x + "px";
      sw.style.top = y + "px";
      return { x, y };
    };
    const tick = () => (big.textContent = fmtClock(Date.now() - s.start));
    tick();
    pillTimer = setInterval(tick, 1000);
    const r0 = sw.getBoundingClientRect();
    place(overlayPos ? overlayPos.x : innerWidth - r0.width - 24, overlayPos ? overlayPos.y : 24);

    // Drag anywhere on the card except its buttons; remember the position.
    sw.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      const r = sw.getBoundingClientRect();
      const dx = e.clientX - r.left, dy = e.clientY - r.top;
      sw.setPointerCapture(e.pointerId);
      sw.classList.add("dragging");
      const move = (ev) => place(ev.clientX - dx, ev.clientY - dy);
      const up = () => {
        sw.classList.remove("dragging");
        sw.removeEventListener("pointermove", move);
        const r2 = sw.getBoundingClientRect();
        chrome.storage.local.set({ overlayPos: { x: r2.left, y: r2.top } }).catch(() => {});
      };
      sw.addEventListener("pointermove", move);
      sw.addEventListener("pointerup", up, { once: true });
      sw.addEventListener("pointercancel", up, { once: true });
    });
    const toggleMin = () => {
      sw.classList.toggle("min");
      const r = sw.getBoundingClientRect();
      place(r.left, r.top);
    };
    sw.addEventListener("dblclick", toggleMin);
    root.querySelector(".hide").addEventListener("click", toggleMin);
    root.querySelector(".done").addEventListener("click", () => {
      state.active = { ...s };
      showCheckin();
    });
  }

  // ---------- floating timer pill ----------
  function showPill() {
    ensureHost();
    clearUI();
    mode = "pill";
    const s = state.active;
    root.innerHTML = `<style>${STYLE}</style>
      <div class="pill" title="${esc(s.intention)}">
        <span class="dot"></span><span class="txt">${esc(s.intention || state.domain)}</span>
        <span class="clock"></span>
        <button class="done">Done</button>
      </div>`;
    const pill = root.querySelector(".pill");
    const clock = root.querySelector(".clock");
    const tick = () => {
      clock.textContent = s.end ? fmtClock(s.end - Date.now()) : "↑ " + fmtClock(Date.now() - s.start);
      if (s.end && Date.now() >= s.end) clearInterval(pillTimer);
    };
    tick();
    pillTimer = setInterval(tick, 1000);
    pill.addEventListener("dblclick", () => pill.classList.toggle("min"));
    root.querySelector(".done").addEventListener("click", () => {
      state.active = { ...s };
      showCheckin();
    });
  }

  // ---------- state ----------
  async function refresh() {
    const s = await send({ type: "getState", host: location.hostname });
    if (!s || !s.domain) {
      if (mode) teardownModal(true);
      return;
    }
    state = s;
    if (s.active && s.active.due) return mode === "checkin" || showCheckin();
    if (mode === "checkin" || mode === "prompt") {
      if (s.active || s.pass) teardownModal(true);
      else return; // keep the open modal as is
    }
    if (s.active) {
      if (!s.settings.floatingTimer) clearUI();
      else if (!s.active.end) {
        if (mode !== "pill" || !root.querySelector(".sw")) showStopwatchOverlay();
      } else showPill();
    } else if (s.pass) {
      clearUI();
    } else {
      showPrompt();
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && (msg.type === "state" || msg.type === "timeUp")) refresh();
  });

  // Single-page apps (YouTube, Instagram…) change URL without reloading.
  let lastPath = location.pathname;
  setInterval(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      if (!mode) refresh();
    }
  }, 1000);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", refresh, { once: true });
  else refresh();
})();
