# Motion studies

[Motion pack](../README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Character coordinates](../../characters/human/README.md)

This directory owns editable inputs and observations for the Asset Browser. Its entries must survive a JSON round trip through the public motion provider. A provider receives the request alone. Titles, categories, inspection notes and fixture identities stay outside synthesis. All props here are preview landmarks. They never create geometry recipes, grant capabilities, publish World events or claim a successful action.

## Situation inventory

These are authoring and review questions. They identify the minimum reusable mechanisms before tuning examples. Judge the examples by trajectories through time, including release and recovery.

| Family              | Situations to distinguish                                                                                                                                                           | What to inspect                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Traversal           | Stroll while telling a story, sprint across a line, limp uphill with a bag, carry a crate up steps, sidestep a puddle, jump a gap, crawl under a bar, climb between staggered holds | Alternating support and clearance, weight shift before takeoff, pelvis relative to wrists and ankles, planted contacts on different levels |
| Conversation        | Greet someone across a square, count on fingers, whisper a secret, disagree and relent, meet a partner's palm, bow to applause, explain a route, conduct a choir                    | Eye lead, asymmetric accents, speech pauses, staggered finger extension, independent secondary actor timing and shared meeting point       |
| Handwork            | Sip, bite, pour, wipe, take notes, type, paint, stir                                                                                                                                | Phase between object and mouth, arcs around rims, individual digit work, wrist orientation, tool tip on a plane                            |
| Controls            | Slide a door, pull a lever, push a button, follow a rail, steer during a conversation, pedal, row, pump                                                                             | Moving parent frames, changing grip, opposing pedal phases, two contacts on one object with independent side offsets                       |
| Sport and rhythm    | Pitch, catch, shadowbox, cover and duck, skate, turn on a dance beat, stamp and clap, balance on one leg                                                                            | Release and recoil, asymmetrical protection, projected support, hip travel and delayed arm accents                                         |
| Effort and recovery | Sit down, wake from sleep, startle at an impact, fall backwards, recover from a stumble, stretch a sore shoulder, hoist a load, push a cart                                         | Compression, counter-motion, change of supporting surface, trunk lag, limb reach while the base moves                                      |

## What if?

A moving frame can be a wheel, a tray or a handhold. Changing the frame path should carry every local anchor through the same rigid transform. Replacing the surrounding gait or speech should leave feasible hard constraints intact. A far-away anchor must remain visibly unresolved and produce a diagnostic. An independent test combines carrying a moving fixture with a spoken reprimand and renames the anchors. A new compatible provider needs its own registration and numerical review, without any catalog dispatch in the solver.

The playable studies are scoped visual interactions. They have no dependency on director planning or semantic inference. In particular, choreographed contact is only intended contact. Physical friction, object ownership and action success require separate World observations.

## Authoring and replay

[The index](index.ts) combines 48 foundation scores in six families with eight solo stunts, twelve duets, twelve freerunning routes, ten ensemble pieces, fourteen staged exchanges, seven sword duets and seven light studies. Open [traversal](traversal.ts), [conversation](conversation.ts), [handwork](handwork.ts), [controls](controls.ts), [sport and rhythm](rhythm.ts) or [recovery](recovery.ts) for the exact inputs. The [authoring helpers](authoring.ts) only construct plain records. No callback, reference to a browser object or compiled state is stored in a preset. The arrays are shared throughout the page lifetime. Decode a private copy before making editor changes.

```ts
import { humanMotion } from "@scenurgy/animations-pack";
import type { AssetRig } from "@scenurgy/asset-sdk";

function replay(rig: AssetRig, selected: number) {
  const study = humanMotion.presets[selected];
  if (!study) throw Error("Select an installed motion study");
  const request = humanMotion.decode(JSON.parse(JSON.stringify(study.request)));
  const program = humanMotion.compile(rig, { ...request, seed: 508 });
  return program.sample(request.duration * 0.5);
}
```

