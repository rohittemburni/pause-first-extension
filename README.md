# Pause First

A Chrome extension that adds a gentle pause before distracting sites. Instead of blocking them, it asks what you're there to do, runs a focus timer, and checks in when time is up.

## Features

- **Intention prompt** on the sites you choose (YouTube, Instagram, X, Reddit and TikTok by default). Type your goal, then pick a preset, a custom number of minutes, or a stopwatch. You can also continue without a timer for a grace period.
- **Keystrokes stay in the prompt.** Site shortcuts such as Space or M don't fire while you type. Videos pause while the prompt is open and resume when the session starts.
- **Floating timer** on the page (double-click to shrink it), plus a countdown badge on the toolbar icon.
- **Time's-up check-in** with a desktop notification: *Did you do what you came for?* Answer yes or no, or extend by 5 or 10 minutes.
- **Session tags** (work, research, or your own).
- **Popup** with active sessions, a button to start or stop pausing on the current site, and 7-day stats: sessions, focused time and intent-met rate.
- **Dashboard** with 30 days of history, breakdowns by tag and by site, recent sessions and CSV export.
- **Private:** all data stays in `chrome.storage.local` on your machine.

## Install (unpacked)

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. Pin the extension so the timer badge is visible.

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | Manifest V3 definition |
| `background.js` | Service worker: sessions, alarms, badge, notifications, history |
| `content.js` | Overlay prompt, check-in and floating timer (Shadow DOM) |
| `popup.html/js` | Toolbar popup |
| `options.html/js` | Settings and 30-day dashboard |
| `lib.js`, `styles.css` | Shared helpers and styles |
