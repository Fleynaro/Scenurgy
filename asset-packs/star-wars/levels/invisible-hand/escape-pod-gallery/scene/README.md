# Invisible Hand · Escape Pod Access

[Ship interiors](../../README.md) · [Structural gallery](../README.md) · [Forward bridge](../../command-bridge/scene/README.md) · [Hatch and capsule kits](../../../../props/invisible-hand/escape-pod-hatch/README.md)

## Babylon HD inspection

![Boarding state with independently opened hatches](../../../review/hand-escape-pod-access.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

Open Models → Star Wars → Levels → **Invisible Hand · Escape Pod Access**. Choose **Boarding**
for a fully open and a partially open hatch, or **Route from the Forward Bridge** for the stitched interior.

![Babylon.js view of the crew corridor and its hatch lighting](gallery.jpg)

[Open hatch and pod liner](open.jpg) · [Closed doors](closed.jpg) · [Bridge-to-gallery cutaway](survey.jpg)

The native Levels seam attaches to the actual aft doorway of the bridge. You can also build the corridor
standalone or align it to a different admitted socket. A sealed bridge cannot publish a dead passage.
The far pressure door is independent. The corridor, hatches and capsule interiors all have their own builders.

The scene builder accepts corridor, hatch, bridge, entrance, cutaway, defaultOpening and openings.
The last field maps a stable bay ID such as port-2 to a continuous open fraction between 0 and 1.
Moving a leaf in the inspector rebuilds its solid collider as well as its mesh.
The open aperture is meant to be entered crouching, not as a standing door. These are authored poses;
the model does not ship an in-game door interaction or the capsule launch sequence.

**Models interactions.** Each fitted hatch owns a separate retained control
under its stable port or starboard station identity. Its four rail vectors
follow the rotated mount. Survey cutaway only lists visible hatches; hidden
pods and static corridor parts are not exposed as controls. This does not yet
add a persistent World command or change the signed contact recipe.
