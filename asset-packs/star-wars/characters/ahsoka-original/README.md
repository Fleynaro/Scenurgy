# Ahsoka Tano · Original mesh

Select **Ahsoka Tano · Original mesh** under **Models → Star Wars → Characters**. This is the original-geometry edition, not the procedural sculpt. The gallery builder loads native TypeScript geometry, generates materials independently, and does not fetch or parse a model file.

## Source and attribution

The intact geometry comes from the owner's supplied `ahsoka_default` export from the Movie Battles II model set for *Star Wars Jedi Knight: Jedi Academy*. The export does not identify a mesh author or declare a license. The upstream GLB, images, original UVs, animations and material definitions are not included. Section and draw boundaries preserve the intact character; dismemberment caps are omitted.

## Retargeting

+X is actor-left, +Y up, +Z forward. Inverse binds are inverted for their absolute source-space pivots, then the same uniform metre conversion is applied to vertices and rig landmarks. Every nonzero source influence is mapped and normalized into the installed Ara **61-joint hierarchy**. Multiple original facial articulators collapse to the head; independent source facial animation is not claimed. Source anchors, normalized weights and the fitted bind pose are independent of material quality. No original animations are replayed. A minimum distance between planted ankle tracks prevents the broad original boots from crossing during running without changing their shape.

## Verification and limits

The tests compare every oriented triangle and actual joint name/parent pair to source-derived references. The original headdress already intersects the original tunic in the unchanged bind mesh (76 triangle pairs); the fitted nod introduces no new crossing triangle pairs in sampled triangle-intersection checks. The locomotion inspection fixes opposing boot penetration but does not simulate cloth. Neutral topology and positions are unchanged.

## Face, expressions and speech

In Models, choose **Face** and an expression, or select **Speech: M-A-E-O-U** in the motion clip selector. The 2.8-second speech rehearsal includes five keyed visemes, a return to neutral, and small head motion; it is not an audio lip-sync system. Walk and nod can play under any manual expression. **Sadness, Surprise, Anger and Smile** combine independent brow, lid, cheek, jaw and lip controls. Individual action coefficients can also be inspected. Left/right are the actor's left/right.

The 51 supported ARKit controls deform actual original vertices. **TongueOut is unavailable**: no independent tongue was verified in this source. Rest face, topology, pigmentation and the original vertex normals stay intact. The eyelid, outer/inner lip, jaw and globe surfaces use anatomical source islands and original skin groups, not UV images. A product corrective keeps the lips together with both jawOpen and mouthClose active. UV-chart corners are shaded by transporting their original smooth normals together; unrelated eye/face meshes and intentional normal seams stay separate. This does not subdivide a low-polygon silhouette.

The face atlas is generated procedurally at 1024 square, each iris at 256 by 128; neither original UVs nor texture pixels are used. Scalar roughness/metallic and independent local material detail handle lighting. The production unit tests cover both the procedural materials and the face and body geometry.
