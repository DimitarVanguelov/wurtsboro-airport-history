# Wurtsboro Airport History

Minimal static archive for Wurtsboro Airport history, built with Astro 7, Cloudflare Workers with Static Assets, and Pages CMS (Free tier).

## Stack

- **Static site generator:** Astro 7 (`output: "static"`, zero runtime SSR adapter) with `@astrojs/markdown-remark` for inline upload image rewriting
- **Hosting:** Cloudflare Workers with Static Assets (`wrangler.jsonc`, serving `./dist`)
- **CMS:** Pages CMS Free tier (`.pages.yml`, direct commits to `main`, email-invited editor access)
- **Runtime & tooling:** Node 24 LTS (`.nvmrc`), Bun (`bun install`, `bun.lock`), TypeScript (`astro/tsconfigs/strictest`), Biome, `prek`, and `just`

## Development & Verification

```sh
just install     # Install dependencies with Bun
just dev         # Start local Astro dev server
just check       # Lint (Biome) + typecheck (astro check) + tests (node --test)
just build       # Build static site into ./dist
just hooks       # Run prek pre-commit hooks on all files
```

Tests run end-to-end against the real Astro static build via `node:test` (`tests/build.test.mjs`).

## Content & Ownership Boundary

- **Ownership:** Code, architecture, and infrastructure are owned by the developer; visual design is jointly owned; all content (Markdown + images) is owned by the editor.
- **Editor-owned directories** (excluded from code formatters):
  - `src/content/` — plain Markdown documents (`history.md` and nested `sections/**/index.md`)
  - `src/assets/uploads/` — uploaded photos (`.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, up to 4 MB per file)
- **Export / handoff:** To export the entire archive without any proprietary tooling, copy `src/content/` and `src/assets/uploads/` (or download a repository archive from GitHub). All prose is standard Markdown with YAML frontmatter and all photos are standard image files.

## Media Guardrails & External Storage Path

- `.pages.yml` restricts uploads to standard web image extensions (`jpg`, `jpeg`, `png`, `webp`, `gif`) and enforces a **4 MB** cap (matching `prek.toml`'s large-file check and staying below hosted serverless upload payload limits).
- Local images under `src/assets/uploads/` are optimized to WebP/AVIF at build time via Astro's image pipeline, including filenames with spaces, parentheses, or uppercase extensions (such as `.JPG`).
- Remote `https://` image URLs pass through safely without breaking static builds.
- **Migration path if Git media grows too large:** Pages CMS's direct R2/S3 upload integration requires Pro or self-hosting. If repository media volume outgrows Git comfort limits, either upgrade/self-host Pages CMS or periodically offload older photos to Cloudflare R2 and rewrite their paths to `https://` URLs while keeping new uploads in Git.

## Deployment & Operations

- Connected to Cloudflare Workers Builds using `wrangler.jsonc`, `.nvmrc` (Node 24 LTS), and `bun.lock`.
- Failed production builds preserve the previous working Cloudflare deployment live and untouched.
- **Important:** Pages CMS displays "Saved" as soon as its Git commit lands, while Cloudflare builds asynchronously. Enable Cloudflare build-failure email notifications to the developer so invalid edits or missing images are caught promptly.