Durations, event positions, starts, fades and speech cues are in seconds. Curve phases range from 0 to 1 within a pass. The catalog's `arc` uses cubic eased intervals. Use `line` to cross a sequence of evenly spaced points without coming to rest at every sample. A prop's clock defaults to the whole score. See [timed signals](../synthesis/README.md) for validation, repetition and dependency rules.

All dimensions refer to a 1.76 m rehearsal rig unless marked relative. Positive X is anatomical left, Y is up and +Z is forward. Rotations use radians. A wrist target denotes the wrist joint, usually several centimetres behind a handle or fingertip. A foot target denotes the ankle, about 75 mm above a flat sole on this rig. The origin for a standing actor is on the floor. The `root.move` field offsets the pelvis from bind. The actor frame follows this displacement, so a crouch also lowers targets expressed in that frame. Use a world target for a floor anchor that must stay fixed.

The `fit` helper converts anatomical reference paths into stature fractions, including every keyed value. On the receiving rig a 1.55 m actor therefore waves proportionally lower than a 1.96 m actor. The rehearsal holds also adjust along fixed posts. Furniture, the pedal assembly and the button panel keep their metre dimensions. The `style` track on the promenade uses a seeded energy range and a rising expression curve. The uphill walk instead increases fatigue while the bag remains attached to the hand.

- In the stair study the crate sits in the actor frame. Both hands address different local offsets on the same prop, independent of shoulder sway. At 1.5 steps/s the speed of 0.525 m/s yields 0.35 m between consecutive mid-stance samples. Changing tread pitch requires changing speed or cadence as well.
- The crank rotates through two turns. Each pedal counter-rotates by the same amount to keep its surface level. The foot target sits above the pedal in its own coordinates. The same rule lets a spoon move around a bowl without accumulating twist in the wrist.
- An object attached to a joint, such as the conductor's baton, reads the final joint pose. A wrist following a moving handle uses an independent frame. A target cannot be driven by its own follower.
- In the high-five, the second actor has an independent score and a stage placement. A test composes both hierarchies and compares points on the palm pads at the shared instant. The other actor inherits the same rig and appearance. There is no automatic negotiation between performers.

## Inspecting a change

Run `npx vitest run tests/integration/motion-catalog.test.ts` at the repository root. The [integration fixture](../../../tests/integration/motion-catalog.test.ts) decodes JSON, removes the provider catalog, reconstructs world poses from parent-relative deltas and checks the visible changes specific to each score. It samples the reference body at least 30 times per second and tests a backward seek. Additional 1.55 m and 1.96 m rigs repeat the full list at 21 phases plus event instants, with all other morphology controls at defaults. Contact tolerance is 3 mm at a solved pivot. The 11 m/s positional and 27 rad/s angular limits flag discontinuities in this bounded fixture. They are regression alarms, not universal biological limits.

Use `node tools/provider-fixtures/storyboards.mjs sip pedal high-five` for a short capture pass or omit the IDs to regenerate every sheet with the [browser runner](../../../tools/provider-fixtures/storyboards.mjs). Inspect both endpoints, release and contact frames and playback between them. The integration checks detected a disappearing eyelid hold and protect against an abrupt brush-hand turn and feet moving below the rehearsal floor. Geometry at the skin surface needs separate visual checks.

The set uses authored contact frames. Extreme stature or limb length may require moving a fixed prop or selecting a different approach. A joint meeting a target does not prove that all the fingers clear a solid or that a plantar surface supports a load. The handwork examples animate tools and facial response without changing liquid, ink, paper or food. Ball trajectories, steps and falls are choreographed. The static support projection can be outside the footprint during transfer to a seat or mat. These limits are particularly important when using a study as a starting point for an interactive scene.

## Aerial and paired scores

