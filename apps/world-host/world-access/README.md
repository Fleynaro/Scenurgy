# World interaction dispatch

[World host](../README.md) · [Command and replay](../../../packages/world/history/README.md)

[WorldAccess](index.ts) routes a reviewed public `World.Interact` operation to
the journal. It owns neither geometry nor actor policy. The installing host
provides an authenticated session, authoritative tick and explicit authorization;
read or generation access alone does not grant interaction. Commands address one
owner, one occurrence path and one control at the expected World revision.

[InstalledWorldMechanisms](mechanisms.ts) resolves operation metadata through
the original recipe's immutable provider, version and digest. Installed decoders
must not load a Gallery instance or infer a control from an unverified mesh.
Retries at the same command ID reconcile journal receipts; a withdrawn grant
declines the write without moving the asset.

This transport-neutral layer does not expose an HTTP endpoint or certify
a particular object's rendering, physical contacts or navigation. Run the
[host mechanism tests](../../../tests/integration/world/mechanism-access.test.ts)
for the authority, cold-load and retry boundaries.
