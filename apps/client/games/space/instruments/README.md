# Gameplay instrument feed

[Space flight](../README.md) supplies the interpolated ship poses. The cockpit is an observer of those poses, not a sensor simulation: its contacts identify actual cast occurrences and their signed distance from the pilot in game coordinates. Scores, collision eligibility and movement are never decided by a screen. Free-flight contacts are neutral and spectator mode has no pilot readout.

`telemetry.ts` reads the accepted stick, drive reservoir and the same failed-exhaust mask used to draw the ship. A contact is a current attacker only during an actual NPC exchange; a trailing wing is reported separately. Hull impacts retain the normalized contact point in ship space when the hull actually lost integrity; shield flashes do not overwrite that receipt. Reset drops the previous round's receipts. Test with `npx vitest run tests/unit/space-cockpit-telemetry.test.ts`.
