# Horse

[Animals](../README.md) · [Fitted body and LOD costs](../imported-horse/README.md) · [Gaits](../../animations/animals/quadrupeds/README.md)

Open `/models.html?model=animals%2Fhorse` for **Bay**. For a saddled horse,
open `/models.html?model=animals%2Fhorse&preset=Trail+mount`. The original
ten presets remain editable: Bay, Trail mount, Arabian, Clydesdale, Friesian,
Shetland pony, Palomino, Appaloosa, Thoroughbred and Plains zebra.

![Bay in Models](gallery-reference.jpg)

![Trail mount walking with saddle, blanket and bridle](../imported-horse/walk.jpg)

## Controls

The [original Horse recipe](index.ts) exposes 41 controls, plus the mesh
LOD. Continuous values not explicitly bounded below are in [0,1].

- **Conformation:** `height` is nominal withers height, 0.72–2.10 m;
  `length` stretches the back between shoulders and rump (0.78–1.24).
  `barrel` adjusts girth and depth, `chest` shoulder width, `slope` croup
  fall. `neckReach`, `neckArch` and `throat` move and shape the neck;
  `bone`, `pastern` and `hoof` fit the lower leg and foot contacts.
- **Head:** `headSize` (0.81–1.19), `bridge`, `ear`, `eyeSize` (0.65–1.38)
  and `eyeSpacing` (0.88–1.10) fit the brow, ears, eyelids and mouth.
- **Hair:** `mane`, `crest` and `forelock` control reach, volume and locks.
  `tailLength` affects the docked tail and `tailBrush` controls its spread.
  A value of zero for added locks leaves the original continuous crest.
- **Pigment:** `base`, `dark`, `light`, `iris`, `tongue`, `maneColor`,
  `muzzle` and `hoofColor` are packed sRGB dyes. `pattern` selects plain,
  pinto, dapple, leopard or striped; `seed` (integer 0–65535), `variation`,
  `blaze`, `snip` and `sock` vary the coat, forehead, muzzle and stockings.
- **Riding equipment:** `saddle`, `bridle` and `blanket` toggle independent
  gear. `seat` adjusts saddle depth; `leather` and `cloth` are sRGB dyes.
  The saddle mount and cloth follow the trunk; the noseband and buckle
  pair follow the head. Far omits the stirrups, not the mount.

## Motion and expressions

**Animate** exposes the original clips, head direction, individual blinks,
jaw and tongue controls. **Motion** uses the standard quadruped solver.
The tongue extends only when the jaw opens. The bridle encircles the bridge
behind the opening, rather than sealing the jaw with a solid plug.

![Head in the HD viewer](portrait.jpg)

![Open mouth in HD](jaw-open.jpg)

The [fitted skin test](../../../tests/integration/assets/imported-horse.test.ts)
compares the former schema and rig, exercises each field against actual
output, checks shared limb topology and closes the lip edges at three
apertures. The [procedural baseline](../../../tests/integration/assets/horse-profile.test.ts)
and signed World 1.0.0 provider remain independently verifiable. This
replacement affects Models and its motion preview; it does not rebind a
saved World. It is not a dynamic rider, cloth or veterinary simulation.
