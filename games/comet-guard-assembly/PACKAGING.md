# Static and offline packaging

The playable page is `games/comet-guard-assembly/index.html` plus the files next to it. It imports the official modules with relative URLs, so the static host's root is the repository root, not this folder.

```bash
# repository root
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080/games/comet-guard-assembly/`.

Offline: start that server, then disconnect the network and reload. The page does not reference a CDN, a font host, an image URL, or an API. Canvas art and Web Audio tones are generated in the browser.

`file://` is not a supported open path. Chrome and Edge refuse ES module imports from local files, including `modules/numbers/index.js` and the other three entries.

A static host such as GitHub Pages works if it publishes the whole repository and serves `.js` as JavaScript. Do not publish this directory alone.

No build step. Do not bundle the modules into a second copy of the formulas.
