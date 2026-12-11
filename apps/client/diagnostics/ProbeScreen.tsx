import { useLayoutEffect, useState } from "react";
import type { PlayerView } from "../player/capabilities/contract";
import { boot } from "../main";
import { FlightViewport } from "../player/FlightViewport";
import { WorkspaceHeader } from "../ui/Workspace";

/** @returns An isolated diagnostic screen. Each visit owns a fresh probe lease,
 * even when the module has already been cached by an earlier navigation. */
export default function ProbeScreen() {
  const [flight, expose] = useState<PlayerView["flight"]>();
  useLayoutEffect(() => {
    const lifetime = new AbortController();
    void boot(lifetime.signal, expose).catch((error: unknown) => {
      console.error(error);
    });
    return () => {
      lifetime.abort();
    };
  }, []);
  return (
    <main className="workspace probe-layout">
      <WorkspaceHeader />
      <h1>
        {new URLSearchParams(location.search).get("terrain") === "1"
          ? "Terrain demo"
          : "Engine preview"}
      </h1>
      <FlightViewport flight={flight} hidden={false}>
        <p id="status" role="status" aria-label="Foundation status" aria-live="polite">
          Initializing WebGL, Havok and worker…
        </p>
      </FlightViewport>
      <label id="world-camera-control" hidden>
        World camera
        <select id="world-camera" disabled />
      </label>
      <p id="terrain-camera-hint" hidden>
        Focus the terrain and hold A or D to move the camera west or east. Drag to orbit and scroll
        to zoom.
      </p>
      <div className="world-actions">
        <button id="terrain-step" type="button" hidden disabled>
          View eastern terrain
        </button>
        <button id="measure" type="button" disabled>
          Measure probe
        </button>
        <button id="dispose" type="button" disabled>
          Release probe resources
        </button>
      </div>
      <output id="diagnostics" aria-label="Probe diagnostics" />
    </main>
  );
}
