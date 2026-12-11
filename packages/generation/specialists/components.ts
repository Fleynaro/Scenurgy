/** Attempt-local directed adjacency. An edge points from producer to consumer. */
export interface SpecialistVertex {
  /** Stable job key independent of worker, request and arrival order. */
  readonly key: string;
  /** The prerequisite producers this job reads. */
  readonly incoming: SpecialistVertex[];
  /** Consumers that read this job's results. */
  readonly outgoing: SpecialistVertex[];
}

/** Explicit DFS frame retains the next edge without recursing on the JavaScript stack. */
interface Visit {
  /** Job whose outgoing edges are being traversed. */
  readonly vertex: SpecialistVertex;
  /** Offset of the next consumer in the vertex's outgoing list. */
  next: number;
}

/**
 * Compute the forward DFS finishing order. Recording a job after its final
 * consumer is visited gives the ordering needed for the reversed pass.
 *
 * @param vertices - Every vertex of the bounded graph, including isolated jobs.
 * @returns Vertices in ascending finishing order.
 */
function finishOrder(vertices: Iterable<SpecialistVertex>): SpecialistVertex[] {
  const finished: SpecialistVertex[] = [];
  const visited = new Set<SpecialistVertex>();
  const stack: Visit[] = [];
  for (const root of vertices) {
    if (visited.has(root)) continue;
    visited.add(root);
    stack.push({ vertex: root, next: 0 });
    while (stack.length !== 0) {
      const frame = stack.at(-1);
      if (frame === undefined) throw new Error("Missing specialist traversal frame");
      const consumer = frame.vertex.outgoing[frame.next++];
      if (consumer === undefined) {
        finished.push(frame.vertex);
        stack.pop();
      } else if (!visited.has(consumer)) {
        // Mark upon discovery to bound the stack even in a densely cyclic graph.
        visited.add(consumer);
        stack.push({ vertex: consumer, next: 0 });
      }
    }
  }
  return finished;
}

/**
 * Group mutually reachable jobs using the two-pass Kosaraju algorithm.
 * Across components an edge implies a later forward finish for the producer
 * component. Traversing incoming edges from that producer in descending
 * finish order reaches its own component and any components already assigned.
 * Each edge is traversed at most once per pass with explicit bounded stacks.
 *
 * @param vertices - Complete validated attempt graph.
 * @returns Nonempty components, each sorted by stable job key.
 */
export function stronglyConnectedComponents(
  vertices: Iterable<SpecialistVertex>,
): readonly (readonly SpecialistVertex[])[] {
  const assigned = new Set<SpecialistVertex>();
  const components: SpecialistVertex[][] = [];
  for (const root of finishOrder(vertices).reverse()) {
    if (assigned.has(root)) continue;
    const members = [root];
    assigned.add(root);
    // The growing member list doubles as a queue during the reversed walk.
    for (const member of members) {
      for (const producer of member.incoming) {
        if (assigned.has(producer)) continue;
        assigned.add(producer);
        members.push(producer);
      }
    }
    members.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    components.push(members);
  }
  return components;
}
