# Daylight viewport lease

[Shared rendering](../README.md) · [Atmosphere pack](../../../../asset-packs/atmosphere/README.md) · [Browser evidence](../../../../tests/browser/atmosphere.spec.ts)

[Mount](index.ts) installs a single optical draw, a trilinear repeating lattice, a solar light, lunar light and hemispheric fill into an existing right-handed, standard-depth Babylon scene. The sky has no depth write, shadow, collision or pick participation. It renders at the far plane without depending on the camera position or clip distance. [Uniforms](uniforms.ts) reuse the same native vectors, including the observed solar colour and clock. Camera motion never sets World weather: profiles are presentation values and are intentionally separate from journal mutation.

Use `mountAtmosphere(scene, { seed, settings: { latitude: 42, hour: 9 } })`. A lease exposes `edit`, `reset`, `settings`, `frame`, `sun`, `level` and idempotent `dispose`. Invalid sparse fields are rejected at preparation. The same texture and geometry survive profile changes. Per-frame work runs in the native scene observer; it does not schedule a second loop or an event per frame. The clock clamps catch-up after a suspended tab. Pass zero day seconds for stills. Explicit scene disposal also releases the observer and all resources. The optional shadow volume keeps the light centred on the caller's world-space bounds and refreshes a cached shadow after meaningful angular change. A renderer may supply a signed origin and a resident radius for a moving window. This optical cap is separate from actual weather visibility.

[Cloud motion](advection.ts) integrates the velocity only over active frames. Setting wind to zero freezes the current pattern rather than sending it back to its initial location. An edit to correlation length or ice orientation changes the projection around the observer; the overhead texel stays anchored, not the whole sky. Camera coordinates are always sampled directly in the signed frame. The two phase offsets are bounded to a single texture period per axis and belong to the lease, not to the World checkpoint. [Motion tests](../../../../tests/unit/atmosphere-advection.test.ts) exercise remote signed positions, scale changes, path independence and 12,000 clock steps. The [GL fixture](../../../../tests/browser/atmosphere.spec.ts) advances wind by one kilometre, then checks the actual image digest at 80, 0 and 107 m/s without advancing time between edits. Applying the original controls through `edit` intentionally preserves this motion. Only `reset()` rewinds both cloud layers and the clock to the immutable profile supplied at installation. It preserves the seed, camera, signed origin, current quality budget and GPU resources. The same frozen camera and controls at fixed quality then reproduce the original framebuffer.

[Controls](controls.ts) tie the live presentation lease to the flight capability, so the [panel](../../player/SkyPanel.tsx) can remain lazy and the cold shell need not import Babylon. Both [surveys](../site/README.md) and [terrain](../../terrain/README.md) feed their original World seed to this projection. Sampling occurs after a camera rebase. A viewer with only a conservative resident radius can request a fallback fade. If that radius limits sight, linear fog begins at 62% of that horizontal radius and ends at its boundary, both converted to slant distance with camera height. This avoids exponential wash-out directly beneath the camera. Otherwise use atmospheric extinction. A radius is a presentation cap, not another weather parameter.

The same [observer extinction](../../../../asset-packs/atmosphere/sky/layers.ts) is bound to the angular shader and the native PBR fog. Sampling includes the signed origin, not just the camera's render-local altitude. Inside a layer, the nearer optical limit also takes precedence over a larger resident-radius fallback. Flying out of the mist does not require a weather reset.

**When the footprint is known**, use [WindowHorizon](horizon.ts) on the PBR finishes instead of setting a resident radius. This applies the same rounded horizontal coverage to the water, ground, cave and forest at a given XZ point. Height still matters to weather, which uses the native exponential law. The original high-flight test reproduced a valley disappearing before its tree crowns. A [vertical board test](../../../../tests/browser/atmosphere-review-scene.ts) now compares two heights in the transition, the fully hidden edge, the unmasked centre and a round trip through a non-streamed material. No full-screen pass, extra geometry, mask texture or per-owner timer is involved.

**Depth and mobile overdraw.** The canopy uses Babylon's post-opaque cutout queue to make the depth of newly streamed opaque geometry available before cloud shading. It never samples a mask or discards fragments. It tests depth, never writes depth and never blends. This also leaves glass, sprites and particles in front. The optical test records actual WebGL draw order for a solid added after the sky and for a translucent pane. With Chromium software rendering both source and bundled fixtures preserved the wall, mixed glass pixel and clear sky across this change. That proves draw order and visual preservation, not a GPU time saving on any particular phone.

