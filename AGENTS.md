## Agent skills

### Issue tracker

GitHub Issues via the `gh` CLI (`DimitarVanguelov/wurtsboro-airport-history`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context (`GLOSSARY.md` + `docs/adr/` at the repo root). See `docs/agents/domain.md`.

## Tooling & Guardrails

- **Package manager & runtime:** Use `bun` for installs and script dispatch (`bun install`, `bun.lock`) and Node 24 LTS (`.nvmrc`) as the runtime. Do not use `bun --bun` or `bun test`; keep tests on `node:test`.
- **Stack:** Astro 7.5.x, TypeScript 6.x (`astro/tsconfigs/strictest`), Biome 2.6.x (lint + format + import sorting, including `.astro` templates via `html.experimentalFullSupportEnabled` and `html.formatter.enabled`), `prek.toml` hooks, and `justfile`.
- **Common commands:** `just check` (lint + typecheck + test), `just test-ui` (build + Playwright cross-browser layout tests), `just check-all` (`check` + `test-ui`), `just screenshots` (capture viewport/collage/timeline PNGs into `.tmp/screenshots/`), `just e2e-install` (install Playwright browser binaries), `just lint`, `just fix`, `just fmt`, `just typecheck`, `just test`, `just build`, `just hooks`.
- **Visual verification workflow:** After layout, CSS, or typography edits, run `just test-ui` and `just screenshots`, then visually inspect the generated PNGs under `.tmp/screenshots/` (mobile, tablet, and desktop) before finishing. Keep `tests/e2e/*.spec.ts` separate from `node --test` (`tests/*.test.mjs`).
- **Pages CMS boundaries:** `src/content/` and `src/assets/uploads/` are excluded from Biome and whitespace/EOF fixers (Pages CMS commits directly to GitHub). `check-added-large-files` is set to 4 MB (`--maxkb=4096`) to match the CMS upload limit.

## Git & PR Workflow

- **Never commit or push directly to `main`.** Always create a feature branch from `origin/main` (e.g., `feat/...`, `fix/...`, `chore/...`) before making changes.
- **Enforcement:** `prek.toml` enforces `no-commit-to-branch` locally, and the GitHub `Protect main` ruleset enforces pull requests + passing CI (`Checks` and `Playwright E2E`) with an up-to-date branch and no admin bypass. Only the `Pages CMS` GitHub App can commit directly to `main`.
- **Before opening a PR:** Run `just check` and `just hooks` (plus `just test-ui` and `just screenshots` for layout, CSS, or typography changes).
- **Opening a PR:** Push the feature branch and open a PR with `gh pr create`, then stop for the user to review and squash-merge it. Do not merge PRs on the user's behalf unless explicitly asked.
