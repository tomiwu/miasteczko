# Miasteczko

This repository holds a 3D browser game in TypeScript and Three.js for a 7-year-old player.

## Rules that checks cannot enforce

- Use ASD-STE100 Simplified Technical English in code comments, commits, pull requests and docs.
- Put all player-facing text in `src/strings.ts` in simple Polish for a 7-year-old.
- Keep the game safe for children: no chat, no ads, no external links and no data collection.
- Keep personal data and real family names out of the repository and the game.
- Follow the real Uniejów geography in `docs/concept/town-layout.md` for the 3D town map.
- Run `scripts/precommit.sh` before each commit.
- When you fix an agent error, apply shift left: add the earliest check that catches that class of error, and prove it fails without the fix.
