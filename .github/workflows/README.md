# Workflows

[GitHub automation](../README.md)

[Foundation CI](foundation.yml) installs pinned direct dependencies, runs the initial verification commands, and uploads evidence even on failures. A committed lockfile and npm ci are required before reproducibility can be claimed. No visual baseline is automatically updated.

[Lock bootstrap](lock-bootstrap.yml) is a temporary owner-branch-only workflow. It may commit only package-lock.json to the exact Stage 1 branch using a non-forced push from the triggering commit. Dependency scripts are disabled during generation. Remove it once the lock is present; normal CI uses npm ci and does not need write permissions.
