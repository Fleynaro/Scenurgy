# Shopping centre · Торговый центр

[Russia](../README.md) · [Every parameter, range and default](controls.md) · [Models examples](gallery.ts) · [Camera plan](views.json)

Open **Models → Russia → Commercial buildings → Shopping centre**. This is one
construction system with **88 independent pins** plus the variation seed,
distance schedule and opt-in damage. The supplied references informed the
building forms, not a map address or a licensed tenant identity. Category words
are original channel-letter drawings, not photos, bitmap advertisements or
trademarks. There are no preset-name tests in the survey.

![City arcade](arcade.jpg)

## Start from a frontage

| Example              | Edit this first                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------- |
| City arcade          | Change the two wings independently or reduce the sign stacks to reveal more shop windows.            |
| Neighbourhood        | Keep the short cassette frontage; vary the blue uprights, shop ledge and entrance width.             |
| Rotunda              | No wings. Change the flat centre fraction, radius projection and cheek subdivisions together.        |
| Tower and media wall | Move the directory to the other end, raise the truss or reduce the billboard area.                   |
| Upper box            | Change the number of blind top floors and bring the upper wall forward.                              |
| Gabled trading hall  | Adjust the ridge rise, entrance ribs, glazing and upper vents.                                       |
| Regional market      | Six entry pairs, service bays and daylight strips. Shorten one wing to move the entrance off centre. |
| Vacant wing          | Boarded glazing, mixed repairs, closing tenants and a stepped skyline. Restore each independently.   |

| District shops · straight entry                              | Pavilion · elliptical curtain                   |
| ------------------------------------------------------------ | ----------------------------------------------- |
| ![Compact cassette facade with four shop bays](district.jpg) | ![Two-floor rotunda without wings](rotunda.jpg) |

| Raised directory · media panel              | Regional market · high oblique                               |
| ------------------------------------------- | ------------------------------------------------------------ |
| ![Tower rising from the end bay](tower.jpg) | ![Wide market, clerestory strips and roof plant](market.jpg) |

| Entrance · transparent lobby                                             | Stepped wings · vacancy and repairs                                          |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| ![Real glazed vestibule, paired slides, canopy and lights](entrance.jpg) | ![Shattered lites, timber boards, empty signs and concrete wing](closed.jpg) |

## Survey and ownership

- [Plan](survey.ts): metres, +Y up, +Z street. Each wing grows **outward**
  from the central hall; the total street width is `span + bay × (leftBays + rightBays)`.
  Zero bays removes that wing. Wing floor offsets clamp to 1–8 storeys; setbacks
  reserve at least six metres to the rear loading datum. The area readout is
  nominal enclosed core area, not retail lettable area or a bounding rectangle.
- [Atrium](atrium.ts): straight centre chord plus two optional elliptical cheeks.
  The flat chord reserves at least 3.65 m; each pair needs 3.44 m. The number of
  pairs is capped by that clearance and a moving leaf must fit behind its own
  sidelight. Cheek count fits the remaining run at about 1.09 m per bay; below
  0.36 m use a flat return. Projection is at most 1.55 times the half-run.
  Storey slabs and the curtain share exact endpoints. The public glass lobby
  has real depth, transoms, uprights, floors and a rear closure. It is **not**
  a walkable simulation of a mall interior.
- [Frontage](wings.ts) and [envelope](facade.ts): shop bays, cladding, frames,
  mullions, transoms, tenant stacks and upper ribbons have distinct stable
  ownership paths. A directory replaces its own window bay. Tower rise needs
  an existing wing on the selected side. The media board spans free bays
  only. The upper end-wall window grid appears when return glazing exceeds
  0.61. A tiny opening ratio below 0.055 yields a blind panel.
- [Portal](entry.ts): each glass pair has one live opposing-slide control.
  The separate loading shutters compress toward the header, an approximation
  of coiling. Width limits loading bays to one per 4.2 m of warehouse. Door guides
  and lighting are not imaginary controls: the viewer exposes only installed
  moving stock and working light banks. The door glass and frames travel together.
- [Signs](signs.ts) and [roof](roof.ts): dimensional Cyrillic strokes on
  independently hued tenant cassettes, a seeded 19-word cycle, a framed
  rooftop name and optional
  trussed directory. Raising the central gable replaces the flat-roof plant
  there. Equipment count and skylight rows are capped by actual width.
- [Physical stock](finishes.ts) is separate from coating. Age changes paint;
  oxidation affects metal; grime changes surface weathering and streaks;
  neglect vacates signs and disables individual sources. Cracks do not remove
  unrelated windows. Glazing loss can leave remnants or independent boards.
  **Eco, Standard, HD and Ultra HD materials** are renderer budgets and never
  change these facts. Only opaque-backed storefront panes may receive optical
  room charts. The actual clear glass vestibule, loading bays and roof do not.
  No shadows, reflections or room lighting are painted into a surface.

## Contracts and limits

The public `russia:shoppingCentre` operation seals three conservative contact
schedules, a grade support, physical substrates and semantic hit ranges. It
does not advertise an accessible interior or register a city placement rule.
In Models, **Destructible** is off by default. Enabling it generates brittle
glazing and metal sections separately from the closed masonry cores behind
each wing. Only ground-bearing stock is fixed. The real display gallery is
not filled in. No optical room is projected onto damaged glazing. The
[integration tests](../../../tests/integration/assets/russia-shopping-centre.test.ts)
strike a real shop window, check decreasing section depth at three consecutive
impacts on the occupied stock just behind it, validate the exterior
SDK build, verify paired slides and independent dock actuators, compare
detail tiers and check all preset schedules. This is not certification of
every collapse sequence, device, extreme assignment or saved World.

**Geometry Eco / Standard / High / Ultra** changes physical detailing:
seams and extra rails, then cap strips, fixture hardware and soffit blades,
then glazing seals and rooflight ribs. **Near / Mid / Far** is independent;
distant views omit small hardware, letters and profile subdivisions, then
replace recessed glass stock with aperture quads. Foundations, structural
proxies, orientation and address of surviving parts remain stable. Particularly
large custom combinations may exceed the SDK record cap; reduce bay, floor or
panel counts rather than losing part semantics.

## Measured examples

The seven images here are direct **1280 × 720** Babylon/Chromium captures
of the Near + Ultra geometry + Ultra HD material variants, in the shared
Models landscape context. The table holds the City arcade seed and Ultra HD
materials fixed. These are source mesh counts and geometry payload bytes,
not texture memory, GPU draw counts or mobile performance predictions.
The review bound the live door mechanisms before drawing.

| Distance | Geometry | Triangles |     Bytes | Source meshes |
| -------- | -------- | --------: | --------: | ------------: |
| Near     | Eco      |    13,260 |   783,240 |            17 |
| Near     | Standard |    19,106 | 1,101,996 |            18 |
| Near     | High     |    20,690 | 1,187,532 |            18 |
| Near     | Ultra    |    22,010 | 1,258,812 |            18 |
| Mid      | Standard |    13,260 |   783,240 |            17 |
| Far      | Standard |     4,676 |   313,176 |            15 |

## Reproduction

```sh
npx vitest run tests/integration/assets/russia-shopping-centre.test.ts
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs .retail-review asset-packs/russia/shopping-centre/views.json
```