[Jump](stunt-aerials.ts) transfers the pelvis between two ground marks with a free rotation in flight. [Leap](duet-aerial.ts) couples a similar flight interval to a leg split, tuck and optional yaw. Both return ordinary tracks, so the same launch can sit under different upper-body performances. [Pair staging](duet-staging.ts) places a second independent score on a common clock. Its optional category changes only the browser listing. Neither actor can silently pull the other into position. Changing an origin without changing the partner's local pins can break a rendezvous.

The [stunt probes](../../../tests/integration/motion-stunts.test.ts) and [pair probes](../../../tests/integration/motion-duets.test.ts) measure floor clearance, continuity and timed separation on solved poses. Use the same tests after changing flight duration or stance width. Increasing travel without adding swing time can exhaust a leg's reach.

## Freerunning

[Twelve routes](freerun.ts) combine [flights](freerun-flight.ts), [suspended grips](freerun-bars.ts) and [moving obstacles](freerun-balance.ts). Static holds and translating bars use the same parent-local pins. [Route tests](../../../tests/integration/motion-freerun.test.ts) replay three body settings at 60 Hz, replace a moving grip by a live observation and exercise an out-of-reach negative case. The gate, shutter and trolley have additional sampled joint-clearance checks. A joint envelope cannot certify continuous clothing clearance. The coloured apparatus is rehearsal scenery.

## Ensemble

[Ensemble scores](ensemble.ts) combine [passing](ensemble-passes.ts), [group timing](ensemble-floor.ts) and [shared work](ensemble-work.ts). The [staging functions](ensemble-staging.ts) express a common cue in each local space. The [three-body-size tests](../../../tests/integration/motion-ensemble.test.ts) check the solved positions, including a negative test that moves a receiver off the path. Review the ball, hand and floor together. In the arch shot the passing performer is briefly hidden behind a partner from the default angle. The [side view](../previews/storyboards/ensemble-bridge-left.jpg) shows the joined palms and the runner together at the passage marker. The measured rendezvous and clearance checks do not model forces, loads or cloth.

## Stage exchanges

[Fourteen exchanges](exchanges.ts) assemble [hand contacts](exchanges-contact.ts), [passes](exchanges-passes.ts) and [aerial evasions](exchanges-flight.ts) from [shared poses](exchanges-phrases.ts), foot transfers and flights. The [fixture](../../../tests/integration/motion-exchanges.test.ts) checks both actors in one world frame. The 40 Hz sweeps on short and tall bodies check 17 representative pivots per actor against their opposite numbers as well as bone speeds and floor clearance. Shifting just one hand in time must break that meeting. These are staged movements with sampled clearances. They do not prove continuous contact between two skinned bodies.

## Stage swords

[Seven performances](crossings.ts) combine approach, elevation changes, held and passing crossings, ducking and returns. [Projection of a phrase](phrases.ts) turns the same sparse, ordered marks into ordinary scalar curves, e.g. the path of a control and the accompanying spine rotation. [Pair staging](crossing-staging.ts) projects each meeting into both local stages. The control drives a rigid colour proxy and a wrist. Moving only one actor would make the intersection fail. The [regression](../../../tests/integration/motion-crossings.test.ts) inverts the rendered transforms independently on three statures, checks that both finite faces reach each marker, tests the grip and measures elbow continuity. The short glint is a reversible visual effect. No collision result or world action follows from it.

## Light and impact

[Seven performances](impacts.ts) share [timed responses](impacts-staging.ts) with a [reversible light envelope](phrases.ts) also used in the sword duets. A cue can drive a blink, a chest impulse and a later neck movement while the hands follow a moving frame. The lamp, passing storm, yielding barrier and two witnesses exercise the same clock as the stylized pistol and shotgun shots. Coloured blocks stand in for stage props. Light, body motion and timing are the entire effect. The [impact regressions](../../../tests/integration/motion-impacts.test.ts) compare live samples before, during and after the cues. The catalog sweep also replays all seven on short and tall rigs.
