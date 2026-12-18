#!/usr/bin/env bash
# Runs the integration tests against Google's Firestore emulator instead of the in-memory stand-in.
# Needs firebase-tools (npm i -g firebase-tools) and the Java version it asks for (Java 25 for current
# versions). Not part of `npm test` or CI. Not yet verified end to end: see the note in README §4.
set -euo pipefail
cd "$(dirname "$0")/.."
exec firebase emulators:exec --only firestore --project test \
  "node --test tests/integration/flows.test.mjs tests/integration/ratelimit.test.mjs"
