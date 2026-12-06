# Known issues and unverified items

This list is the written record required by spec section 4 item 14 and table row 29. Nothing here is an acceptance signature.

1. **Target browsers were not available.** Spec section 2.2 requires Windows 10 or 11 x64 with Chrome 157–159 (T-Chrome) and Edge 156–158 (T-Edge), each with a full version string. This host is Ubuntu 24.04.5 LTS, kernel 6.12.115+, x64. The browser that actually ran is Google Chrome **157.0.8103.50**, headless. `navigator.userAgent` in that session reported `HeadlessChrome/157.0.0.0`. Edge is not installed. Results from this Chrome must not be substituted for a T-Chrome or T-Edge pass.

2. **Section 2.10 hardware was not met.** The VM CPU string is `Intel(R) Xeon(R) Processor` (no stepping). WebGL renderer was `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` — software, not a physical GPU. RAM is 15.6 GB. The OS is not Windows 10 22H2 or Windows 11. No Windows GPU string was invented.

3. **The 10-minute FPS run and the 30-minute memory run were not done.** The logger required by section 2.10 is in the game (`sampleFrame` in `game.js`). A combat session of about 159 seconds on this host, covering waves 1–10 through victory, logged per-second FPS at 60 with zero seconds under 55 and zero frame gaps ≥ 100ms (`evidence/logs/fps-sample.json`). Heap samples over that same short session are in `evidence/logs/memory-sample.json` (`performance.memory.usedJSHeapSize`, Chrome flag `--enable-precise-memory-info`). Those files are not a 10-minute or 30-minute acceptance log, and they are not T-Edge memory screenshots at 0 / 15 / 30 minutes. The section 2.10 pass lines are **unverified**.

4. **No physical 1920×1080 display.** Resolution shots set the browser viewport to the spec sizes (±0 was observed: innerWidth/innerHeight matched 1920×1080, 1366×768, 1280×720, and 2560×1440). Fullscreen on the 1920×1080 viewport set `document.fullscreenElement` and left the viewport at 1920×1080. That is headless fullscreen, not a Windows monitor.

5. **Acceptance is not claimed.** See `REPORT.md`. Rows that the spec ties to T-Chrome, T-Edge, or the long performance runs stay unverified.

6. **Main-cannon spacing on this host was about 133ms** between shots at 60 FPS (frame size ~16.7ms; 8 frames is 133ms). The spec allows 0.12s ± 20ms, so 100–140ms. 133ms is inside that window here. It was not remeasured on Windows.

7. **Comet Guard’s published bitmaps were not reusable.** At `ea55c73` the art files are Git LFS pointers. Side-view PNGs were generated for this delivery (`ASSETS.md`). If a later checkout of that repo hydrates the LFS images, they are still top-down and are not what this game draws.
