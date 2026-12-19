# Sculpted noses for the fitted Venator command heads

In [Models](http://127.0.0.1:51623/models.html?model=star-wars%2Fvenator), select
**Republic flight deck → Camera locations → Twin command towers · exterior**.
The **Starboard bridge**, **Port bridge**, and **bow view** cameras are separate
verification views inside the ship.

The supplied exterior reference shows a curved armoured projection under the
window belt, a tucked-in underside and a narrow, stepped ledge above the panes.
Instead of keeping the low and high straight hull plates directly in front of
the room, the [upper-deck builder](bridge.ts) now shapes only the forebody of
each head as a sequence of lofted contours. It keeps both long port/starboard
cheeks, the stern bevels, pylons and aft rooftop equipment. The retired
forward roof cover does not project above the shorter front cap.

[Each contour](pod-nose.ts) joins the fixed cheek with a cubic transition
tangent to a half-ellipse. At Near it samples 20 stations per ellipse half;
Mid uses 10 per half. The shoulder setbacks frame a narrow 16.1 m optical nose in a 31 m shell.
Successive stations create the undercut, stacked ledge and separation line.
The lower armour tip sits 5.83 m ahead of the undertray, while the top
cap ends 8.4 m behind the rounded cornice in the nominal drawing. This is
actual differently profiled metal, not a smoothed normal over a rectangle.
Thin adjoining plates use the existing ship finishes; they use neither
copied textures nor prepainted illumination.

The exact [room return](pod-bridge.ts) triangulates a ring of metal between
the sculpted cap and the original pressure window contour. It keeps
all nine fore panes and six flank panes of each room optically unobstructed
and reuses the fitted room without moving any window or console. Both exposed
ledges now stay flat, with the height change taken up by a narrow continuous
lip exactly around the pressure frame instead of a skewed triangle over the
end mullion. The mounted service pipes stop 75 cm earlier so their end caps
no longer cross the ledge; their aft mounts and the standalone room stay put. Turning off
**Generate interiors** or selecting **Far** still uses the original closed
heads. The lower shoulder keeps its full width until the ends of the occupied
side wings, then rolls into the narrow front. The installed floor follows both
true return-wall stations, closing the small former holes through which the
hull below was visible. Neither the separate command-bridge level nor the
hangar hardware is modified by this work.

## Matched Windows Babylon captures

![Previous straight front plates, same exterior camera](../../../levels/venator/installation/twin-command-towers.jpg)
![Rounded lower fascia and upper ledges, same exterior camera](round-heads-near.jpg)
![Raised three-quarter view exposes the projecting capsule](round-heads-oblique.jpg)
![Nearly overhead, the short nose is narrower than its long rear shoulder](round-heads-plan.jpg)
![Mid retains the curve and clear visor belt](round-heads-mid.jpg)
![Starboard bridge interior, looking across the panes](round-heads-inside.jpg)
![Clear view over the nose from the port pane](round-heads-port-bow.jpg)
![Port bridge interior, looking across the panes](round-heads-port-inside.jpg)

Close inspection in the same native renderer, after all three defects were removed:

![Front of the real visor: no exposed pipe caps or triangular crease](round-heads-glazing-outside.jpg)
![Oblique visor check across the same row of panes](round-heads-glazing-oblique.jpg)
![View through the fitted panes from inside the room](round-heads-glazing-inside.jpg)
![Port side wing, rebuilt deck seam beneath the jamb](round-heads-wing-port.jpg)
![Starboard side wing, rebuilt deck seam beneath the jamb](round-heads-wing-starboard.jpg)

The [contact fixture](../../../../../tests/integration/assets/venator-paired-bridge.test.ts)
samples the real mesh at the new section heights on both sides, rejects a flat
fascia, and independently tests each of the 30 panes at its centre and
eight near-edge points. It checks both through-glass bow views, the plate
heights and the full mounted piping bounds. Thirteen occupied volumes per
room (aisles, wells, side wings, briefing area and vestibule) are tested against
actual outside triangles on both Near and Mid, including faces that cut an
envelope without leaving any vertex inside. Four separate floor probes per
room reject holes at the fore/aft wing corners.
