# Security Policy

TabScope uses the powerful `debugger` permission, so it is kept deliberately small and auditable.

## Reporting a vulnerability
Please don't open a public issue. Use **Security → Report a vulnerability** on this repository.

## Design rules
- The debugger is attached only while measuring (about 1 second, when the user opens TabScope) and is always detached in a `finally` block.
- Only these DevTools commands are sent: `Performance.enable`, `Performance.getMetrics` and `Runtime.getHeapUsage`. No page content is read and no scripts are run in pages.
- No host permissions, no content scripts, no network access (`connect-src 'none'`), no `innerHTML` or `eval`. Tests enforce these.
- Messages are accepted only from the extension itself.
