default:
    @just --list

install:
    bun install

dev:
    bun run dev

build:
    bun run build

preview:
    bun run preview

lint:
    bun run lint

fmt:
    bun run format

fix:
    bun run fix

typecheck:
    bun run check

test:
    bun run test

e2e-install:
    bunx playwright install chromium webkit firefox

test-ui: build
    bun run test:e2e

screenshots: build
    bun run screenshots

hooks:
    prek run --all-files

hooks-install:
    prek install

check: lint typecheck test

check-all: check test-ui
