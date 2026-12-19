"""Deterministic endpoint-only reduction. Never introduce unrelated source IDs."""
from heapq import heapify, heappush, heappop
from math import sqrt
from source import check


def reduce_levels(position, region, faces):
    """Collapse short edges only when the link condition and normal test hold.
    Destination vertices are original authored identities: all morph deltas,
    anatomical labels and bone weights remain valid at all three levels.
    """
    current = {i: f for i, f in enumerate(faces)}
    stars = [set() for _ in position]
    for i, face in current.items():
        for v in face:
            stars[v].add(i)

    def ring(v):
        return {k for f in stars[v] for k in current[f] if k != v}

    def normal(face):
        p, q, r = (position[i] for i in face)
        a, b, c = q[0]-p[0], q[1]-p[1], q[2]-p[2]
        x, y, z = r[0]-p[0], r[1]-p[1], r[2]-p[2]
        return b*z-c*y, c*x-a*z, a*y-b*x

    def dot(a, b):
        return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]

    def cost(a, b):
        x, y, z = position[a]
        u, v, w = position[b]
        # Avoid spending the entire far budget on the dense facial loops
        # but preserve lips, eyes and fingers above their area weighting.
        multiplier = 1
        if region[a] == 0:
            multiplier = 11 if z > 1.1 and 6.15 < y < 7.6 else 3
        if region[a] in (6, 9):
            multiplier = 6
        return ((x-u)**2 + (y-v)**2 + (z-w)**2)*multiplier

    queue = [(cost(a, b), a, b) for a in range(len(stars)) for b in ring(a)
             if a < b and region[a] == region[b]]
    heapify(queue)
    rays = {idx:normal(face) for idx,face in current.items()}
    yield list(current.values())
    for target in (12_400, 4_800):
        while queue and len(current) > target:
            _, va, vb = heappop(queue)
            shared = stars[va] & stars[vb]
            if len(shared) != 2 or len(ring(va) & ring(vb)) != 2:
                continue
            accepted = False
            for a, b in [(va, vb), (vb, va)]:
                circle = stars[a] - shared
                if not circle or len(circle)+len(stars[b])-2>14:
                    continue
                replacement = {}
                for i in sorted(circle):
                    candidate = tuple(b if x == a else x for x in current[i])
                    u = rays[i]
                    v = normal(candidate)
                    if dot(u,v) <= 0.48 * sqrt(dot(u,u)*dot(v,v)):
                        break
                    replacement[i] = candidate
                else:
                    accepted = True
                    break
            if not accepted:
                continue
            for i in sorted(shared):
                for p in current.pop(i):
                    stars[p].remove(i)
            for i, f in replacement.items():
                current[i] = f
                stars[b].add(i)
            stars[a].clear()
            for c in ring(b):
                if region[c] == region[b]:
                    heappush(queue, (cost(b,c), min(b,c), max(b,c)))
        check(len(current) == target, "Cannot simplify within the topology constraints")
        result = list(current.values())
        check(len(set(tuple(sorted(f)) for f in result)) == len(result), "Duplicate faces")
        yield result
