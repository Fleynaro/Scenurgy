# Compile the closed imported motion corpus

The compiler accepts only two exact public author archives. No runtime file or
URL import, donor model or converter dependency is added to playback. Acquisition
is separate so the build and verification step run offline.

| Acquisition                                                                                                               | Original license                                                                                        | Local name                    | SHA-256                                                            |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------ |
| [ACCAD Male1 BVH](https://accad.osu.edu/sites/accad.osu.edu/files/Male1_bvh.zip)                                          | [ACCAD Open Motion Project, CC BY 3.0](https://accad.osu.edu/research/motion-lab/mocap-system-and-data) | `accad-male1-bvh.zip`         | `1cd26aeac2ee7f20e3c0fe5082e633201bb136a714ae8f684a4f34c4421f4627` |
| [Quaternius Standard on OpenGameArt](https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip) | [Quaternius, CC0](https://opengameart.org/content/universal-animation-library)                          | `quaternius-ual-standard.zip` | `18ff1a7215f4852b320203e8aaf02a1578b5c8eef9027fbaedfcedc7b85a3ac2` |

With Python ≥3.10, NumPy ≥1.26 and SciPy ≥1.11:

```sh
OPENBLAS_NUM_THREADS=1 python tools/imported-motion/normalize.py /path/to/source-archives
OPENBLAS_NUM_THREADS=1 python tools/imported-motion/normalize.py /path/to/source-archives --check
```

The corresponding [catalog file](../../asset-packs/animations-clips/catalog.generated.ts)
records stable ID, donor classification, inclusion endpoints, exact duration,
root displacement, and measured authored heading change for each row. ACCAD's
`member` is the archive BVH member. Quaternius names each exported action within
`Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb`.

The binary data is little endian: N × M XYZW rotations on the unit quaternion
scale 32767; then N XYZ hip rows in mm; then N unwrapped heading angles in
radians scaled by 4096; then N two-bit left/right low-speed contact hints, then N left/right unsigned
stance-eligibility byte pairs for local sole fitting. Sample
time is uniform within each row's original active window. It does not
re-synthesize animation for perceived similarity. Local bone animation is never
copied blindly between rigs: complete donor FK precedes coordinate conversion.

ACCAD uses the middle of `Male1_A1_Stand.bvh` as a distinct donor neutral.
The retained B3 walk window covers frames 107–143; C03 run covers 12–31; both
are right-to-right stance windows. The measured endpoint capture windows
were selected without fabricated intermediate frames. Sole sliding and ground
clearance on a retargeted shape must be examined independently.
