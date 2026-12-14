# Studio registration · Characters 1.4

Both **Human** and **Alien & fantasy species** use the two distinct Blender
Studio base meshes. The frame slider interpolates correspondences, not a
uniformly scaled copy. The game still receives its own joint palette,
attachment frames, semantic surfaces, sparse facial displacements and three
render budgets. It does not display a second avatar under the current body.

## What reaches the renderer

- `projection.ts` slices each closed triangle cage at corresponding heights,
  registering chin, lip seam, nose apex, eye and crown. Width, rear skull
  extent, temple depth and the anterior depth field are measured independently.
  At a neutral pose the skin follows these measurements; an edit is a **delta
  from the prior neutral drawing**, evaluated in the same local coordinates.
  This is why an edited nose can travel, why increasing cheek mass still works,
  and why hair and brows fit the same frame as the face.
- The source sockets are open and the lips static. The fitted face uses the
  animated eye and lip inserts, not a duplicate closed shell behind the
  opening. The posterior skin runs from the collar through the nape to the
  measured skull. It shares the mandible and vault vertices, normals, bone
  weights and jaw morphs rather than intersecting two closed volumes. The
  chin pad and pinnae remain procedural.
  Muzzle, crest, horns, eye enlargement and long limbs still come from
  species morphology. A strong muzzle reduces the transferred nasal bridge.
- Radial sections transfer waist, abdomen, back and limb relief. The bind
  stance, shoulder and elbow clearances, contact soles and attachment datums
  remain rig constraints. The shoulder root is not a raw transverse scan
  through a connected arm. Armholes taper out the displacement; padded
  jackets bridge more relief than skin does. Garments **replace** covered
  anatomy at the same seams instead of inflating a second layer over it.
- Near uses the indexed distal patches for exposed hands and bare feet.
  Gloves, shoes and smaller LODs retain their corresponding tailored
  topology. Native skin and garment materials are used throughout; Blender
  UVs are not projected blindly onto surfaces with different topology.
- This is a retopology, not photographic likeness, captured expressions or a
  raw cage preview. The two endpoints are normalized to the same reference
  stature. Existing head, body, tone, garment and species handles remain
  independent. Exact 1.3.0, both 1.2.0 manifests and earlier packages keep
  their prior constructions. No edition discriminator enters user parameters.

## Rebuild and verify

Run `npx vite-node tools/register-studio.ts` at the repository root when
changing the source sculpts or their chart correspondence. This uses the
authoring-only entry point, not a network call. `sections.ts` contains
16,210 signed hundredth-mm samples (32,420 bytes before base64); each
endpoint table is decoded lazily at most once per worker. The old editions
do not decode them. No triangle scans run per character or per animation
frame.

`tests/integration/assets/human-studio.test.ts` checks the regeneration,
independent triangle cuts at both endpoints and the 50% blend, lid seating,
lip depth, torso width and shoulder socket. Measurements below are the
source and delivered **half-widths** or **anterior depths**, not bounding
boxes of combined skin and clothing. The portrait is normalized from the
source 239 mm to the existing 230 mm head, with its origin shifted to the
upright neck. The waist is in the 1.76 m reference body, in mm.

| Anatomical measurement | Male source | Male Near | Female source | Female Near |
|---|---:|---:|---:|---:|
| Nose depth | 109.38 | 109.06 | 113.11 | 112.84 |
| Jaw half-width | 60.36 | 60.88 | 59.15 | 59.52 |
| Temple half-width | 77.23 | 78.17 | 78.04 | 78.64 |
| Waist half-width | 153.39 | 153.10 | 128.57 | 129.23 |

Numbers are representative, rounded before display; tests allow for the
actual interpolation, chart quantization and triangle station spacing.

`tests/integration/assets/human-neck.test.ts` compares posterior depth at
three stations to independent sections of both original sculpts and their
blend. All LODs must share one closed edge loop between jaw, neck and skull.
The gallery rig exercises that loop in Babylon with opposing head turns,
a walking clip and an open jaw.

Measured tibial sections transfer width and depth independently, retaining
heel, knee and cuff anchors: neutral low-calf diameters are now 107/106 mm
versus 110/108 mm at the source (formerly 93/89 mm); see
`tests/integration/assets/human-studio-calves.test.ts`.
