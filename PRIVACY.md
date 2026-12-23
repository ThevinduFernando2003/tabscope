# Privacy Policy: TabScope

_Last updated: 23 December 2026_

TabScope shows how much memory and CPU your open tabs use. It is built so that information about your browsing stays with you.

## What we collect
**Nothing.** The developers of TabScope do not collect, receive, store, sell or share any data. There is no account, server, analytics or tracking.

## What the extension reads
When you open TabScope it reads, on your device only:
- the titles and addresses of your open tabs (`tabs` permission), to list them;
- each tab's performance counters (memory and CPU) through Chrome's DevTools protocol (`debugger` permission). It attaches to each tab for about one second and then detaches. It does not read page content, passwords, cookies or form data;
- your computer's total memory and CPU use (`system.memory`, `system.cpu`);
- tab icons from Chrome's local icon cache (`favicon`).

The latest measurement is kept in the browser's in-memory session storage (`storage`) so the list shows instantly, and it is cleared when the browser closes.

## Network access
None. The extension's Content Security Policy blocks all outgoing connections (`connect-src 'none'`).

## Contact
https://github.com/ThevinduFernando2003/tabscope/issues
