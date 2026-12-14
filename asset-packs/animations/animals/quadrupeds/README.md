# Paw and hoof locomotion

[Animal motions](../README.md) · [Two-link solver](../../kinematics/links.ts)

[Balanced stride](../balance.ts) reads fore/hind root, bend, hock and foot landmarks on
each side. It solves a two-link chain against an animated wrist target then
removes the accumulated rotation to keep the terminal sole level. In stance,
the paw moves backwards on an in-place treadmill. In flight a raised cosine
returns the paw without a velocity jump. Speed is in mean proximal-root heights
per second; cadence is strides/s; swing specifies an ipsilateral phase
offset in turns. At normal speeds 0.25 yields a four-beat walk and 0.5 a
diagonal trot. Stance below half a cycle permits suspension phases. Support
evidence is reported only near ground level, not for unreachable requests.

In the Gallery try Walk, Diagonal trot, Running trot, Listen or Pounce. Watch
the eyes, tongue, paws and tail while scrubbing backwards. The in-place
cadence is a preview, not autonomous World navigation or contact dynamics.
