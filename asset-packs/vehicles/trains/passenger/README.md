# Passenger rolling stock

[Rail vehicles](../README.md) · [Vehicle requirements](../../AGENTS.md) · [Builder architecture](../../../../docs/BUILDER_ARCHITECTURE_PLAN.md) · [Optical surfaces](../../../../docs/SEMANTIC_VISION_PLAN.md)

This branch of the rail provider defines car body styles, multiple-unit driving ends and passenger accommodation. The parent owns the formation, wheelsets, track, body transforms, material palette, metadata writer and all SDK calls. Body recipes use right-handed car-local metres, with X across the track, Y up from rail level and Z towards the driving end. A reversal rotates the whole local frame.

## Inspector contract

[Controls and role vocabulary](controls.ts) define the fields, initial values, inclusive limits, steps, units, select alternatives and conditional visibility for a single formation. Applicability is the union of its vehicles. Hiding a control keeps its assignment available when a matching car returns. All measurements precede uniform scale. Percentages describe the usable styling interval within the current body. Widths and pitches marked nominal allow for a whole number of openings between doors. Door count zero selects the service default. Demands larger than the available space are bounded by the clear body run.

| Group                   | Purpose                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| Passenger shell         | Shoulder ellipse, gutter, roof, skirt, fluting, pinstripe, gangway closure and end markers          |
| Passenger glazing       | Bay pitch, aperture proportions, corner radius, frame, ribbon, bars, curtains and shades            |
| Boarding                | Vestibule count, distribution and dimensions, leaves, finish, glazing, rails and passenger controls |
| Driving trailer         | Profile, nose proportions, mask, windshield divisions, wipers, lamps, hatch, route and driving desk |
| Passenger accommodation | Floor and ceiling treatments, row pattern, furniture dimensions, luggage storage and straps         |
| Special accommodation   | Upper floor and stair, compartments, berths, restaurant fittings and baggage shelves                |

A single layout must supply both the physical openings and access or seat datums before any tessellation choice. A short express body with many wide doors and a long bi-level car with sparse individual seats exercise the same partition. The baggage configuration has no passenger seat claim. A visibility rule grants neither a gameplay interaction nor proof of a navigable route.

## Visual study

The three supplied photographs suggest a straight fluted sleeper waist, a white swept cab with a dark curved screen and a low urban tram with a continuous side ribbon. Additional proportion references include the [Velaro front and side transition](https://kolejowyportal.pl/siemens-mobility-pokazal-na-innotrans-pierwszy-szybki-pociag-velaro-dla-egiptu/), [T9 panoramic windshield](https://saguez-and-partners.com/en/projets/tramway-t9) and [MÁV KISS staircase and handrails](https://www.mavcsoport.hu/mav-szemelyszallitas/kepgaleria/utazas-csaladdal-kiss). No reference artwork or manufacturer insignia is loaded at runtime.

Check the declarations with `npm run typecheck` and `npx eslint asset-packs/vehicles/trains/passenger` from the repository root. Geometry and optical verification require the parent provider and are separate from schema validation.
