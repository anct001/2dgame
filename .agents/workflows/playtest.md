---
description: Play the current build in the browser and report what feels wrong
---

1. Run `npm run dev` in the background and open the local URL it prints in the browser.
2. Start a new game. Play for several in-game days at 1× and fast-forward speeds: place a farm, tents and a
   campfire, change jobs, click villagers, buildings and monster zones, and open each panel section.
3. Watch the browser console for errors and note them with the steps that caused them.
4. Note anything confusing or hard to read: panel text, numbers without units, buttons that do nothing,
   overlapping map dots, warnings that never clear.
5. Use the `playtest-report` skill (analyze mode) on your notes; file each defect with the `bug-report`
   skill. Put a short list in `docs/STATE.md` under "Next" (prefix each with "Playtest:", link the
   report and bug files). Fix only small UI issues yourself (then `/check`); hand the rest off with
   `/handoff`.
6. Stop the dev server.
