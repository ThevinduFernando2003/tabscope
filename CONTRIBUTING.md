# Contributing to TabScope

Thanks for helping! TabScope is plain JavaScript with no build step and no runtime dependencies.

## Getting started
1. Fork and clone, then open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and choose the folder.
2. After changes, click the reload icon on the extension card. Reload `background.js` changes the same way.
3. Run `npm test` (Node 22+).
4. Open a pull request with what changed and why. Add screenshots for UI changes.

## Rules that keep users safe
- **No network access**, analytics or remote code.
- **Only the three DevTools commands** listed in SECURITY.md. Adding one needs discussion in an issue first, and it must never read page content.
- **Always detach** the debugger, including on errors.
- **No new permissions** without an issue first.
- **No `innerHTML` or `eval`.** Build DOM with the `h()` helper.
- Keep logic in `lib/analyze.js` free of browser APIs so it stays testable.

## Code map
| File | What it does |
|---|---|
| `background.js` | Measures tabs (attach, sample twice, detach) and the system |
| `lib/analyze.js` | Turning samples into metrics, sorting, grouping, duplicates, tips, formatting |
| `popup.html/css/js` | The UI (popup, and full tab with `?full=1`) |

## Releasing (maintainers)
Bump `version` in `manifest.json` and `package.json`, commit, then `git tag vX.Y.Z && git push --tags`. The release workflow attaches the zip to a GitHub release.

By contributing you agree to the [Code of Conduct](CODE_OF_CONDUCT.md) and to license your work under MIT.
