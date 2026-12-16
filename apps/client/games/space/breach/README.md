# Capital hull breach presentation

[Space flight](../README.md) owns the session. [The existing cut worker](../damage-stock.ts)
still picks and edits the displayed local hull. A catalog capital's visible
non-bump cut uses 0.38 of the nominal local brush (ordinary hulls still use
1.10). That is about 35% of the earlier linear footprint; paint and the
builder's existing lining further shape it. It does not change hit admission,
score, shields, integrity, collision shape, terminal destruction or movement.

[The witness](aperture.ts) inspects the edited surface from the original point
and normal. Reject a closed or still covered mouth. Accept small drifting
smoke at an open mouth; allow interior light only with nearby backing and
five clear samples at the glow plane (center and corners). The real hull
depth test still hides pixels behind the lip. This is a visual witness for
this occurrence and this revision, not a new physics opening. [DamageView](../damage-view.ts)
only admits it after the replacement has actually mounted and is still live.

[The timeline](timeline.ts) keeps up to six sources across the scene and
three per hull. A repeat on a close mouth renews its existing slot. Each
source emits a thin, cool puff about every two thirds of a present second for
12 seconds. Puffs already emitted can drift for another 2.85 seconds, under
the [same eight-slot residue budget](../../impact-residue.ts). A procedural
flame intermittently lights a seeded subset of supported sites; one lazily
allocated depth-tested pass owns all those quads. [The renderer](view.ts)
anchors each live source and flame in the moving object's frame, while
already emitted puffs retain sampled world position and velocity. Pause
does not age or spawn them. Disabled bodies cease spawning; reset clears
both anchors and clouds. No source or particles are serialized.

NPC decorative impacts and shield-only or missed contacts do not open
holes or create capital smoke. Terminal bursts and ordinary small craft
use the existing effects. This does not provide NPC topology edits or
cloud-fluid simulation. Very distant, shallow or edge-on openings can
legitimately obscure most of the flame.

Verify with `npx vitest run tests/unit/space-breach.test.ts tests/integration/assets/space-cut.test.ts`
and `npx playwright test tests/browser/space-breach.spec.ts --project=chromium-reference`.
