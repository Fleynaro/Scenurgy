# Venator exterior installation

[Venator levels](../README.md)

Ship-display projection mates independently built architectural modules to
measured exterior datums. It does not replace the exact local collision data
used by the standalone walkable interior. The pose is absolute in ship metres;
positive local-axis factors are applied before rotation and translation.
Normals use the inverse transpose, while local UVs, pigments, and triangle
ownership retain their original witnesses.

The [paired shutter drive](shutters.ts) references only the physical leaf,
rolling panel and rib owners of the inspection hull. It is present even
when the flight rooms are omitted. The mounted forebay is built without
its standalone shutters so the two builders do not cover the same slot.
See [the ship guide and live motion frames](../../../spacecraft/ships/venator/README.md#main-hangar-doors-in-models)
and the [three-LOD pose tests](../../../../../tests/integration/assets/venator-mechanisms.test.ts).

### Permanent starboard waist hangar

The default **Republic fleet** model and the space-sim Venator now carry the
same procedural side hangar. The entrance is in the side of the notch beneath
the command island, between the forward shoulder and flared aft wing. It is
not the red dorsal shutter. The opposite flank keeps its shallow service recess.

In **Models → Venator-class Star Destroyer → Camera locations**, select
**Starboard hangar · hull context**, **Starboard hangar approach**, or
**Starboard hangar · inside**. No preset or Interiors toggle is necessary.
All three cameras are fitted to the same scaled opening as the room itself.
The transparent atmosphere sheet is visible but excluded from solid contact.
Near, Mid and Far keep the deck at the same depth and progressively omit
small fittings (4,966 / 3,624 / 720 room triangles; 13 / 12 / 9 material draws); there is no second false wall behind the entrance.

![Side entrance below the command island](side-hangar-context.jpg)
![View through the waist opening](side-hangar-approach.jpg)
![View from the fitted landing deck out into space](side-hangar-inside.jpg)

**Generate interiors** still adds the previously available dorsal main
hangar and command bridge on Near/Mid only. The new starboard installation
does not rebuild those rooms. Physical character boarding and a connection
to the standalone corridors are not part of this visual installation.


### Side doors in Models

In **Interact**, choose **Starboard hangar doors**. Use **Closed** or **Open**
to play the drive, or scrub its slider. The default is fully open. Unlike the
red dorsal shutters (**Main hangar doors**), four rigid bevelled plates in the
side frame move fore/aft on staggered tracks. The bright lips outline a diamond
mid-travel; the panels stow under the longitudinal shoulders when open. Each
leaf is opaque and solid, unlike the independent transparent atmosphere sheet.
For the three views below the camera stayed at **Starboard hangar approach**.

![Side doors open, with the original entrance clear](side-doors-open.jpg)
![Partly open side doors form a diamond](side-doors-part.jpg)
![Side doors closed with overlapping metal lips](side-doors-closed.jpg)

The [side-doors tests](../../../../../tests/integration/assets/venator-side-doors.test.ts)
cast through the actual triangles in the open, part-open and closed positions at
every LOD and check that reversal returns each plate to its exact starting pose.
