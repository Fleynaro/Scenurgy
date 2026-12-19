# Imperial flight instruments

In Models, open **TIE Fighter**, **TIE Interceptor** or **TIE Bomber** and choose **Live flight deck**. The build request is `{ interior: true, detailedCockpit: true }`; external/default builds keep the original pilot well. Far drops the fittings rather than drawing a darkened fake readout. High/Ultra geometry adds turned shoulders, grip grooves and fastener detail. The fitted and stock cockpits have separate geometry leases.

| Edition | Distinguishing station hardware                                                    | Glass channels                                                      |
| ------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| TIE/ln  | Stacked central target receiver with a finned top, side looms and a dual-horn yoke | radar, target, systems, energy                                      |
| TIE/IN  | Separated angled cheek panels and compact high visibility instrument stack         | radar, target, systems, energy; aggressively angular receiver glass |
| TIE/sa  | Hooded central sight, lateral card rack and two-rod quadrant                       | radar, target, systems, energy                                      |

Each edition defines its instrument layout inside its own ship builder, in local metres. The shared pressure-pod family provides manufactured pieces, not a reskinned common dashboard. `live.screen.*` owns only the live glass: six planar triangles for each side contour and two for central and energy units. The central target glass requests a circular phosphor reticle; the physical housing is tall and separate. Bezels, fasteners and housings do not animate. Lever moving parts descend from `live.stick` and `live.throttle`; the warning light surfaces are `live.lamp.threat`, `live.lamp.damage` and `live.lamp.boost`. These fittings do not invent targets, hull hits or energy values; SpaceSim owns those signals. Thumb caps, heat sinks, service telltales and relay housings are not flight inputs.

## Visual references

- [Squadrons cockpit concepts, Clément Crocq](https://crock.artstation.com/projects/J9WXdn): separately identified Fighter, Interceptor and Bomber stations.
- [Lucasfilm: seven insights about Squadrons](https://www.starwars.com/news/7-insights-and-things-to-know-about-star-wars-squadrons): in-engine TIE interior and forward viewport.
- [Official Squadrons gallery and Hunted](https://www.starwars.com/games-apps/star-wars-squadrons): Imperial pilot close-ups, panel paint, rim lighting and metal fittings.
- [Motive's cockpit design walkthrough](https://www.wired.com/video/watch/each-and-every-star-wars-squadrons): the added side receivers are intentionally triangular, with a different shape for each TIE.
- Annotated native game frames: [Fighter](https://cdn.wikimg.net/en/strategywiki/images/2/22/SWS-TIEFighterCockpit.jpg), [Interceptor](https://cdn.wikimg.net/en/strategywiki/images/2/24/SWS-TIEInterceptorCockpit.jpg), [Bomber](https://cdn.wikimg.net/en/strategywiki/images/7/7e/SWS-TIEBomberCockpit.jpg). Fighter has a rounded apex, Interceptor a steeper upright triangle, Bomber a heavy point-down shape.

All geometry and finishes in the builders are procedural. No reference images, captured displays or extracted game meshes are included.

## Verification

Stock and detailed modes keep their geometry independent. The fitted build removes both old detachable gauges and old scales fused into the shelves; shelf structure remains. `tie-live-instruments` tests optical sightlines from the immutable pilot-eye anchor. Free look rotates about that point. `tie-live-clearance` checks physical triangle crossings and representative glass rays in the Babylon-actuated ranges. It checks 27 stick combinations and four throttle positions at Near/High and Mid/Eco, including the four endpoint combinations of seat height and travel at Near/High. These are sampled poses, not mathematically continuous motion or every unrelated custom option. Intended joints (bezel/glass, sealed lens, crank bearing, anchored mount rail) are scoped to their paired parts.
