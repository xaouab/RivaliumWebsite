#!/usr/bin/env bash
set -euo pipefail
export NEXT_TELEMETRY_DISABLED=1

bun install --frozen-lockfile
if [[ $BUNDLE == true ]]; then
  bun "$GITHUB_ACTION_PATH/configure.mjs" "$SERVICE"
fi

files=(package.json bun.lock bunfig.toml)
case "$SERVICE" in
  accounts)
    bun run prisma generate
    bunx --package typescript@5.9.3 tsc --noEmit
    bunx @biomejs/biome@2.3.11 lint --only=suspicious/noDebugger src
    bun run test
    bun run build
    files+=(src prisma templates tsconfig.json)
    if [[ -f api-documentation.json ]]; then files+=(api-documentation.json); fi
    ;;
  website|admin)
    bun run lint
    if [[ $SERVICE == website ]]; then bun run typecheck; else bun run tsc --noEmit; fi
    bun run build
    files+=(.next next.config.mjs)
    if [[ -d public ]]; then files+=(public); fi
    ;;
  bot)
    bun run tsc --noEmit
    bun run build
    files+=(dist)
    ;;
  *) exit 64 ;;
esac

if [[ $BUNDLE == true ]]; then
  tar --exclude='.next/cache' -czf "$RUNNER_TEMP/release.tar.gz" "${files[@]}"
fi
