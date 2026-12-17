# Chrome Web Store submission – copy and paste

Everything you need for the Developer Dashboard, in the order the dashboard asks for it.

---

## 1. Package

Upload `store/pause-first-1.1.0.zip` (build it with `./build.sh`).

---

## 2. Store listing tab

**Name** (from the manifest): Pause First – Intentional Browsing Timer

**Summary** (from the manifest, max 132 characters):
> A gentle pause before distracting sites: set an intention, pick a focus timer, and check in when time is up.

**Category:** Productivity → Workflow & Planning (or "Tools" if that subcategory isn't offered)

**Language:** English

**Description:**

```
Open YouTube "for one video" and look up an hour later? Pause First adds a half-second pause before the scroll.

When you open a site on your list, Pause First asks one question: what are you here to do? Type your intention, choose how long, and go. When the time is up, it asks whether you did what you came for. No hard blocking, no guilt, just a moment of intent.

HOW IT WORKS
• Add the sites that pull you in. YouTube, Instagram, X, Reddit and TikTok are included by default.
• A clean prompt asks for your intention. Pick 5, 10, 15 or 25 minutes, any custom length, or an open-ended stopwatch.
• A small countdown sits in the corner of the page and on the toolbar icon.
• In stopwatch mode, a large see-through stopwatch floats on the page. Drag it anywhere; it becomes fully visible when you hover it.
• When time is up, you get a gentle check-in: "Did you do what you came for?" Answer, or add 5 or 10 more minutes.

DESIGNED NOT TO GET IN YOUR WAY
• Videos pause while you type your intention and resume when you start.
• Site keyboard shortcuts are switched off while you type, so Space and M go into the box, not the video player.
• "Continue without a timer" lets you through and asks again later.

SEE YOUR HABITS
• 7-day stats in the popup: sessions, focused time, and how often you met your intention.
• A 30-day dashboard with breakdowns by tag and by site, recent sessions, and CSV export.
• Tag sessions (work, research, learning, or your own) to see where your time goes.

PRIVATE BY DESIGN
Everything stays on your computer. No accounts, no servers, no analytics, no tracking. Pause First only checks a page's domain against your list; it never reads page content or your browsing history.

Free, with no paid tier and no limits.
```

**Graphic assets** (all in `store/`):

| Dashboard field | File |
| --- | --- |
| Store icon (128×128) | `icons/icon128.png` |
| Screenshots (1280×800), in this order | `1-intention-prompt.png`, `2-stopwatch-overlay.png`, `3-check-in.png`, `4-popup.png`, `5-dashboard.png` |
| Small promo tile (440×280) | `promo-tile-440x280.png` |
| Marquee promo tile (1400×560) | Optional; skip |

**Official URL:** none · **Homepage URL:** https://github.com/rohittemburni/pause-first-extension · **Support URL:** https://github.com/rohittemburni/pause-first-extension/issues

---

## 3. Privacy practices tab

**Single purpose description:**
> Pause First helps people browse intentionally: on sites the user chooses, it asks what they intend to do, runs a focus timer or stopwatch, and asks at the end whether they did it.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `storage` | Saves the user's settings (site list, timer presets, tags) and their focus-session history locally on the device. |
| `alarms` | Fires when a focus timer ends so the extension can show the "time's up" check-in, and updates the countdown on the toolbar badge each minute. |
| `notifications` | Shows a single "Time's up on [site]" notification when a focus session ends. |
| `scripting` | Registers the extension's prompt/timer script only for the sites in the user's list, and injects it into already-open tabs of a site right after the user grants access to it. |
| `activeTab` | When the user opens the popup, reads the current tab's domain so the popup can offer "Pause on this site" / "Stop pausing". |
| Host permissions (youtube.com, instagram.com, x.com, reddit.com, tiktok.com) | The five default distraction sites where the intention prompt and timer overlay are shown. |
| Optional host permission (`*://*/*`) | Never granted at install. Requested at runtime for one specific site only when the user adds that site to their list, so the prompt can appear there. |

**Are you using remote code?** No, I am not using remote code. (All JavaScript is in the package; nothing is loaded from the network.)

**Data usage:** The extension stores the domains of listed sites the user visits, the intentions they type, and session times, but **only locally**, and never transmits them. Google's form asks what the extension *collects*. Data that never leaves the device is generally not considered collected, so the usual answer is to tick nothing. If you'd rather be conservative, tick **"Website content"** and **"Web history"** (the intentions and domains), and add a note that they are stored only on the device. Either way, tick all three certifications:
- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** https://github.com/rohittemburni/pause-first-extension/blob/main/PRIVACY.md

---

## 4. Distribution tab

- **Payments:** Free of charge
- **Visibility:** Public (or Unlisted for a soft launch: only people with the link can install)
- **Regions:** All regions

---

## 5. Submit

Click **Submit for review**. You can choose to publish automatically after approval, or to publish manually within 30 days.

### Before each future update
1. Raise `version` in `manifest.json`.
2. Run `./build.sh`.
3. Upload the new zip under **Package → Upload new package**.
