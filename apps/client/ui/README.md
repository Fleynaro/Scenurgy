# Browser UI shell

[Parent overview](../README.md) · [World editor](../generation/README.md)

[Application.tsx](Application.tsx) mounts the React shell. [Home.tsx](Home.tsx)
accompanies the single **New world** action with independent tools: the
[Asset Browser](../gallery/README.md), [diagnostic probe](../diagnostics/README.md)
and [Studio](../../studio/README.md). The editor and Studio retain native
document navigation; booting the menu loads no Babylon scene or geometry worker.

[WorkspaceHeader](Workspace.tsx) supplies shared navigation for the browser
and probe. Ordinary in-tab shell links participate in browser history and
retire the previous screen resources. Downloads, alternate-tab clicks and
fragments keep native behavior.

[AtlasLandscape.tsx](AtlasLandscape.tsx) draws a fixed procedural illustration
for the menu using local vector silhouettes, layered ridges and clipped
hatching. It never observes or generates a World. [Typography](typography/README.md)
contains the licensed offline fonts.

[shell.ts](shell.ts) validates the versioned device appearance preference and
applies high contrast and reduced motion. The native preferences dialog keeps
focus contained and restores it to its opener. If storage fails, changes stay
effective within the session.

Run the [shell tests](../../../tests/browser/shell.spec.ts) to verify menu
navigation, native preferences, keyboard interaction and small-screen layout.
