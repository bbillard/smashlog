#!/usr/bin/env bash
# Tests unitaires des fonctions pures (src/utils/**/__tests__/*.test.ts).
# Compile avec tsc puis exécute avec node:test (voir scripts/test-alias.cjs).
set -euo pipefail
cd "$(dirname "$0")/.."
npx tsc -p tsconfig.test.json
files=$(find .test-build/src -path '*__tests__*' -name '*.test.js' | sort)
if [ -z "$files" ]; then echo "Aucun test trouvé"; exit 0; fi
node --require ./scripts/test-alias.cjs --test $files
