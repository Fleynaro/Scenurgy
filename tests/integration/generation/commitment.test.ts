import { expect, it, vi } from "vitest";
import {
  author,
  Catalog,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { GenerationAuthority, GenerationDraft, GenerationIR } from "@scenurgy/contracts";
import { closeCommitment } from "@scenurgy/generation";
import type { CommitmentNode } from "@scenurgy/generation";

/** @returns Canonical admitted commitment and the exact current partial grants used by the fixture. */
async function fixture(): Promise<{
  readonly ir: GenerationIR;
  readonly authority: GenerationAuthority;
}> {
  const pin = { namespace: "fixture", version: "1.0.0", digest: "d".repeat(64) };
  const catalog = await Catalog.open(
    [pin],
    [
      {
        ...pin,
        symbols: [
          { id: "fixture:setting", kind: "setting", label: "Setting" },
          { id: "fixture:Site", kind: "type", label: "Site" },
          { id: "fixture:Bridge", kind: "type", label: "Bridge" },
          { id: "fixture:Cave", kind: "type", label: "Cave" },
          { id: "fixture:Room", kind: "type", label: "Room" },
          {
            id: "fixture:connectedVia",
            kind: "operation",
            label: "Connected via",
            signature: {
              args: [{ kind: "entity" }, { kind: "entity" }, { kind: "entity" }],
              result: { kind: "boolean" },
            },
          },
        ],
      },
    ],
  );
  const authority: GenerationAuthority = {
    world: parseDurableId("world:one", ""),
    timeline: parseDurableId("timeline:one", ""),
    catalogId: catalog.lock,
    seed: parseWorldSeed(7),
    context: { setting: "fixture:setting", continuity: parseDurableId("story:one", "") },
    scope: { frame: parseDurableId("frame:one", ""), min: [-50, -5, -50], max: [50, 30, 50] },
    allowPartial: true,
    partialGroups: [
      { id: "crossing", roles: ["bridge"], constraints: [] },
      { id: "caves", roles: ["cave"], constraints: [] },
    ],
  };
  const request: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "request:one",
    world: authority.world,
    timeline: authority.timeline,
    catalog: authority.catalogId,
    context: authority.context,
    scope: { ...authority.scope, unit: "m" },
    commit: {
      extent: "declaredRoles",
      evidence: "staticGeometry",
      allowPartial: true,
      groups: [
        { id: "crossing", policy: "optionalLater", roles: ["bridge"], constraints: [] },
        { id: "caves", policy: "optionalLater", roles: ["cave"], constraints: [] },
        { id: "interior", policy: "guaranteedLater", roles: ["room"], constraints: [] },
      ],
    },
    entities: [
      { id: "town", type: "fixture:Site" },
      { id: "lodge", type: "fixture:Site" },
      { id: "bridge", type: "fixture:Bridge" },
      { id: "cave", type: "fixture:Cave" },
      { id: "room", type: "fixture:Room" },
    ],
    constraints: [
      author.require(
        "route",
        "fixture:connectedVia",
        author.ref("town"),
        author.ref("bridge"),
        author.ref("lodge"),
      ),
    ],
  };
  const admission = await new GenerationGateway(catalog, authority).admit(JSON.stringify(request));
  if (admission.kind !== "Admitted") throw new Error("Expected a canonical generation intent");
  return { ir: admission.ir, authority };
}

/** @returns A checked-candidate projection with a reserved room and an independent pending cave. */
function evidence(): readonly CommitmentNode[] {
  return [
    // The route's explicit specialist dependencies do not repeat admitted
    // operand roles. The closure must derive those edges from the canonical IR.
    { key: "constraint:route", evidence: "Verified", reads: ["dependency:traversal"] },
    { key: "role:town", evidence: "Verified", reads: [] },
    { key: "role:lodge", evidence: "Verified", reads: [] },
    { key: "role:bridge", evidence: "Verified", reads: [] },
    { key: "role:cave", evidence: "Pending" },
    { key: "role:room", evidence: "Witnessed", reads: ["dependency:room-envelope"] },
    { key: "dependency:room-envelope", evidence: "Witnessed", reads: ["role:room"] },
    { key: "dependency:traversal", evidence: "Verified", reads: [] },
  ];
}

