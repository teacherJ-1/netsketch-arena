# Contributing to NetSketch Arena

Thank you for your interest in contributing to **NetSketch Arena**!

## Development Setup

```bash
git clone https://github.com/teacherJ-1/netsketch-arena.git
cd netsketch-arena
npm ci

# Start browser dev server (Web Demo mode)
npm run dev:web

# Or build & launch Electron desktop app
npm run build
npm start
```

## Architecture Guardrails

1. **Strict Unidirectional Dependency (`eslint.config.mjs`)**:
   - `src/engine/**` and `src/worker/**` **must remain pure TypeScript** with zero imports from `react`, `react-dom`, `zustand`, `src/components/**`, `src/store/**`, or `src/hooks/**`.
   - ESLint enforces this automatically on every commit and CI run.
2. **Strict TypeScript (`tsconfig.json`)**:
   - `strict: true`, `noUncheckedIndexedAccess: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, and zero explicit `any` across both `src/` and `tests/`.
3. **Cryptographic & Protocol Authenticity**:
   - Never mock or silently downgrade cryptographic primitives. Evicted session keys must fail closed (`KEY_EXPIRED_OR_UNKNOWN`).
   - All UI toggles must drive the underlying forwarding or security pipeline.

## Quality Gate Before Opening a PR

Run the full check suite locally (also enforced by `.husky/pre-commit` and GitHub Actions CI):

```bash
npm run check          # ESLint + strict TypeScript + all unit & component tests
npm run test:coverage  # V8 coverage report for src/engine and src/worker
npm run build          # Production Vite bundle (no >500 kB chunk warnings)
npm run test:e2e       # 15 Playwright for Electron desktop E2E tests
```

## Submitting Community Extension Packs

Extension packs are zero-code JSON files validated against [schemas/netsketch-pack.v1.schema.json](schemas/netsketch-pack.v1.schema.json). Add `"$schema"` at the top of your `.netsketch-pack.json` file for full VS Code autocompletion and inline validation.

## Dual-Licensing Contributor Grant

**NetSketch Arena** is dual-licensed under **GNU AGPL-3.0-only** and commercial licenses (see [LICENSE](LICENSE) and [ASSETS_LICENSE.md](ASSETS_LICENSE.md)). By submitting a pull request or patch to this repository, you confirm that you have the right to contribute the code and grant the project maintainer (`teacherJ-1`) a perpetual, worldwide, non-exclusive, royalty-free right to distribute, sublicense, and use your contribution under both **AGPL-3.0-only** and commercial licensing terms.
