# Player UI

[Parent overview](../README.md) · [Procedural GUI plan](../../../docs/GUI_PLAN.md)

[Application.tsx](Application.tsx) mounts the React player shell. [Home.tsx](Home.tsx) owns the main menu and its native modal settings dialog. All destinations have document URLs, including the lazy [Asset Browser](../gallery/README.md), the seeded terrain tour and the public World composer. The menu can paint and open settings before a generator, physics engine or worker is loaded.

[Main menu capture](menu.png) · [Workspace header](Workspace.tsx) · [Workspace styles](workspace.css) · [Player and inspector](../player/README.md#free-flight-and-selection)

Ordinary same-tab links use browser history and tear down the preceding screen. Bookmarks, alternate-tab clicks, downloads and Studio keep native browser behavior. The same entry module also handles direct loads at the existing HTML addresses.

[AtlasLandscape.tsx](AtlasLandscape.tsx) draws a fixed vector relief plate using shared spruce silhouettes, layered ridges and clipped hatching. This is menu artwork and carries no World observations. [BrandMark.tsx](BrandMark.tsx), [Icon.tsx](Icon.tsx) and [shell.css](shell.css) supply the local vector marks and shared palette. [Typography](typography/README.md) contains the licensed, offline display and interface faces.

[shell.ts](shell.ts) validates the existing versioned appearance record at boot and applies it to the document. Saving updates the current session even when local storage is unavailable. Native modal focus containment, Escape and return to the opener work with keyboard input. The system reduced-motion preference remains effective alongside the in-app preference. These settings do not write to World.

Run `npm run dev` to open the player. [Browser shell tests](../../../tests/browser/shell.spec.ts) exercise renderer isolation, keyboard navigation, saved appearance, small-screen layout and the independent Studio entry.

[Workspace navigation](Workspace.tsx) accepts optional route-owned tools. The World route opens [Rule explorer and Generation report](../player/inspector/README.md) on demand without loading the inspector on the home or gallery routes.
