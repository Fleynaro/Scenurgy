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
