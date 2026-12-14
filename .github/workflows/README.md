# Workflows

[GitHub automation](../README.md)

[Foundation CI](foundation.yml) installs pinned direct dependencies, runs the initial verification commands, and uploads evidence even on failures. CI installs the committed dependency tree with npm ci. No visual baseline is automatically updated.

The one-time telemetry dependency refresh completed; its write-enabled workflow has been removed. The committed lockfile is installed with npm ci.
