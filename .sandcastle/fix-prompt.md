Fix the failed check or CI log below.

Rules:

- Apply shift left: fix the root cause and add the earliest check that catches the same class of error.
- Run `bash scripts/precommit.sh` in the foreground and verify it passes.
- Commit the fix cleanly.
