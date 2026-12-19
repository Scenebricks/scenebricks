# Demo isolation and verification

The catalog only loads one interactive frame on a module or playground route. The page and the demo are separate Vite entry points. Registry data is serialized JSON and rendered as text. A reviewed import table resolves demo code by module folder. Visitors can inspect source text for the current module without executing a historical snapshot.

## Browser boundary

- The embed uses `sandbox="allow-scripts"`. It omits same-origin access, popups, forms, top navigation and downloads. The parent provides fullscreen and downloads the preset. Only the gamepad feature is delegated. A browser may still deny it.
- The child sends status and receives controls over window messaging. An opaque origin requires a wildcard target on messages to the sandbox. The receiver checks the source window. Data crossing that boundary should be public configuration and display statistics only. Do not put credentials or private project content into it.
- The production build emits a restrictive Content Security Policy in both HTML entries. Demo scripts can instantiate WebAssembly. Normal demo fetches are disabled. Inline styles are allowed for layout and controls. The surrounding site reads registry files on its own origin. The development server needs hot reload and is intended only for trusted local code.
- Serve the public scripts with CORS headers for the opaque sandbox. If moving to another host, test a nested directory and confirm that module imports return the correct MIME type and cross-origin access headers. Add HTTP security headers where supported. The test server reproduces a public directory with cross-origin reads.
- A CSP in HTML cannot set every header policy. Opening the demo URL directly removes the iframe boundary. Scripts can consume GPU/CPU time, display misleading content and attempt side effects in ways that static checks cannot rule out. Reject unreviewed demonstrations. For stronger isolation move demos to a dedicated origin with server-enforced security headers, budgets and a narrowly scoped message protocol.

## Reading the results

The local verification record is disposable. The trusted workflow starts without one and computes a fresh result from tests. Browsers never run tests to determine a contributor's reputation. Revision selectors show metadata and generate explicit local commands. A prior commit has no inherited test pass.

The Chromium tests exercise rendering, configuration, discovery, controls, resets, errors, blocked network requests, camera and character interaction, preset files and full course replay. Playwright records device behavior only for its actual browser environment. A keyboard event or emulated touch is insufficient to certify physical controllers, mobile GPU limits or native WebGPU. Run the [manual scenarios](playtesting.md) on intended devices before promoting a module.
