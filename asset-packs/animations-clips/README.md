# Imported Animation Clips

This pack is independent of [procedural Animations](../animations/README.md). It
does not replace its poses, solver, or City Sandbox. It contains **45** playable
motions: 22 real ACCAD captures and 23 Quaternius artist-authored game clips.
The normalized bytes are movement only. No donor mannequin, material, character
or input archive is included.

## Credits, license, and changes

- **ACCAD Open Motion Project**, Advanced Computing Center for the Arts and
  Design, The Ohio State University. [Source and license notice](https://accad.osu.edu/research/motion-lab/mocap-system-and-data),
  [Male1 archive](https://accad.osu.edu/sites/accad.osu.edu/files/Male1_bvh.zip),
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Source motion in
  each ACCAD row is transformed to our right-handed coordinates, cropped to the
  indicated inclusive frame window, normalized against an independent standing
  reference, compressed to signed integer streams, and retargeted to the selected
  Scenurgy humanoid. The source performer, rights and motion files remain with
  the credited source; no source endorsement is implied. Use the marker data
  as reference, not a claim about an actor's solved foot contact.
- **Universal Animation Library**, Quaternius. [Author's pack](https://quaternius.com/packs/universalanimationlibrary.html),
  [the author-uploaded Standard release](https://opengameart.org/content/universal-animation-library),
  [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). This pin is
  that release, not the later v3 release. These selected animations are authored
  clips, not labeled as mocap. Normalization includes SLERP on imported rotation
  curves, 30 Hz nominal resampling, facing and stature metadata, compression and
  retargeting. The original clip name is present for every derived clip.
- [The pinned input digests and reproducibility commands](../../tools/imported-motion/README.md)
  document the exact edition and the row-by-row provenance.

## Use

After opening **Models → Animations Clips → Human · Imported Motion**, choose the
clip, then start **Animate**. Choose body profile, stature, fat and muscle, and
choose near/mid/far geometry independently of the selected motion. Preview travel
is opt-in: an uploaded action has a finite path and rewinds when the generic
viewer loops. Leave it off to inspect poses and stride. Full imported motions may
be layered with an upper-body prop performance through the sequence API; a
decorative foam prop and light cue do not create collision or gameplay effects.

Call `retargetImported(rig, clipId)` for the actor's prepared rig. It returns
a native `MotionClip`, source descriptor, sampled displacement and donor-contact
hints. By default horizontal movement remains under simulation control. For turn
simulations that already own their actor's yaw, use `facing: "controller"`.
`buildSequence(rig, cues, overlays)` creates a pure absolute-time sampler with
clamped one-shots, wrapped loops, crossfades, contact-phase matching across the
two measured capture cycles and an optional chest-descendant layer. In-place
visual blending is not a replacement for physical foot locks or a controller.
The Models card enables a bounded local vertical calibration built once per
sculpt using its actual weighted sole geometry. A short donor-phase envelope
and smoothed fit release the correction in flight. It does not change captured
horizontal trajectories, settle unrelated poses against scene geometry, or act
as movement authority. SDK callers can opt in with
`{ ground: captureSoles(rig, draws) }`.

Current omissions are deliberate: no new root collision authority, live game
migration, foot IK, source facial motion, capture props, or physics event replay.
The preview tests do not establish alignment to a chair or surface outside the
selected clip's own staging.

Initial experiment base: GitHub main `05bae4de42e53b1a62ec257df75329fdce2993a8`;
same tree `4d87fe99538057a421af599c00749d2b579cccc7` on managed Linux
`f9fb52a84a4ec4cc48a30bde1028894374110df1`.
