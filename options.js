const { esc, fmtDur, stats, bars, get } = PF;

const DEFAULTS = {
  sites: [],
  durations: [5, 10, 15, 25],
  tags: [],
  floatingTimer: true,
  overlayOpacity: 50,
  skipGraceMin: 15
};
const originFor = (site) => `*://*.${site}/*`;
let granted = {}; // site -> has host permission
let settings = { ...DEFAULTS };
let history = [];

function flashSaved() {
  const el = document.getElementById("saved");
  el.classList.add("show");
  clearTimeout(flashSaved.t);
  flashSaved.t = setTimeout(() => el.classList.remove("show"), 1200);
}

async function save(patch) {
  settings = { ...settings, ...patch };
  await chrome.storage.local.set({ settings });
  flashSaved();
  renderSettings();
}

function normalizeSite(v) {
  v = v.trim().toLowerCase();
  if (!v) return "";
  try {
    if (!/^[a-z]+:\/\//.test(v)) v = "https://" + v;
    return new URL(v).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function list(elId, items, label, onRemove) {
  const el = document.getElementById(elId);
  el.innerHTML = items.length
    ? items.map((x, i) => `<li>${esc(label(x))}<button data-i="${i}" aria-label="Remove ${esc(label(x))}">×</button></li>`).join("")
    : `<li style="background:transparent;padding-left:0;color:var(--muted)">None yet</li>`;
  el.querySelectorAll("button[data-i]").forEach((b) => (b.onclick = () => onRemove(Number(b.dataset.i))));
}

async function refreshGranted() {
  granted = {};
  for (const site of settings.sites) granted[site] = await chrome.permissions.contains({ origins: [originFor(site)] });
}

function renderSites() {
  const el = document.getElementById("sites");
  el.innerHTML = settings.sites.length
    ? settings.sites
        .map(
          (x, i) => `<li class="${granted[x] === false ? "noaccess" : ""}">${esc(x)}${
            granted[x] === false ? ` <button class="grant" data-g="${i}" title="Chrome hasn't given access to this site yet">Allow access</button>` : ""
          }<button data-i="${i}" aria-label="Remove ${esc(x)}">×</button></li>`
        )
        .join("")
    : `<li style="background:transparent;padding-left:0;color:var(--muted)">None yet</li>`;
  el.querySelectorAll("button[data-i]").forEach(
    (b) => (b.onclick = () => save({ sites: settings.sites.filter((_, j) => j !== Number(b.dataset.i)) }))
  );
  el.querySelectorAll("button[data-g]").forEach(
    (b) =>
      (b.onclick = async () => {
        const site = settings.sites[Number(b.dataset.g)];
        if (await chrome.permissions.request({ origins: [originFor(site)] })) {
          granted[site] = true;
          renderSites();
        }
      })
  );
}

function renderSettings() {
  renderSites();
  list("tags", settings.tags, (x) => x, (i) => save({ tags: settings.tags.filter((_, j) => j !== i) }));
  list("durations", settings.durations, (x) => x + " min", (i) => save({ durations: settings.durations.filter((_, j) => j !== i) }));
  document.getElementById("floating").checked = !!settings.floatingTimer;
  document.getElementById("grace").value = settings.skipGraceMin;
  document.getElementById("opacity").value = settings.overlayOpacity;
  document.getElementById("opacity-val").textContent = settings.overlayOpacity + "%";
}

function bindAdd(formId, parse, apply) {
  const form = document.getElementById(formId);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = form.querySelector("input");
    const v = parse(input.value);
    if (v === "" || v === null) return input.focus();
    apply(v);
    input.value = "";
  });
}

bindAdd("add-site", normalizeSite, async (v) => {
  if (settings.sites.includes(v)) return;
  // Called straight from the submit event, so Chrome accepts the request.
  const ok = await chrome.permissions.request({ origins: [originFor(v)] });
  granted[v] = ok;
  if (ok) save({ sites: [...settings.sites, v] });
});
bindAdd("add-tag", (v) => v.trim(), (v) => !settings.tags.includes(v) && save({ tags: [...settings.tags, v] }));
bindAdd(
  "add-dur",
  (v) => {
    const n = Math.round(Number(v));
    return n >= 1 && n <= 600 ? n : null;
  },
  (v) => !settings.durations.includes(v) && save({ durations: [...settings.durations, v].sort((a, b) => a - b) })
);
document.getElementById("floating").addEventListener("change", (e) => save({ floatingTimer: e.target.checked }));
document.getElementById("opacity").addEventListener("input", (e) => {
  document.getElementById("opacity-val").textContent = e.target.value + "%";
});
document.getElementById("opacity").addEventListener("change", (e) => save({ overlayOpacity: Number(e.target.value) }));
document.getElementById("grace").addEventListener("change", (e) => {
  const n = Math.min(720, Math.max(1, Math.round(Number(e.target.value)) || 15));
  save({ skipGraceMin: n });
});

function groupTable(elId, rows, total) {
  const el = document.getElementById(elId);
  if (!rows.length) return (el.innerHTML = `<tr><td style="color:var(--muted);border:0">No sessions yet.</td></tr>`);
  el.innerHTML =
    `<tr><th>Name</th><th class="num">Sessions</th><th class="num">Time</th><th class="num">Met</th></tr>` +
    rows
      .map(
        (r) => `<tr><td>${esc(r.key)}<div class="meter"><i style="width:${total ? (r.ms / total) * 100 : 0}%"></i></div></td>
        <td class="num">${r.n}</td><td class="num">${fmtDur(r.ms)}</td>
        <td class="num">${r.answered ? Math.round((r.met / r.answered) * 100) + "%" : "–"}</td></tr>`
      )
      .join("");
}

function renderDashboard() {
  const s = stats(history, 30);
  document.getElementById("k-sessions").textContent = s.sessions;
  document.getElementById("k-time").textContent = fmtDur(s.ms);
  document.getElementById("k-met").textContent = s.metRate === null ? "–" : s.metRate + "%";
  document.getElementById("k-avg").textContent = s.sessions ? fmtDur(s.ms / s.sessions) : "0m";
  bars(document.getElementById("bars"), s.perDay, (d) => (d.getDate() % 5 === 1 ? String(d.getDate()) : ""));
  groupTable("by-tag", s.byTag, s.ms);
  groupTable("by-site", s.bySite, s.ms);

  const recent = [...history].sort((a, b) => b.start - a.start).slice(0, 100);
  document.getElementById("recent").innerHTML = recent.length
    ? `<tr><th>When</th><th>Site</th><th>Intention</th><th>Tag</th><th class="num">Time</th><th>Met?</th></tr>` +
      recent
        .map((h) => {
          const met = h.met === true ? `<span class="met-y">Yes</span>` : h.met === false ? `<span class="met-n">No</span>` : `<span class="met-u">–</span>`;
          return `<tr><td>${new Date(h.start).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
            <td>${esc(h.domain)}</td><td>${esc(h.intention)}</td><td>${esc(h.tag)}</td>
            <td class="num">${fmtDur(h.ms)}</td><td>${met}</td></tr>`;
        })
        .join("")
    : `<tr><td style="color:var(--muted);border:0">Sessions you finish show up here.</td></tr>`;
}

document.getElementById("export").addEventListener("click", () => {
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["start", "domain", "intention", "tag", "minutes", "mode", "met"]].concat(
    history.map((h) => [new Date(h.start).toISOString(), h.domain, h.intention, h.tag, (h.ms / 60000).toFixed(1), h.mode, h.met === null ? "" : h.met])
  );
  const blob = new Blob([rows.map((r) => r.map(q).join(",")).join("\n")], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "pause-first-sessions.csv" });
  a.click();
  URL.revokeObjectURL(a.href);
});

document.getElementById("clear").addEventListener("click", async () => {
  if (!confirm("Delete all session history? This cannot be undone.")) return;
  history = [];
  await chrome.storage.local.set({ history });
  renderDashboard();
});

(async () => {
  const data = await get(["settings", "history"]);
  settings = { ...DEFAULTS, ...(data.settings || {}) };
  history = data.history || [];
  await refreshGranted();
  renderSettings();
  renderDashboard();
})();

chrome.storage.onChanged.addListener((c) => {
  if (c.history) {
    history = c.history.newValue || [];
    renderDashboard();
  }
});
