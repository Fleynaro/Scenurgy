/**
 * Two unmodified checkpoint records from an isolated Chromium 1152×720
 * camera on the ordinary v3 route (terrain code equal to 78e047e).
 * Generate seed 41017 → Free flight → G → west → Exit → Save.
 * The World and timeline IDs participate in the root digest.
 * No browser settings, origins or renderer overrides are included.
 */
export const v3Checkpoint = [
  {
    key: "e8d034d45b37c3f11822f809fa4a0c2ad8dcf79ed7b047691ea5066013579fa0",
    value: {
      format: "scenurgy.root-checkpoint.v1",
      checkpoint: {
        head: {
          world: "player:world-bc59b09a-e098-4b36-aee5-78db40d9b0bd",
          timeline: "player:root-bc59b09a-e098-4b36-aee5-78db40d9b0bd",
          seed: "41017",
          catalog: "0e4ad702334064df868bd98a2140baa2d54c5f46999bc4940717b2d7199fda43",
          revision: 1,
          nextSequence: 2,
          writerEpoch: 1,
          commandCursor: 1,
        },
        batches: [
          {
            schemaVersion: 1,
            world: "player:world-bc59b09a-e098-4b36-aee5-78db40d9b0bd",
            timeline: "player:root-bc59b09a-e098-4b36-aee5-78db40d9b0bd",
            catalog: "0e4ad702334064df868bd98a2140baa2d54c5f46999bc4940717b2d7199fda43",
            priorRevision: 0,
            revision: 1,
            writerEpoch: 1,
            firstSequence: 1,
            nextSequence: 2,
            events: [
              {
                kind: "Entity.Genesis",
                entity: {
                  id: "terrain:region",
                  types: ["nature:Terrain"],
                  design: "nature:upland-v1",
                },
              },
            ],
            outcome: {
              commandId: "terrain:admit",
              hash: "6e32a432312ce24b102456ac1c5ea098959b006147df8efdd8e6261557cfde50",
              revision: 1,
              bindings: { region: "terrain:region" },
            },
          },
        ],
        receipts: [
          {
            schemaVersion: 1,
            kind: "Committed",
            cursor: 1,
            world: "player:world-bc59b09a-e098-4b36-aee5-78db40d9b0bd",
            timeline: "player:root-bc59b09a-e098-4b36-aee5-78db40d9b0bd",
            writerEpoch: 1,
            catalog: "0e4ad702334064df868bd98a2140baa2d54c5f46999bc4940717b2d7199fda43",
            admission: { schemaVersion: 1, normalizerVersion: 1 },
            outcome: {
              commandId: "terrain:admit",
              hash: "6e32a432312ce24b102456ac1c5ea098959b006147df8efdd8e6261557cfde50",
              revision: 1,
              bindings: { region: "terrain:region" },
            },
            firstSequence: 1,
          },
        ],
      },
    },
  },
  {
    key: ["scenurgy.root-checkpoint-slot.v1", "player.terrain"],
    value: {
      format: "scenurgy.root-checkpoint-slot.v1",
      generation: 1,
      digest: "e8d034d45b37c3f11822f809fa4a0c2ad8dcf79ed7b047691ea5066013579fa0",
      viewpoint: {
        focus: { x: -1, z: -2 },
        witness: "4d1329b5bd91482787fe3608c4d97a589b2379c53aa7c3207af167c11625d0d6",
        frame: "terrain:surface",
        centre: [-10.028754545132443, 119.55158575002781, -98.55566230639019],
        yaw: -0.2907963433009226,
        pitch: -0.6707963504447146,
      },
    },
  },
] as const;
