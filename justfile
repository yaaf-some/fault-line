default:
    @just --list

install:
    npm ci --ignore-scripts

dev:
    npm run dev

# Lint, types and unit tests. The pipeline runs the same command.
check:
    npm run check

# Build, then drive the built files in a browser.
acceptance:
    npm run build
    npm run test:acceptance
