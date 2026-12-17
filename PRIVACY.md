# Pause First – Privacy Policy

_Last updated: 16 December 2026_

Pause First is a Chrome extension that shows an intention prompt and a focus timer on websites you choose. This policy explains what it stores and what it does not do.

## What the extension stores

All of the following is saved only on your own computer, in Chrome's extension storage (`chrome.storage.local`):

- **Your settings:** the list of sites to pause on, timer presets, tags, opacity and timing preferences.
- **Your sessions:** for each focus session, the site's domain (for example `youtube.com`), the intention you typed, the tag you picked, start and end times, and whether you answered that you did what you came for.
- **Overlay position:** where you dragged the stopwatch overlay on screen.

Session history older than 60 days is deleted automatically. You can delete everything at any time with **Clear history** on the settings page, or by removing the extension.

## What the extension does not do

- It does **not** send any data to the developer or to any other server. It makes no network requests.
- It does **not** read, record or transmit the content of the pages you visit, your browsing history, or the full addresses of the pages you open. It only checks a page's domain against your list of sites.
- It does **not** use analytics, advertising or tracking of any kind.
- It does **not** sell or share any data with third parties.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| Access to youtube.com, instagram.com, x.com, reddit.com, tiktok.com | To show the intention prompt and timer on the five default sites. |
| Optional access to other sites | Requested only when you add a site yourself, so the prompt can appear there. |
| `scripting` | To run the prompt only on the sites in your list. |
| `activeTab` | To read the current tab's address when you open the popup, so it can offer "Pause on this site". |
| `storage` | To save your settings and session history on your computer. |
| `alarms` | To know when a focus timer has ended. |
| `notifications` | To tell you that time is up. |

## Changes

If this policy changes, the new version will be published at this address with a new date.

## Contact

Questions about this policy: open an issue at https://github.com/rohittemburni/pause-first-extension/issues
