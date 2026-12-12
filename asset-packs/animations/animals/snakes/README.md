# Axial motion

[Scores](../README.md) · [Skin](../../../animals/snakes/README.md)

[Undulation](index.ts) compiles a travelling tangent field. The bend of each
local link is the difference of adjacent heading corrections. This avoids
both stretching and accumulation of a pre-existing bind curve. A gait track
uses speed (radian amplitude), swing (waves per length), cadence (Hz), lift
(fraction of cervical elevation). Add independent head, face and root tracks
to direct the gaze and travel. These are in-place actions, not a friction
solver or a World path follower. Blinks are intentionally absent: real snakes
have clear eye coverings instead of moving lids.