Automatic tiers use the drawing-buffer width at installation (≤600, <1100, or wider), unless the caller requests a fixed level for review. The [per-viewport pacing controller](budget.ts) can then ease out one cloud noise band at a time, down to two. A moving estimate must stay below 30 Hz for 900 ms to reduce work; restore a band only after five seconds above 45 Hz. Each transition takes 420 ms. No mesh, texture, shader program or World fact is replaced. Explicit quality levels and paused views do not adapt. The current `bands` reading includes a partly fading band. [Pacing tests](../../../../tests/unit/atmosphere-budget.test.ts) cover hitches, suspension, hysteresis, ceiling and recovery; synthetic intervals are not a device benchmark.

See [optical budgets](../../../../asset-packs/atmosphere/canopy/README.md). This renderer is a client-only WebGL implementation; it does not authenticate an observation, supply an optical-query hit or commit an ambient gameplay property. The [test fixture](../../../../tests/browser/atmosphere-review-scene.ts) reads the framebuffer, native draw calls, unpickability, rebased cloud identity, edits and cleanup. Run `npm run test:browser -- atmosphere.spec.ts sky-controls.spec.ts` for both optical and [player](../../../../tests/browser/sky-controls.spec.ts) checks.

The [player daylight check](../../../../tests/browser/sky-controls.spec.ts) compares the middle 70% of the composed viewport at midnight and daytime, not PNG file inequality. It requires a broad shift in measured luma and a spread of daytime brightnesses, so a cursor change or a blank clear colour cannot stand in for a lit world. It then opens the same controls in free flight, checks the live timer in a narrow layout and verifies that world identity, revision and timeline are untouched.

**Sky → Light and mist → Passing cloud shade** controls the [direct-irradiance estimate](../../../../asset-packs/atmosphere/canopy/README.md). Zero preserves the area-average illumination. At full response the local sun and moon lights follow the resolved layer at the projected patch, including advection and signed flight. The public field frame still reports the unmodified area mean. No World state or surface-specific shadow map is created.

**Cached sunlight.** The [solar beam](solar-light.ts) keeps a separate axis for the actual depth-map capture. Babylon uses the current light orientation even when sampling an older map. Moving that orientation alone made shadows slide before a refresh. The direct lighting still advances every frame. The map updates after ~0.1° at most eight times per second of active clock time. An explicit scrub or changed shadow volume bypasses the timer. The [projection tests](../../../../tests/unit/atmosphere-shadow.test.ts) compare Babylon's native matrices between captures, change bounds with a frozen clock and drive 125 synthetic ticks of a one-minute day. This bounds refresh requests; it is not a device frame-time measurement.

**Open water.** Before compiling a known water finish, call
`atmosphere.reflectWater(material)` once. The [PBR modifier](water.ts) follows
the visible origin and active clock of that same viewport. Three wind-driven
wave slopes perturb the existing direct-light normals. Trilinear sampling
filters unresolved bands before they warp finer wavelets. Double-precision
lattice reduction keeps the uploaded phases small across signed block shifts.
The Schlick return uses an air/water normal-incidence reflectance of 0.0204
and the [broad sky probe](../../../../asset-packs/atmosphere/canopy/water.ts)
before the resident rim and atmospheric fog. This uses fourteen scalar
uniforms and three filtered reads of the existing sky lattice per fragment
on those finishes, not a second scene, texture, light or render pass.

Only the real terrain lake / signed water layer and the Site water slot use
this path. There is no implied change to bank height, held water level, body,
pick, wet claim or camera crossing. The probe does not reflect nearby scenery,
trace individual clouds, model refraction through a water volume or certify
visibility under the surface. Wave motion is presentation-only, not part
of a save. Solar scrubbing freezes movement. Resetting the sky rewinds the
phases to the admitted seed; cold optics comparisons use the same stopped clock.

[Water tests](../../../../tests/unit/atmosphere-water.test.ts) cover signed
phase, exposure, polar light and retirement. The [GL comparison](../../../../tests/browser/atmosphere.spec.ts)
keeps an untreated PBR control beside the tilted reflection rays, checks
wind, reset, material masking, native draw and texture counts, and exercises
both viewer plugin orders on rebased ground.

In a local Chromium/SwiftShader G flight (820 × 560), the same signed
lake was sampled 6.2 m and 2.8 m above the water, including still air and a
34 m/s wind at the lower eye. Rejecting a regular three-sine design mattered:
over 15 horizontal 500-pixel strips in the same noon view, the mean strongest
row autocorrelation at lags 40–214 px fell from 0.53 to 0.19. This diagnostic
compares repeated structure, not image quality or physical device performance.
