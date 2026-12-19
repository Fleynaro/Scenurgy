# Russian modern streets: appearance profile

This pack extends the existing road sign, signal and pole descriptions.
It is fictional world dressing, **not legal guidance, retroreflection
certification or a design for use on public roads**.

* The [official traffic rules illustrations](https://www.mos.ru/upload/content/files/c5b2402bbee83c361271706a02447d37/1090-PPRFot23101993_Opravilahdoroj_dvij%28sizmna16072025deistvs26072025po28022029%29.pdf)
  and [Rosstandart sign catalog entry](https://protect.gost.ru/gost/details/39b75217-29bd-492b-94f4-c0dccb72b299)
  guide the yellow priority diamond (2.1), red give-way triangle (2.4),
  opposite pedestrian silhouettes on blue squares (5.19.1 / 5.19.2),
  and the two-car illustration on the optional no-overtaking disc (3.20).
  Stroke figures and car shapes here are simplified renderable artwork.
* The portrait yellow-green crossing backing follows the provided street
  photograph and the optional high-visibility backing in that sign family.
  It is visible base colour under scene lighting, not an emissive outline
  or a simulated retroreflective polymer. Blue boards without the
  supplemental backing remain available. The photo is not redistributed.
* The [official T.1 silhouette reference](https://www.mos.ru/upload/documents/files/237/GOSTR52282-2004TehnicheskiesredstvaorganizaciidorojnogodvijeniyaSvetoforidorojnieTipii_Tekst.pdf#page=7)
  guides the standard stacked three lenses, black housing and individual
  sun hoods. Regional colors and hood depth are aesthetic variants. Signal
  sequencing, coordinated signals, arrows and real signal warrants are
  outside the style adapter: it preserves the caller's existing phase
  and lane direction and does not introduce another signal simulation.
* Utility poles use the shared arms, stock and optical lenses. Plainer
  galvanized or painted shafts and single curved arms resemble the
  street photograph; actual lamp heights/coatings/spacing vary by locality.
  These presets depict **steel**, not precast concrete. The selected
  generated lamp circuit remains one existing practical, never baked light.

## Integration contract

Call `russianStreets(place, request)` after determining public class,
lane function and mount transform, but **before** filling generic builder
defaults. Use effective `region:"russia"`, `era:"modern"`, stable
`districtId` and world `seed`; all other contexts return the exact original
request. Neighbouring fixtures share a keyed coating family. Give
`walkDirection:"mirrored"` only on an already-known opposing face,
and `armSide` only if the placement frame provides a receiving side.
Existing authored fields override every regional default. This does not
add posts, rotate assets, place an unrequested 3.20, or change road paint.

Edition 1.7 extends the *current* sign controls. Retained 1.6 and earlier
still link the original schema and recipe. The common sign shoe, traffic
signal and breakaway surfaces are unchanged. Current optional backing,
figure and internal keyline are artwork on the same independent mast.
Verifications are in
[the regional street tests](../../../tests/integration/assets/russian-streetscape.test.ts).
