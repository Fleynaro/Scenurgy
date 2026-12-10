# Workflows

[GitHub automation](../README.md)

[Foundation CI](foundation.yml) installs pinned direct dependencies, runs the initial verification commands, and uploads evidence even on failures. CI installs the committed dependency tree with npm ci. No visual baseline is automatically updated.

The one-time Stage 1 lock bootstrap has completed and was removed. Normal CI is read-only.

Temporary [telemetry dependency lock refresh](telemetry-lock.yml) runs only on the Stage 1 branch and commits only package-lock.json after a script-disabled resolution. Remove it once the exact dependency tree is pinned; the ordinary foundation workflow remains read-only.
