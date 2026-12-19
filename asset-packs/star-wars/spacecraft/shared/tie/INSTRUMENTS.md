# Imperial flight instruments

In Models, open **TIE Fighter**, **TIE Interceptor** or **TIE Bomber** and choose **Live flight deck**. The build request is `{ interior: true, detailedCockpit: true }`; external/default builds keep the original pilot well. Far drops the fittings rather than drawing a darkened fake readout. High/Ultra geometry adds turned shoulders, grip grooves and fastener detail. The fitted and stock cockpits have separate geometry leases.

| Edition | Distinguishing station hardware                                                    | Glass channels                                                                    |
| ------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| TIE/ln  | Stacked central target receiver with a finned top, side looms and a dual-horn yoke | radar, target, systems, energy                                                    |
| TIE/IN  | Separated angled cheek panels and compact high visibility instrument stack         | radar, target, energy; damage warning lens instead of a dedicated systems monitor |
| TIE/sa  | Hooded central sight, lateral card rack and two-rod quadrant                       | radar, target, systems, energy                                                    |

Each edition defines its instrument layout inside its own ship builder, in local metres. The shared pressure-pod family provides manufactured pieces, not a reskinned common dashboard. `live.screen.*` is only the two-triangle glass. Bezels, fasteners and housings do not animate. Lever moving parts descend from `live.stick` and `live.throttle`; the warning light surfaces are `live.lamp.threat`, `live.lamp.damage` and `live.lamp.boost`. These fittings do not invent targets, hull hits or energy values; SpaceSim owns those signals. Thumb caps, heat sinks, service telltales and relay housings are not flight inputs.

## Visual references

- [Squadrons cockpit concepts, Christian Robert de Massy](https://crock.artstation.com/projects/J9WXdn): separately identified Fighter, Interceptor and Bomber stations.
- [Lucasfilm: seven insights about Squadrons](https://www.starwars.com/news/7-insights-and-things-to-know-about-star-wars-squadrons): in-engine TIE interior and forward viewport.
- [Official Squadrons gallery and Hunted](https://www.starwars.com/games-apps/star-wars-squadrons): Imperial pilot close-ups, panel paint, rim lighting and metal fittings.
- [The Load Screen, native TIE bomber gameplay](https://www.theloadscreen.com/articles/star-wars-squadrons-review): secondary visual reference for the bomber console.

All geometry and finishes in the builders are procedural. No reference images, captured displays or extracted game meshes are included.
