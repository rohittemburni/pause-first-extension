const { send, esc, fmtDur, fmtClock, stats, bars, get } = PF;

let active = {};

async function currentHost() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const u = new URL(tab.url);
    return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

async function renderSite(settings) {
  const el = document.getElementById("site");
  const host = await currentHost();
  if (!host) return (el.innerHTML = "");
  const match = settings.sites.find((s) => host === s || host.endsWith("." + s));
  el.innerHTML = match
    ? `<div class="site"><span>Pausing on <b>${esc(match)}</b></span><button class="btn small" id="toggle">Stop pausing</button></div>`
    : `<div class="site"><span><b>${esc(host)}</b></span><button class="btn small primary" id="toggle">Pause on this site</button></div>`;
  document.getElementById("toggle").onclick = async () => {
    if (match) {
      await chrome.storage.local.set({ settings: { ...settings, sites: settings.sites.filter((s) => s !== match) } });
      return render();
    }
    // Ask for access to this site while we still have the click's user
    // gesture. The popup may close when Chrome shows the prompt, so save the
    // site first; the background injects the script once access is granted.
    const granted = chrome.permissions.request({ origins: [`*://*.${host}/*`] });
    await chrome.storage.local.set({ settings: { ...settings, sites: [...settings.sites, host] } });
    if (!(await granted)) {
      await chrome.storage.local.set({ settings });
    }
    render();
  };
}

function renderSessions() {
  const el = document.getElementById("sessions");
  const list = Object.values(active);
  if (!list.length) {
    el.innerHTML = `<p class="empty">No session running. Visit a paused site to start one.</p>`;
    return;
  }
  el.innerHTML = list
    .map(
      (s) => `<div class="session ${s.due ? "due" : ""}" data-d="${esc(s.domain)}">
        <div class="top"><span class="dom">${esc(s.domain)}${s.tag ? " · " + esc(s.tag) : ""}</span>
        <span class="clock" data-start="${s.start}" data-end="${s.end || ""}"></span></div>
        <div class="intent">${esc(s.intention || "No intention set")}</div>
        <div class="btns">
          <button class="btn small primary" data-met="1">Did it ✓</button>
          <button class="btn small" data-met="0">Didn't ✗</button>
          ${s.end ? `<button class="btn small" data-ext="5">+5 min</button>` : ""}
        </div></div>`
    )
    .join("");
  el.querySelectorAll(".session").forEach((card) => {
    const domain = card.dataset.d;
    card.querySelectorAll("[data-met]").forEach((b) =>
      b.addEventListener("click", async () => {
        await send({ type: "finish", domain, met: b.dataset.met === "1" });
        render();
      })
    );
    const ext = card.querySelector("[data-ext]");
    if (ext)
      ext.addEventListener("click", async () => {
        await send({ type: "extend", domain, minutes: 5 });
        render();
      });
  });
  tick();
}

function tick() {
  document.querySelectorAll(".clock").forEach((c) => {
    const start = Number(c.dataset.start), end = Number(c.dataset.end);
    if (end) c.textContent = Date.now() >= end ? "Time's up" : fmtClock(end - Date.now());
    else c.textContent = "↑ " + fmtClock(Date.now() - start);
  });
}

async function render() {
  const data = await get(["settings", "active", "history"]);
  const settings = data.settings || { sites: [] };
  active = data.active || {};
  await renderSite(settings);
  renderSessions();
  const s = stats(data.history || [], 7);
  document.getElementById("k-sessions").textContent = s.sessions;
  document.getElementById("k-time").textContent = fmtDur(s.ms);
  document.getElementById("k-met").textContent = s.metRate === null ? "–" : s.metRate + "%";
  bars(document.getElementById("bars"), s.perDay, (d) => d.toLocaleDateString(undefined, { weekday: "narrow" }));
}

render();
setInterval(tick, 1000);
chrome.storage.onChanged.addListener((c) => {
  if (c.active || c.history) render();
});
