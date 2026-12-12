# Visual motion review

[Animations](../README.md) · [Full-size contact sheets](storyboards/README.md) · [Editor](../../../apps/client/gallery/motion/README.md)

Every grid is a capture of the running Asset Browser. The interactive viewer and headless [generator](../../../tools/provider-fixtures/storyboards.mjs) share the same [framebuffer capture](../../../apps/client/gallery/motion/storyboard.ts). Twenty frames span both endpoints on a 5 × 4 grid. Labels are seconds on the score clock. Hovering on the timeline or seeking a marker in the editor gives finer timing. JPEG quality 0.90 bounds the committed size. The interactive export retains PNG.

From the root, use Node 22.16 or newer 22.x, install dependencies and the matching browser, then run the generator. The generator starts and closes Vite and Chromium. No external model, TTS, camera or gamepad is needed.

```sh
npm ci
npx playwright install chromium
npm run motion:storyboards
npm run motion:storyboards -- high-five pedal
SCENURGY_ANGLE=portrait npm run motion:storyboards -- sip count reconsider apple whisper wake
SCENURGY_ANGLE=left npm run motion:storyboards -- button pedal crawl lever holds ensemble-bridge
```

In PowerShell, set the environment variable with `$env:SCENURGY_ANGLE="left"` before the command, then `Remove-Item Env:SCENURGY_ANGLE`. The default perspective uses the bare preset ID. Additional views append the camera name. Other options are front, right, back, top and bottom. `SCENURGY_PAGES` chooses 1–3 independent pages. `SCENURGY_NO_GAMEPADS=1` disables browser gamepad discovery in headless Linux containers where the native peripheral probe crashes. The renderer, worker, rig and timing stay unchanged.

## Review notes

Review at full resolution and in playback. Check the stance ankle against the tread, compare both palms near the greeting marker, look at the cup rim and jaw together, and inspect the handlebar and pedal strokes from the side. The first pass exposed stretched floor shadows, disconnected cycle tubing, a reversed painting wrist, gaps between hands and holds, and a camera losing one of the two performers. Recapture after changing pose data, rig, solver or camera. The default figure provides a stable reference across scores. Different body shapes and clothes can require fresh goal placement.

The [catalog tests](../../../tests/integration/motion-catalog.test.ts) inspect the solved landmarks and independent FK between visual samples. A visible intersection on the skinned mesh may occur even when every landmark passes. The support polygon assumes foot contacts. A seated or falling figure can leave it.

## Playback sample

[Watch the 20.25 s capture](motion.mp4) at 24 frames/s. The six takes use the same browser API as the grids. At each time i/24 strictly before duration, await `frame` and read the 480 × 480 WebGL canvas. Encode those 486 successive painted frames at their sample rate. No interpolated pictures or wall-clock performance estimate are involved.

| First frame | Score         | Watch for                                      |
| ----------: | ------------- | ---------------------------------------------- |
|           0 | staircase     | Feet on treads, both grips on the same crate   |
|          96 | high-five     | Timing of the two open palms                   |
|         156 | sip, portrait | Jaw opening, rim tilt and withdrawal           |
|         252 | pedal         | Alternating legs with the torso supported      |
|         324 | fall          | Pelvis, free arms and back approaching the mat |
|         404 | wave          | Elbow and wrist recovery after the last beat   |

The updated take uses the local pivot on the rim and a fitted curved grip. The two greetings load the feet, turn the trunk and allow the unoccupied arm to trail. The partner's hand stays on the same stage plane throughout the contact interval. The [skin and contact regressions](../../../tests/integration/motion-catalog.test.ts) quantify these changes. Front, back, left, right, perspective and a mug portrait were inspected during recapture. The film uses the default camera except for the mug portrait.

[New captures](../../../apps/client/gallery/motion/storyboard.ts) reserve the two endpoints. Interior cells snap to the nearest marker in that cell so a brief flash or contact is visible at the correct time. Earlier captures use uniform intervals. Read the printed timestamps when comparing sheets. Sampling the exported request at the original times reproduces the earlier timing.

## Action reel

[Watch nine takes in 28.17 seconds](action.mp4). The silent film contains brief bright flashes. The same browser sampling procedure as above produces 676 frames at 480 × 480 and 24 fps. The perspective camera follows the cast. Each link opens the corresponding twenty-frame sheet.

| First frame | Score                                                  | Watch for                                         |
| ----------: | ------------------------------------------------------ | ------------------------------------------------- |
|           0 | [exchange-escape](storyboards/exchange-escape.jpg)     | Tuck, clearance and staggered landing             |
|          66 | [sword-finale](storyboards/sword-finale.jpg)           | Uneven pauses and light at the crossings          |
|         194 | [free-weave](storyboards/free-weave.jpg)               | Side changes and compression under the moving bar |
|         280 | [exchange-windmill](storyboards/exchange-windmill.jpg) | Contrasting levels during a full turn             |
|         340 | [ensemble-rope](storyboards/ensemble-rope.jpg)         | Both ends of the rope and the central jump        |
|         398 | [flash-pistol](storyboards/flash-pistol.jpg)           | Short light and delayed body response             |
|         460 | [flash-shotgun](storyboards/flash-shotgun.jpg)         | Both hands follow a single longer stage prop      |
|         534 | [flash-field](storyboards/flash-field.jpg)             | Two contacts and a release as the barrier fades   |
|         618 | [exchange-skyline](storyboards/exchange-skyline.jpg)   | Opposing leg silhouettes and separate recoveries  |

These are rehearsed movements. The coloured props visualize frames of reference. A luminous cue is sampled from the score and carries no information about a collision or a change to the World.
