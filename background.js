// Pause First — background service worker.
// Storage (chrome.storage.local):
//   settings: { sites, durations, tags, floatingTimer, skipGraceMin }
//   active:   { [domain]: { id, domain, intention, tag, start, end|null, due } }
//   passes:   { [domain]: expiryTimestamp }   (from "continue without timer")
//   history:  [ { id, domain, intention, tag, start, stop, ms, mode, met } ]

const DEFAULT_SETTINGS = {
  sites: ["youtube.com", "instagram.com", "x.com", "reddit.com", "tiktok.com"],
  durations: [5, 10, 15, 25],
  tags: ["work", "research", "learning", "break"],
  floatingTimer: true,
  overlayOpacity: 50, // stopwatch overlay opacity, percent
  skipGraceMin: 15
};
const HISTORY_DAYS = 60;

async function getAll() {
  const data = await chrome.storage.local.get(["settings", "active", "passes", "history"]);
  return {
    settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) },
    active: data.active || {},
    passes: data.passes || {},
    history: data.history || []
  };
}

function matchSite(host, sites) {
  host = (host || "").toLowerCase().replace(/^www\./, "");
  return sites.find((s) => host === s || host.endsWith("." + s)) || null;
}

function hostOf(url) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.hostname : null;
  } catch {
    return null;
  }
}

async function tabsForDomain(domain) {
  const tabs = await chrome.tabs.query({});
  return tabs.filter((t) => {
    const h = hostOf(t.url);
    return h && matchSite(h, [domain]);
  });
}

async function broadcast(domain, msg) {
  let delivered = 0;
  for (const t of await tabsForDomain(domain)) {
    try {
      await chrome.tabs.sendMessage(t.id, msg);
      delivered++;
    } catch {
      /* tab has no content script (e.g. still loading) */
    }
  }
  return delivered;
}

async function updateBadge() {
  const { active } = await getAll();
  const list = Object.values(active);
  if (!list.length) {
    await chrome.action.setBadgeText({ text: "" });
    return;
  }
  const now = Date.now();
  if (list.some((s) => s.due)) {
    await chrome.action.setBadgeBackgroundColor({ color: "#e0793b" });
    await chrome.action.setBadgeText({ text: "!" });
    return;
  }
  const timed = list.filter((s) => s.end).sort((a, b) => a.end - b.end);
  await chrome.action.setBadgeBackgroundColor({ color: "#3d6b5c" });
  if (timed.length) {
    const m = Math.max(1, Math.ceil((timed[0].end - now) / 60000));
    await chrome.action.setBadgeText({ text: m + "m" });
  } else {
    const m = Math.floor((now - list[0].start) / 60000);
    await chrome.action.setBadgeText({ text: "↑" + m });
  }
}

async function startSession({ domain, intention, tag, minutes }) {
  const { active, passes } = await getAll();
  const now = Date.now();
  const end = minutes ? now + minutes * 60000 : null;
  active[domain] = {
    id: now.toString(36) + Math.random().toString(36).slice(2, 6),
    domain,
    intention: (intention || "").trim(),
    tag: tag || "",
    start: now,
    end,
    due: false
  };
  delete passes[domain];
  await chrome.storage.local.set({ active, passes });
  await chrome.alarms.clear("end|" + domain);
  if (end) chrome.alarms.create("end|" + domain, { when: end });
  await broadcast(domain, { type: "state" });
  await updateBadge();
  return active[domain];
}

async function extendSession({ domain, minutes }) {
  const { active } = await getAll();
  const s = active[domain];
  if (!s) return null;
  s.end = Date.now() + minutes * 60000;
  s.due = false;
  await chrome.storage.local.set({ active });
  chrome.alarms.create("end|" + domain, { when: s.end });
  await broadcast(domain, { type: "state" });
  await updateBadge();
  return s;
}

