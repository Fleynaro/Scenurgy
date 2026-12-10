# Browser tests

[Tests](../README.md) · [Client](../../apps/client/README.md)

[Foundation test](foundation.spec.ts) runs real Chromium against the Vite server and captures the canvas after explicit readiness, then requests resource disposal. Run npx playwright install chromium and npm run test:browser. Review the resulting PNG; no golden has been accepted. This desktop reference does not substitute for a physical mobile device.
