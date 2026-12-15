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

This checkpoint contains the source data, conversion tool and credits only. It does not add a runtime preview.
