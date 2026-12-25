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

hooks:
    prek run --all-files

hooks-install:
    prek install

check: lint typecheck test
