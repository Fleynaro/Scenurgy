/**
 * Unmodified IndexedDB records from an isolated public v2 session, before
 * stock activation (terrain files equal to 21eede9). Chromium 1152×720:
 * Generate seed 41017 → Free flight → G → west past x=0 → Exit → Save.
 * The generated World and root IDs participate in the verified digest.
 * No origins, browser profile, machine state or tier overrides travel here.
 */
export const v2Checkpoint = [
  {
    key: "3f41f7c29e8a011b8dee15593aa1e313913565aafc534c048a5f4fe199bdd136",
    value: {
      format: "scenurgy.root-checkpoint.v1",
      checkpoint: {
        head: {
          world: "player:world-d32f5398-edad-422b-a13f-fb2be4321ccb",
          timeline: "player:root-d32f5398-edad-422b-a13f-fb2be4321ccb",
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
            world: "player:world-d32f5398-edad-422b-a13f-fb2be4321ccb",
            timeline: "player:root-d32f5398-edad-422b-a13f-fb2be4321ccb",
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
              hash: "629ca35b3c04499ee98df1e510b72daf635489fee89c9ef8199cee9954d46793",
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
            world: "player:world-d32f5398-edad-422b-a13f-fb2be4321ccb",
            timeline: "player:root-d32f5398-edad-422b-a13f-fb2be4321ccb",
            writerEpoch: 1,
            catalog: "0e4ad702334064df868bd98a2140baa2d54c5f46999bc4940717b2d7199fda43",
            admission: { schemaVersion: 1, normalizerVersion: 1 },
            outcome: {
              commandId: "terrain:admit",
              hash: "629ca35b3c04499ee98df1e510b72daf635489fee89c9ef8199cee9954d46793",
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
      digest: "3f41f7c29e8a011b8dee15593aa1e313913565aafc534c048a5f4fe199bdd136",
      viewpoint: {
        focus: { x: -1, z: -2 },
        witness: "dd7194c24a86a30684514a377af8f9a5fa0c78190cc2e978b7ef41cbd9d9523d",
        frame: "terrain:surface",
        centre: [-10.028754545132443, 119.55158575002781, -98.55566230639019],
        yaw: -0.2907963433009226,
        pitch: -0.6707963504447146,
      },
    },
  },
] as const;
