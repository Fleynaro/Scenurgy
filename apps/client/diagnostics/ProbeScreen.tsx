import { useLayoutEffect } from "react";
import { boot } from "../main";
import { WorkspaceHeader } from "../ui/Workspace";

/** An isolated physics and material reference with a fresh lease per visit. */
export default function ProbeScreen() {
  useLayoutEffect(() => {
    const lifetime = new AbortController();
    void boot(lifetime.signal).catch((error: unknown) => {
      console.error(error);
    });
    return () => {
      lifetime.abort();
    };
  }, []);
  return (
    <main className="workspace probe-layout">
      <WorkspaceHeader />
      <h1>Engine preview</h1>
      <p id="status" role="status" aria-label="Foundation status" aria-live="polite">
        Initializing WebGL, Havok and worker…
      </p>
      <canvas id="viewport" aria-label="Physics and PBR reference scene" />
      <div className="probe-actions">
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
