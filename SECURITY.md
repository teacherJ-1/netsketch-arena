# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `1.0.x` | Yes |
| `< 1.0` | No |

## Desktop Security Architecture

NetSketch Arena is designed for safe local execution in classrooms and enterprise networks:
- **Electron Sandbox**: Renderer runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, navigation guards (`will-navigate`), and blocked external window creation (`setWindowOpenHandler`).
- **No Arbitrary Code Execution**: Community Extension Packs (`netsketch-pack/v1`) are declarative JSON only, validated against strict enum and URI allowlists (blocking `javascript:` URLs). Built-in micro-scripts execute in a zero-`eval`, zero-`Function`, 128-step bounded interpreter with no DOM, Node, or network APIs.
- **Private Update Safety**: Optional intranet update manifests enforce `https?://` URL allowlists and `SHA-256` binary verification.
- **Diagnostic Privacy**: Exporting a diagnostic bundle recursively scrubs local user home paths, tokens, and secret fields before writing JSON to disk.

## Reporting a Vulnerability

Please **do not** open a public issue for security vulnerabilities. Report vulnerabilities privately via GitHub Security Advisories ("Report a vulnerability" in the repository's **Security** tab) or by emailing **`cj698221@gmail.com`**, and include:
1. Affected version and platform (Windows / macOS / Linux / Web Demo).
2. Minimal reproduction steps or sample topology/pack JSON.
3. Expected vs. actual security boundary behavior.
