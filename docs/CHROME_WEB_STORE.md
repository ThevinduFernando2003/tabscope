# Publishing to the Chrome Web Store

Same account steps as Pocket Ledger: https://chrome.google.com/webstore/devconsole (one-time US$5 fee). Upload `dist/tabscope-<version>.zip` from the GitHub release.

**Name:** TabScope - Tab Memory & CPU Monitor
**Category:** Productivity → Tools

**Description:**
```
Chrome is using gigabytes of memory, but which tab is it?

TabScope lists every open tab with how much memory it uses and how busy it keeps your CPU, heaviest first. Put heavy tabs to sleep or close them in one click.

• Every tab in every window, ranked by memory or CPU
• Group by website or window
• Per-tab details: JavaScript heap, page memory, CPU now and total, page elements
• Your computer's memory and CPU at a glance
• Sleep background tabs, close duplicates, bulk select
• Plain-language tips
• No data collection, no network access. Open source.

Note: while measuring (about 1 second) Chrome shows a "started debugging this browser" bar. This is how Chrome lets extensions read tab performance, and it closes by itself.
```

## Privacy tab
- **Single purpose:** "Show the memory and CPU use of the user's open tabs and let them sleep or close tabs."
- **tabs:** "List open tabs with titles so the user can identify which tab uses resources."
- **debugger:** "Read each tab's performance counters (memory heap and CPU time) via Performance.getMetrics and Runtime.getHeapUsage. Attached for about 1 second while measuring, then detached. No page content is read."
- **system.memory / system.cpu:** "Show the computer's overall memory and CPU use next to the tab figures."
- **storage:** "Keep the last measurement in session memory so the popup opens instantly."
- **favicon:** "Show tab icons from Chrome's local cache without network requests."
- **Remote code:** No. **Data collected:** none.
- **Privacy policy URL:** https://github.com/ThevinduFernando2003/tabscope/blob/main/PRIVACY.md

Expect a longer review because of the `debugger` permission.

## Images
- **Screenshot** (1280×800): `docs/store/screenshot-1.png`
- **Small promo tile** (440×280): `docs/store/promo-tile-440x280.png`
- **Icon:** `icons/icon128.png`
