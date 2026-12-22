## Summary

<!-- Describe what this PR changes and why. -->

## Checklist

- [ ] `npm run lint` passes with 0 errors and 0 warnings (including unidirectional `src/engine` / `src/worker` architecture lock)
- [ ] `npm run typecheck` passes with `strict: true` and `noUncheckedIndexedAccess: true`
- [ ] `npm test` passes (unit + jsdom component tests)
- [ ] `npm run build` succeeds without `>500 kB` chunk warnings
- [ ] New protocol/security behavior includes regression unit or component tests
- [ ] No personal paths, secrets, or unvalidated `as any` casts introduced
