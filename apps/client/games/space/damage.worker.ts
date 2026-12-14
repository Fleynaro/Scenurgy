import { transfer } from "../worker-assembly";
import { DamageStock, type CutResult, type Scar } from "./damage-stock";

const stock = new DamageStock();
const scope = self as unknown as DedicatedWorkerGlobalScope;
// Main thread dispatches the next cue only after the previous visual swap.
// Sending the solver's own buffers would detach live surfaces, including
// atlases shared by pristine and edited draws. Copy just the outgoing delta.
scope.onmessage = async ({ data }: MessageEvent<Scar>) => {
  try {
    const delta = structuredClone(await stock.edit(data));
    scope.postMessage(delta, transfer(delta));
  } catch {
    scope.postMessage({ status: "unavailable" } satisfies CutResult);
  }
};
