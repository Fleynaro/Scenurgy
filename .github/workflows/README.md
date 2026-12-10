# Workflows

[GitHub automation](../README.md)

[Foundation CI](foundation.yml) installs pinned direct dependencies, runs the initial verification commands, and uploads evidence even on failures. A committed lockfile and npm ci are required before reproducibility can be claimed. No visual baseline is automatically updated.
