# Apply Report

## Manual checks

None.

## Not verified automatically

None.

## Weakened tests

None.

## Subagent runs

- 2. Masking and cutting commands — 2.1–2.2 — opus — 7 tests pass
- fix: Authorization header with an unknown scheme left its value visible — 2.2 — opus — 8 tests pass
- 1. Reading session logs — 1.1–1.3 — opus — 9 tests pass
- fix: inserted user records (task notifications, interrupts, compact summaries) counted as human — 1.3 — opus — 10 tests pass
- 4. Kinds of time — 4.1–4.3 — opus — 20 tests pass
- 5. Hooks, waste and top lists — 5.1–5.3 — opus — 22 tests pass
- 3. The change: matching, counted part, stages — 3.1–3.3 — opus — 19 tests pass
- 6. The report command and its documentation — 6.1–6.4 — opus — 15 tests pass
- 7. The comparison command — 7.1–7.3 — opus — 15 tests pass
- 8. Fixes found on real logs — 8.1–8.2 — opus — 79 tests pass in four files
- fix: test review T1–T7 — 10.1 — opus — tests pass
- 9. Fixes after verify (key headers, `-u user:`, pnpm/yarn/uv runners) — 9.1–9.2 — opus — tests pass
- own tests — 10.2 — opus — 116 tests pass in seven files (`tests/profiler-*.test.mjs`, one-file command each)
- real logs — 10.3 — opus — `report --change own-tests-only` exits 0 in 4 s, 0 of 6 854 records unrecognised
