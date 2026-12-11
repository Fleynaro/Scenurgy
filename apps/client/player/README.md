# Player World entry

[Browser client](../README.md) · [Capabilities](capabilities/README.md) · [Checkpoint storage](../world/README.md)

From the cold menu choose **New world**, select **Upland terrain** or **Terrain passage**, enter a seed and requirements, then **Generate world**. Alternatively open **Director JSON** → **Build JSON draft**, edit the public request and **Generate from JSON**. Both routes admit the original request against the same host-owned World, seed, catalog and frame; reviewing data creates no World, worker or renderer.

- **Upland terrain** streams the existing bounded relief window. Edit minimum relief in metres, centimetres or millimetres, drag to orbit, scroll to zoom, or focus the canvas and hold A/D to move horizontally. Visible and native contact readiness are measured separately.
- **Terrain passage** accepts a directed X/Z path in frame metres, clear width and headroom. Its installed host currently supports a cardinal path through a bounded 12 × 12 m surveyed section on a one-metre grid. The form defaults cross a valid transition. Another supported request runs from **(9, 2)** to **(9, 11)** with **2 m** width and headroom. A path against protected rock cannot silently move elsewhere. The renderer orbits the actually committed entrance; it neither creates the tunnel nor installs a player character or runtime contacts.

**Save checkpoint** (or **Replace checkpoint** for an occupied slot) is offered only after a visible World and an observed local save stamp. **Continue** from the main menu replays the saved event and receipt prefixes as a fresh child timeline. The installed catalog lock identifies the matching projection, not a saved executable provider name. Both installations use the original bookmark/UUID format, so older upland saves need no migration. Failed, cancelled, or merely previewed requests cannot replace this bookmark. Concurrent tab writes retain their compare-and-swap fence.

The [launch lifecycle](entry.ts) owns cancellation and disposal; [form wiring](form.ts) renders installed requirements without scenario dispatch. Camera input makes no World writes. Continued forks cannot be re-saved as if they were new roots. These two capabilities are **not** all ten presets, a complete P07 underground labyrinth, character movement, or the Stage 1 release.
