import type { Cell } from "@scenurgy/settlement-pack";
import type { FrontierBlock } from "@scenurgy/settlement-pack/frontier";
import { frontierPacketBytes } from "./packet";

type Read = (cell: Cell, signal: AbortSignal) => Promise<FrontierBlock>;
interface Order {
  readonly address: Cell;
  readonly signal: AbortSignal;
  resolve(block: FrontierBlock): void;
  reject(error: unknown): void;
}

/**
 * Keep the previously measured three producer slots and one shared worker credit.
 * Only dispatch siblings that are already due. Do not wait for the next animation
 * frame or manufacture speculative demand to fill a batch. All members remain
 * charged until receipt; a cancelled group cannot release the transport early.
 * @param read - Verified individual source/open operation.
 * @param warm - True only after the complete generation request was accepted.
 * @param group - Verified collective receipt, or a typed request to use individuals.
 * @param maxBytes - Each consumer's own input ceiling, independent of the shared cap.
 * @returns Per-cell promises. Neither grouping nor fallback changes the cell digest.
 */
export function walkingDelivery(
  read: Read,
  warm: () => boolean,
  group: (
    cells: readonly Cell[],
    signal: AbortSignal,
  ) => Promise<readonly FrontierBlock[] | "source-missing" | "split">,
  maxBytes: number,
): Read {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw RangeError("Invalid walk allowance");
  const channel = new AbortController().signal;
  const pending: Order[] = [];
  let running = false,
    charged = 0;
  const live = (job: Order) => {
    if (!job.signal.aborted) return true;
    job.reject(job.signal.reason);
    return false;
  };
  function validate(block: FrontierBlock) {
    if (frontierPacketBytes(block.geometry) > maxBytes)
      throw Error("Signed block exceeds its input reservation");
  }
  async function individual(job: Order) {
    if (!live(job)) return;
    const result = await read(job.address, channel);
    validate(result);
    if (live(job)) job.resolve(result);
  }
  async function pump() {
    while (pending.length) {
      // Cold, replaced or evicted sources first require one full admission.
      const jobs = pending.splice(0, warm() ? 3 : 1).filter(live);
      const first = jobs[0];
      if (!first) continue;
      try {
        if (jobs.length === 1) {
          await individual(first);
          continue;
        }
        const result = await group(
          jobs.map((job) => job.address),
          channel,
        );
        if (result === "source-missing" || result === "split") {
          // A miss has cleared the warm flag. Never retry a malformed group
          // or return any partial owner: only these explicit worker replies
          // authorize a bounded serial replay of the original live orders.
          for (const job of jobs) await individual(job);
          continue;
        }
        if (result.length !== jobs.length) throw Error("Incomplete signed delivery");
        for (const block of result) validate(block);
        for (const [i, job] of jobs.entries()) {
          const block = result[i];
          if (!block) throw Error("Missing signed delivery");
          if (live(job)) job.resolve(block);
        }
      } catch (error) {
        for (const job of jobs) job.reject(error);
      }
    }
    running = false;
  }
  return (cell, signal) => {
    if (charged >= 3) return Promise.reject(Error("Too many pending signed pages"));
    ++charged;
    return new Promise<FrontierBlock>((resolve, reject) => {
      pending.push({ address: [cell[0], cell[1]], signal, resolve, reject });
      if (!running) {
        running = true;
        queueMicrotask(() => {
          void pump();
        });
      }
    }).finally(() => {
      --charged;
    });
  };
}
