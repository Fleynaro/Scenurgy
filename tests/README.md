# Executable tests

[Root](../README.md) · [Testing plan](../docs/TESTING_PLAN.md)

Start development checks with `npm run test:vector`: it covers the current
authoring document, actual providers, terrain and rooms, procedural placement,
chunk ownership, and a Vite client/Worker dependency check.

For the real interface, build once with `npm run build`, then run
`npx playwright test tests/browser/vector-editor.spec.ts --project chromium-production`.
The browser checks open **New world**, edit or import the vector document,
materialize real geometry in Babylon and exercise bounded streaming in flight.
Software-rendered Chromium is not a mobile or physical GPU throughput test.

The other suites cover separate application foundations:
[unit](unit/README.md), [integration](integration/README.md), [property](property/README.md) and
[browser](browser/README.md). Their npm scripts run the wider opt-in suites.
