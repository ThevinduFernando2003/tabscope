# TabScope

**See which tabs use the most memory and CPU, then sleep or close them in one click.**

<img src="docs/screenshots/popup.png" width="520" alt="TabScope popup">

*(Screenshot shows sample data.)*

Windows Task Manager only shows "Google Chrome" with dozens of processes. TabScope shows each tab by name: how much memory it uses, how busy it is keeping the CPU, which tabs are duplicates, and which can be put to sleep.

## Features
- Every tab in every window, ranked by memory or CPU, with search
- Group by website or by window to see where memory adds up
- Details per tab: JavaScript heap, page (DOM) memory, CPU now, CPU time since opened, page elements, frames and event listeners
- Your computer's total memory and CPU use
- Actions: go to a tab, **sleep** it (frees its memory and reloads when clicked), close it, or select many at once
- One click: *Sleep background tabs* and *Close duplicates*
- Plain-language tips ("Figma uses the most memory: 498 MB …")
- Full-tab view, light and dark themes, shortcut **Alt+Shift+M**

## How it measures, and its limits
Ordinary Chrome doesn't give extensions per-process memory (`chrome.processes` exists only in the Dev channel). TabScope uses Chrome's built-in DevTools protocol instead: when you open it, it attaches to each tab for about one second, reads its performance counters, and detaches.
- While measuring, Chrome shows a "TabScope started debugging this browser" bar. That is expected and it closes by itself.
- Memory is the page's JavaScript and DOM heap. Windows also counts images, GPU memory and Chrome's own processes, so its total is larger.
- Tabs of the same site may share one process.
- Chrome pages (`chrome://…`), the Web Store and sleeping tabs can't be measured.
- An extension only sees the profile it is installed in. Install it in each profile, or press **Shift+Esc** in Chrome for its built-in Task Manager across all profiles and processes.

## Privacy
No network access (CSP `connect-src 'none'`) and no data collection. The `debugger` permission is used only to read performance counters (`Performance.getMetrics`, `Runtime.getHeapUsage`) and detaches immediately. No page content is read.

## Install
**Chrome Web Store:** coming soon.

**From a release** (Chrome, Edge, Brave, Opera, Vivaldi):
1. Download `tabscope-x.y.z.zip` from the [latest release](https://github.com/ThevinduFernando2003/tabscope/releases/latest) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the unzipped folder, then pin TabScope from the puzzle-piece menu.

**From source:** `git clone https://github.com/ThevinduFernando2003/tabscope.git`, then steps 2–3.

## Development
`npm test` · `npm run package` (builds `dist/tabscope-<version>.zip`) · `npm run icons`

## Contributing
Ideas, bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and issues labelled `good first issue`.

See also [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md). Licensed under [MIT](LICENSE).
