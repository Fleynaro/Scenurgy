# Pavilion carousel

[Public Space](../README.md) · [Builder](index.ts) · [Retained geometry tests](../../../tests/integration/assets/public-space-carousel.test.ts)

In Models open `/models.html?model=public-space%2Fcarousel&preset=Garden%20pavilion`.
The single fixture `public-space:make.carousel` is new in 1.3.0. Inspector changes
rebuild the stateless plan. **Carousel revolution** instead takes the already built
table, shafts, attendants' bench carriages and carved mounts around their central
axis in a 12-second game stroke. Fixed lamps belong to a separate switch. The
native city survey is static: no people, ride simulation or breakable stock.

## Profiles

Compare [the Perm park's carriage seating](https://parkperm.ru/amusement/svadebnaya-karusel/)
with [the Santa Cruz operator's distinction between jumping and fixed mounts](https://news.beachboardwalk.com/1911-looff-carousel-fun-facts/).
These are references for a game asset, not replicas. One or more low coaches
replace complete horse stations. The ornate raised roof lantern, smaller unlit
open crown, projecting stride, carriage panels and saddle travel vary independently.
No region test appears in this provider. Examples do not replace user values.

| Controls | Effect |
|---|---|
| radius, deck, steps, aisle | Round deck, stair elevation, course count and tread width |
| stations, coaches, setback | Six to ten radial stations, up to three carriages, outside boarding aisle |
| flying, jumpers, stroke, skirts | Leg profile, opposing vertical motion and amplitude, closed coach wings |
| headroom, bays, rise, overhang | Height to spoke, number of cornice panels and pitched roof shape |
| lantern, medallions, lamps | Raised upper drum, seals and installed stationary lamps |
| timber, stone, paint, metal, trim, pad | Procedural stained wood, mineral stair, enamel, brightwork and upholstery |
| wear, polish, light, emission | Independent surface response and live marquee bank |

## Coordinates and checks

Y is up, XZ is the platform. Measure `datum.entry` at the bottom stair nose
on +Z; `datum.boarding` describes the deck rim and `datum.axis` the pole.
The first horse is placed at +Z unless replaced by a carriage. At station
`i` azimuth increases by `2π i / stations`. A guide rises through the saddle;
only the carved body and collar rise and fall. Six phased translations
approximate the cosine profile. They cancel at full travel and are followed
by a shared rotation. All installation points are independent of tessellation.

Near retains eyes, reins, stirrups and raised crest fittings. Mid keeps the
heads, bent legs, ceiling seams, carriage seats and controllable fascia lights.
Far drops the lamp bank and the fine mouldings but preserves every station,
guide, carriage, support and stair. The native mesh uses one batch per finish;
Models partitions those batches by simultaneous motion. Standard geometry
stays within the 50,000 triangle lease. High/Ultra inspection falls back to
a complete lower profile if the requested stock exceeds that lease;
the material setting remains separate. No light or shadow is baked.

The tests use actual indexed vertices, not metadata counts. Angular distance
to both station bisectors bounds the entire revolution; carriage seats and
turned guides are remeasured after the runtime partition. Opposite-control
extremes, unsupported controls, all three LODs and a non-preset combination
are also covered in the [catalogue matrix](../../../tests/integration/assets/public-space.test.ts).
These are game-space geometry checks, not physical safety or accessibility
claims. Keep public paths and surrounding foliage outside the full bound.
