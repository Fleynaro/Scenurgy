# Scenurgy

Scenurgy is a browser-first TypeScript and Babylon.js engine for procedural
worlds and interactive scenes. Its world generator builds terrain, roads,
settlements and furnished levels from a vector map and a seed. It uses the
same procedural asset builders as the Asset Browser.

## Create a world

Use Node 22.16.0 and npm with the committed lockfile.

    npm ci
    npm run dev

Open `http://127.0.0.1:5173/` and choose **New world**. Pick an example or
start with a seed. Draw areas, paths and anchors to specify what the engine
should build; omitted values are resolved from the seed and context.
Choose **Generate** and **Fly** to inspect the result. Export the vector
document to keep or share the editable request.

The [editor guide](apps/client/generation/README.md) includes real Babylon
captures, controls, reproduction steps and measured limitations. The
preview is not a durable playable save or a replacement for an event log.

## Develop and verify

- [Generation architecture](docs/VECTOR_WORLD_GENERATION_PLAN.md) and
  [public generation contracts](asset-packs/generation/README.md).
- [Asset Browser](apps/client/gallery/README.md) and
  [asset packs](asset-packs/README.md). Builder inputs and screenshots live
  with their individual builders.
- [Engineering guidance](AGENTS.md), [documentation](docs/README.md) and
  [tests](tests/README.md).

Run `npm run test:vector` for the focused generator checks. For the browser
checks install Chromium with `npx playwright install chromium`, then run
`npm run test:browser -- tests/browser/vector-editor.spec.ts`.
The probe at `/probe.html` checks engine rendering, physics and worker
wiring independently. Use **Asset Browser** to inspect individual models.

An optional OpenAI-compatible relay can change an individual model's
builder parameters in **Asset Browser → Model prompt**. Configure it with
[.env.example](.env.example); world generation does not call a model.

See [local observability](ops/observability/README.md) for optional OpenTelemetry
and Grafana. Network export is off by default.
