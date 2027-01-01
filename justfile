set shell := ["bash", "-euo", "pipefail", "-c"]

# What the formatter and the linter read. The markdown is left out so that the
# hand-wrapped prose keeps its line breaks.
sources := "src tools tests rolldown.config.ts"

_default:
    @just --list

# Every check, then the build
all: check build

# The checks that do not build: formatting, types, lints and tests
check: fmt types lint test

# Install the packages every other recipe runs
install:
    pnpm install --frozen-lockfile

# Check the formatting
fmt: install
    pnpm exec oxfmt --check {{ sources }}

# Check the types
types: install
    pnpm exec tsc --noEmit

# Run the lints, the type-aware ones included
lint: install
    pnpm exec oxlint --type-aware {{ sources }}

# Apply what the linter can fix, then reformat
fix: install
    pnpm exec oxlint --type-aware --fix {{ sources }}
    pnpm exec oxfmt {{ sources }}

# Run the unit tests, or only those whose name holds the pattern
test pattern="":
    #!/usr/bin/env bash
    set -euo pipefail
    if [ -n "{{ pattern }}" ]; then
      node --test --import ./tests/glsl.ts --test-name-pattern="{{ pattern }}" "tests/**/*.test.ts"
    else
      node --test --import ./tests/glsl.ts "tests/**/*.test.ts"
    fi

# Run the unit tests and report what they reached, into coverage/
coverage: install
    pnpm exec c8 --config .c8rc.json node --test --import ./tests/glsl.ts "tests/**/*.test.ts"

# Assemble what GitHub Pages serves: the site, with the coverage report under
# debug/coverage/
pages out="gh-pages": build coverage
    rm -rf {{ out }}
    mkdir -p {{ out }}/debug/coverage
    cp dist/. {{ out }}/ -r
    # Everything but c8's raw V8 output, which is what the report is built from
    # rather than part of it.
    cd coverage && find . -mindepth 1 -maxdepth 1 ! -name tmp -exec cp -r {} ../{{ out }}/debug/coverage/ \;

# Build the site into dist/
build: install
    rm -rf dist
    pnpm exec rolldown --config rolldown.config.ts
    cp src/index.html dist/index.html
    cp public/. dist/ -r

# Serve the built site, for a browser or a screenshot script
preview port="8080": build
    node tools/serve.ts --directory dist --port {{ port }}

# Point git at the hooks in .githooks
install-git-hooks:
    git config core.hooksPath .githooks

# Stop git using the hooks in .githooks
uninstall-git-hooks:
    git config --unset core.hooksPath 2>/dev/null || true
