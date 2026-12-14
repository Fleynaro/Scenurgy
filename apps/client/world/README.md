# Browser World persistence and views

[Parent overview](../README.md)

Persists an approved small World checkpoint in browser storage and reads committed asset metadata. Does not own the event reducer, platform-independent journal, or provider mesh generation.

**Entry point:** [RootCheckpointStore](root-checkpoint-store.ts). A root journal captures one quiescent event **and** receipt prefix. The host establishes the safe simulation barrier; the adapter neither commits World commands nor fences a live World writer. A resumed child cannot be archived as an independent root and lose its ancestry.

### Content-addressed checkpoints and named slots

`save(journal)` returns a v1 SHA-256 handle after the strict IndexedDB readwrite transaction completes. `restore(digest, hostGenesis, freshTimeline)` verifies the archive bytes, replays against the **independently authorized** original World and genesis, and opens a new child timeline. No geometry, negotiation, historical action or live writer grant is reconstructed from a name.

`readSlot("quick")` returns null only if that explicit slot is absent; a corrupt/missing archive throws. Otherwise it returns `{ generation, digest, head }`. The head (world, timeline, seed, **final** catalog, revision, event and receipt cursors and writer epoch) comes from the exact hash-checked archive, not unverified metadata in a browser preference. This supports local discovery, not proof of who authored a save. The loading host checks supported World, timeline, seed and installed pins and supplies original genesis. A final migrated catalog or elevated writer epoch is not necessarily the original one.

`saveSlot("quick", openedStampOrNull, journal)` atomically compares the stamp the tab opened and writes the v1 archive and a single [slot index record](checkpoint-slot.ts). Null means create only. A competing update rejects with `CheckpointSlotConflict`; do not fetch the newest stamp and blindly retry. After a lost reply, read the slot to reconcile the recorded result. The monotone slot generation fences a return to an earlier digest (A→B→A), even at unchanged World revision. Each successful explicit save advances the slot generation, not the World revision. Archive and slot update share one strict IndexedDB transaction; request success alone is not a durable acknowledgement. Slot array keys and legacy digest string keys cannot collide, and no database-version upgrade is necessary. Hashing, replay, worker waits and callbacks into game code run outside the transaction.

The optional third argument to `RootCheckpointStore` is a trusted receipt budget shared by direct and slot saves. The default is still 100. A worker can explicitly authorize a longer terminal history. Its v1 archive reads through the same digest and genesis checks. [Browser coverage](../../../tests/browser/checkpoint-slot.spec.ts) compares both save modes and reopens the last of 113 receipts with zero domain events. A larger allowance cannot authorize a snapshot of pending or retryable commands.

Old immutable versions remain readable by their original digests. This is a bounded small-root archive, not a storage-backed live journal, garbage collector, quota guarantee, portable export or multi-tab World writer lock. [Real browser tests](../../../tests/browser/checkpoint-slot.spec.ts) open two tabs, race distinct receipt-only saves at the same revision, reopen and inspect restored historical winners, cancel publication after both native writes, and test stale ABA. Reproduce with `npm run test:browser -- --grep "checkpoint slots"`.

A slot can additionally hold a local grounded observer bookmark (witness, frame, capsule centre, yaw and pitch). Save captures this optional presentation preference at the same barrier and attaches it in the same compare-and-swap transaction. Older rows omit it. A missing or malformed preference leaves the World readable. The player must independently match the witness and verify the capsule against fresh native contacts before using the saved position. Camera input creates no World events.

[World asset detail](world-asset-view.ts) supplies optional view-only level changes to a displayed group. The initial owner, recipe, writer and revision remain fenced through the replacement. The intact inspection policy requires the reference pick parts and ports, plus every slot actually drawn at the independently checked reference level. It admits at most 12,000 triangles and 1 MiB per incoming owner before [display installation](../assets/preview/README.md). A coarser mesh may split or remesh those ranges, but cannot erase one while keeping only its parent part. If a candidate does so, the old inspection lease stays installed. Undrawn slots such as future fracture caps and non-inspection consumers do not acquire this policy. The [cold native material test](../../../tests/integration/generation/furnishing-lod-slots.test.ts) checks both a retained lease and a valid atomic swap. A changed binding needs a new display. Neither camera movement nor a worker completion edits the World journal.

The terrain spectator can use the same optional row for a recipe-bound eye and focus
cell. [Flight range](../terrain/rendering/flight-range.ts) checks the resolved recipe,
frame, coordinate bounds and sight window before reuse on explicit activation. Keeping
the focus matters after strafing: gaze alone need not describe the loaded window. The
bookmark grants no physical occupancy and is not part of the authoritative journal.
