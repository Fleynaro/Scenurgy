# Inspect seated contact in Player

[World types](../README.md) · [Installed seat authority](../../../../../packages/generation/rest/README.md) · [Actor projection](../../../rendering/occupants.ts)

Choose **World → Chair with seating**, select either chair construction and
a timber, then **Generate world**. Choose **Sit A · Blue** or **Sit B · Amber**.
The slot is reserved immediately. **Seated** appears only after the verified
body arrives, not at button press. **Stand** frees the chair only when the
actor has returned to the waiting position. Save a checkpoint during either
movement and **Continue** in a new session to resume the same tick.

These coloured bodies show the actual contact capsules, not human avatars.
Both the bare seat and the upholstered cushion own their real support ports.
The actor adapter knows nothing about a chair mesh, its part names, the
placement of the waiting bodies or the path they follow. It builds each
capsule once from the installed pose. Every accepted frame updates only its
centre and orientation; the head uses a sphere. A small shadow map updates
with the pose and lights the bounded support without baking highlights or
shadows into any texture.

## Player · on the same chair

The inspector frames the full admitted motion, including the way back to
each waiting position. The camera stays still when the actor changes.
These are native Babylon captures through the same control panel, not
separately posed examples.

![Both waiting beside the vacant seat](seat-vacant.png)

![A seated before checkpoint](seat-blue.png)

![B seated after Continue and A's verified exit](seat-amber.png)

## Where state lives

- [Installation](../seating.player.ts) registers a distinct catalog through
  the existing Player glob. Form and edited JSON use the same admission.
  A saved **Furniture layout** does not gain these controls.
- [The shared inspection lease](../inspection.ts) re-admits fresh generation
  and never repeats it during recovery. Rigid gates and seating share
  cancellation, first-pose rendering and the 60 Hz clock, not action grants.
- [The motion adapter](motion.ts) offers only the installed participants.
  It submits ordinary `World.Interact` actions, samples the committed phase
  and calls the acting host's contact or release check at the end of travel.
  If the check fails it holds the last pose for an explicit retry. A
  read-only continuation cannot finish a transition or issue a command.
- The simulation bookmark stores a recipe witness, exact revision and tick.
  Unrelated clocks and ticks outside the current phase are ignored. A
  missing clock resumes at the last accepted action, never a synthetic
  completed pose. No actor mesh or camera transform is saved.

This first isolated edition grants an identity-placed fixed host and two
articulated bodies. It does **not** enable arbitrary chairs in populated
layouts, human locomotion, load simulation, or a walking surface.

## Reproduce

Run `npx vitest run tests/integration/world/player-seating.test.ts` for
[two construction combinations, a mid-approach fork, denied contact and
retained Babylon matrices](../../../../../tests/integration/world/player-seating.test.ts).
The [Chromium exercise](../../../../../tests/browser/seating-interactions.spec.ts)
uses the native form, an IndexedDB checkpoint, a new page and the other
participant. It saves the initial and both seated views for visual review.