async function finishSession({ domain, met }) {
  const { active, history } = await getAll();
  const s = active[domain];
  if (!s) return null;
  const stop = Date.now();
  // A timed session that ran past its end only counts the planned time,
  // unless it was extended (end already moved forward).
  const effectiveStop = s.end && s.due ? Math.min(stop, s.end) : stop;
  const record = {
    id: s.id,
    domain,
    intention: s.intention,
    tag: s.tag,
    start: s.start,
    stop: effectiveStop,
    ms: Math.max(0, effectiveStop - s.start),
    mode: s.end ? "timer" : "stopwatch",
    met: typeof met === "boolean" ? met : null
  };
  const cutoff = stop - HISTORY_DAYS * 86400000;
  const next = [...history.filter((h) => h.start >= cutoff), record].slice(-2000);
  delete active[domain];
  await chrome.storage.local.set({ active, history: next });
  await chrome.alarms.clear("end|" + domain);
  await broadcast(domain, { type: "state" });
  await updateBadge();
  return record;
}

async function grantPass({ domain }) {
  const { settings, passes } = await getAll();
  passes[domain] = Date.now() + settings.skipGraceMin * 60000;
  await chrome.storage.local.set({ passes });
  return passes[domain];
}

async function getState({ host }) {
  const { settings, active, passes } = await getAll();
  const domain = matchSite(host, settings.sites);
  if (!domain) return { domain: null };
  return {
    domain,
    settings,
    active: active[domain] || null,
    pass: passes[domain] && passes[domain] > Date.now() ? passes[domain] : null
  };
}

const handlers = {
  getState,
  start: startSession,
  extend: extendSession,
  finish: finishSession,
  skip: grantPass,
  refreshBadge: updateBadge
};

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const fn = handlers[msg && msg.type];
  if (!fn) return false;
  fn(msg).then(sendResponse, (e) => sendResponse({ error: String(e) }));
  return true; // async response
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "tick") return updateBadge();
  if (!alarm.name.startsWith("end|")) return;
  const domain = alarm.name.slice(4);
  const { active } = await getAll();
  const s = active[domain];
  if (!s) return;
  s.due = true;
  await chrome.storage.local.set({ active });
  await updateBadge();
  await broadcast(domain, { type: "timeUp" });
  chrome.notifications.create("due|" + domain, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: "Time's up on " + domain,
    message: s.intention ? `Did you finish: "${s.intention}"?` : "Did you do what you came for?",
    priority: 1
  });
});

chrome.notifications.onClicked.addListener(async (id) => {
  if (!id.startsWith("due|")) return;
  const tabs = await tabsForDomain(id.slice(4));
  if (tabs[0]) {
    await chrome.tabs.update(tabs[0].id, { active: true });
    await chrome.windows.update(tabs[0].windowId, { focused: true });
  }
  chrome.notifications.clear(id);
});

// The content script is registered only for listed sites that the user has
// granted access to (the five defaults are granted at install).
const originFor = (site) => `*://*.${site}/*`;
let syncChain = Promise.resolve();
function syncContentScripts() {
  syncChain = syncChain.then(async () => {
    const { settings } = await getAll();
    const matches = [];
    for (const site of settings.sites) {
      if (await chrome.permissions.contains({ origins: [originFor(site)] })) matches.push(originFor(site));
    }
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: ["pf-sites"] });
    if (existing.length) await chrome.scripting.unregisterContentScripts({ ids: ["pf-sites"] });
    if (matches.length) {
      await chrome.scripting.registerContentScripts([
        { id: "pf-sites", matches, js: ["content.js"], runAt: "document_start", persistAcrossSessions: true }
      ]);
    }
  }).catch((e) => console.warn("Pause First: could not register content script", e));
  return syncChain;
}

async function ensureSetup() {
  const { settings } = await chrome.storage.local.get("settings");
  if (!settings) await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  chrome.alarms.create("tick", { periodInMinutes: 1 });
  await syncContentScripts();
  await updateBadge();
}

chrome.runtime.onInstalled.addListener(ensureSetup);
chrome.runtime.onStartup.addListener(ensureSetup);
chrome.storage.onChanged.addListener((changes) => {
  if (changes.active) updateBadge();
  if (changes.settings) syncContentScripts();
});
chrome.permissions.onAdded.addListener(async (perm) => {
  await syncContentScripts();
  // Start working right away in tabs already open on the newly granted sites.
  if (!perm.origins || !perm.origins.length) return;
  const tabs = await chrome.tabs.query({ url: perm.origins });
  for (const t of tabs) {
    chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["content.js"] }).catch(() => {});
  }
});
chrome.permissions.onRemoved.addListener(syncContentScripts);