it("checks the required route now and permits only the independent authorized cave to remain pending", async () => {
  const { ir, authority } = await fixture();
  const projection = evidence();
  const finish = vi.fn();
  const options = { authority, observe: () => ({ finish }) };
  expect(closeCommitment(ir, projection, options)).toEqual({
    kind: "Covered",
    retained: [
      { key: "constraint:route", minimum: "Verified" },
      { key: "dependency:room-envelope", minimum: "Witnessed" },
      { key: "dependency:traversal", minimum: "Verified" },
      { key: "role:bridge", minimum: "Verified" },
      { key: "role:lodge", minimum: "Verified" },
      { key: "role:room", minimum: "Witnessed" },
      { key: "role:town", minimum: "Verified" },
    ],
    pending: [{ group: "caves", roots: ["role:cave"] }],
  });
  expect(finish).toHaveBeenCalledWith(
    "ok",
    "Covered",
    expect.objectContaining({
      "scenurgy.commitment.pending_groups": 1,
      "scenurgy.commitment.retained": 7,
    }),
  );

  // Even a constructive bridge extension is insufficient for a now route.
  // The input node order must not change the first explanatory obstruction.
  const unbuilt = projection.map((node) =>
    node.key === "role:bridge" ? { ...node, evidence: "Witnessed" as const } : node,
  );
  const blocking = {
    kind: "Unresolved",
    reason: "EvidenceMissing",
    key: "role:bridge",
    minimum: "Verified",
    requiredBy: "constraint:route",
  };
  expect(closeCommitment(ir, unbuilt, options)).toEqual(blocking);
  expect(closeCommitment(ir, [...unbuilt].reverse(), options)).toEqual(blocking);
  expect(
    closeCommitment(ir, projection, { authority: { ...authority, partialGroups: [] } }),
  ).toMatchObject({
    kind: "Unresolved",
    reason: "EvidenceMissing",
    key: "role:cave",
    minimum: "Verified",
  });
});

it("keeps opaque dependencies and witness cycles subject to exact evidence and host budgets", async () => {
  const { ir, authority } = await fixture();
  const options = { authority };
  const projection = evidence();
  // A known result with incomplete reads cannot establish independence. The
  // verifier must be able to account for every active specialist dependency.
  const unknownReads = projection.map<CommitmentNode>((node) =>
    node.key === "dependency:traversal" ? { key: node.key, evidence: node.evidence } : node,
  );
  expect(closeCommitment(ir, unknownReads, options)).toEqual({
    kind: "Unresolved",
    reason: "IncompleteDependencies",
    key: "dependency:traversal",
    minimum: "Verified",
    requiredBy: "constraint:route",
  });
  const nowReadsRoom = projection.map((node) =>
    node.key === "dependency:traversal"
      ? { ...node, reads: ["dependency:room-envelope"] as const }
      : node,
  );
  expect(closeCommitment(ir, nowReadsRoom, options)).toEqual({
    kind: "Unresolved",
    reason: "EvidenceMissing",
    key: "dependency:room-envelope",
    minimum: "Verified",
    requiredBy: "dependency:traversal",
  });
  // A witness needs its protected extension. A missing protected node is an
  // inconclusive candidate rather than proof that a room cannot be placed.
  expect(
    closeCommitment(
      ir,
      projection.filter((node) => node.key !== "dependency:room-envelope"),
      options,
    ),
  ).toEqual({
    kind: "Unresolved",
    reason: "EvidenceMissing",
    key: "dependency:room-envelope",
    minimum: "Witnessed",
    requiredBy: "role:room",
  });
  expect(closeCommitment(ir, [...projection, ...projection], options)).toEqual({
    kind: "InvalidProjection",
    reason: "DuplicateNode",
    key: "constraint:route",
  });
  expect(
    closeCommitment(ir, projection, { authority, limits: { maxNodes: 8, maxReads: 5 } }),
  ).toEqual({
    kind: "BudgetExceeded",
    reason: "Reads",
  });
  expect(
    closeCommitment(ir, projection, { authority, limits: { maxNodes: 7, maxReads: 8 } }),
  ).toEqual({
    kind: "BudgetExceeded",
    reason: "Nodes",
  });
});
