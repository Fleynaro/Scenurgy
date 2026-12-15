"""Intersect recorded camera intervals with worker, publication and frame clocks.

Read-only companion to segments.py. A tick interval can cross several phase
boundaries; only totals use clipped intersections. A full gap is never
charged twice when grouping percentiles.
"""
import json
import math
import sys
from pathlib import Path

if not __debug__:
    raise SystemExit("Keep assertions enabled")
root = Path(sys.argv[1])


def load(path):
    return json.loads(path.read_text())


summary = load(root / "all.json")
segments = load(root / "segments.json")
assert summary["pin"] == segments["pin"] == "52c3e2f89e6d8570aa42b0c9630760afb3dd0e04"


def r(x):
    return round(x, 1)


def rounded(d):
    return {k:r(v) for k,v in d.items() if r(v)}


def dist(rows):
    if not rows:
        return None
    ys = sorted(v["dt"] for v in rows)
    assert all(math.isfinite(y) and y >= 0 for y in ys)
    def rank(p):
        return r(ys[math.ceil(p*len(ys))-1])
    return dict(n=len(ys), p50=rank(.5), p95=rank(.95), p99=rank(.99), max=rank(1))


def intersect(a,b,l,u):
    return max(0, min(u,b)-max(l,a))


def analyse(trial,seg):
    assert trial["name"] == seg["name"]
    folder = root / trial["name"]
    rows = load(folder / "flight.json")["rows"]
    samples = [t for t in rows if t["name"] == "tick"]
    spans = load(folder / "clocks.json")["client"]["intervals"]
    frames = [(a,b) for k,a,b,_ in spans if k=="frame"]
    jobs = load(folder / "workers.json")
    assert len(jobs) == 33 and len(frames) == len(samples) == seg["aggregate"]["all"]["ticks"]["n"]
    def event(e,name):
        item, = [t for t in rows if t["name"] == name and t["epoch"] == e]
        return item["at"]
    start = event(0,"start")
    # Record the client-side reply timestamp, not worker CPU or a presumed
    # compositor event. Receiver ordering can put the logger just after an
    # application callback; clamp sub-ms skew as in analyse.py.
    edges = []
    last = start
    for e in range(2,6):
        jobsHere = [j for j in jobs if j["epoch"] == e]
        centre, = [j for j in jobsHere if not j["crop"]]
        sent = centre["sent"]
        assert sent == min(j["sent"] for j in jobsHere)
        reply = max(j["at"] for j in jobsHere)
        packet,uploaded,warm,prepared,commit,render,gpu = [
            event(e,k) for k in ("packet","uploaded","warm","prepared","commit","render","gpu")]
        assert last <= sent <= centre["at"] <= reply <= packet + 1
        points = [
            ("free",sent), ("centre",centre["at"]), ("owners",min(reply,packet)),
            ("delivery",packet), ("stage",uploaded), ("drain",warm),
            ("warm",prepared), ("publish",commit), ("project",render), ("fence",gpu),
        ]
        for k,end in points:
            assert last <= end
            edges.append((k,last,end))
            last = end

    def attribute(i,tick):
        b,dt = tick["at"],tick["dt"]
        a = b-dt
        assert frames[i][0] <= b <= frames[i][1]
        assert abs((samples[i-1]["at"] if i else start)-a) < .2
        phases = {k:0. for k,_,_ in edges}
        for k,l,u in edges:
            phases[k] += intersect(a,b,l,u)
        assert abs(sum(phases.values())-dt) < .2
        # The main frame nests draw, poll, and pump. A spare pump runs
        # separately outside it. Residual includes *all* unseen activity,
        # including browser scheduling and non-instrumented JS.
        client = {k:0. for k,_,_,_ in spans}
        for k,l,u,_ in spans:
            if l < b and a < u:
                client[k] += intersect(a,b,l,u)
        frame = client.pop("frame")
        client["otherFrame"] = frame-client["draw"]-client["pump"]-client["poll"]
        client["outside"] = dt-frame-client["spare"]
        assert min(client.values()) >= -.2
        active = sum(v for k,v in phases.items() if k not in ("free","fence","project"))
        requests = [j["id"] for j in jobs if intersect(a,b,j["sent"],j["at"]) > 0]
        return dict(dt=dt, begin=r(a-start), end=r(b-start), phases=phases, client=client,
                    requests=requests, active=active, dominant=max(phases,key=phases.get))

    ticks = [attribute(i,t) for i,t in enumerate(samples)]
    cursor = 0
    for leg in seg["legs"]:
        for state in ("approach","guard"):
            proof = leg[state]["ticks"]
            group = ticks[cursor:cursor+proof["n"]]
            assert dist(group) == proof
            for i,t in enumerate(group):
                t.update(target=leg["target"],state=state,ordinal=i+1)
            cursor += proof["n"]
    assert cursor == len(ticks)
    for state in ("all","approach","guard"):
        group = [t for t in ticks if t["state"] == state or state == "all"]
        assert dist(group) == seg["aggregate"][state]["ticks"]

    def witness(t):
        return dict(target=t["target"], state=t["state"], ordinal=t["ordinal"],
                    gap=r(t["dt"]), begin=t["begin"], end=t["end"], requests=t["requests"],
                    phases=rounded(t["phases"]),client=rounded(t["client"]))

    def group_stats(group):
        ordered = sorted(group,key=lambda t:t["dt"])
        return dict(dist=dist(group), p95=witness(ordered[math.ceil(.95*len(group))-1]),
                    peak=witness(ordered[-1]))
    def apportioned(group,key):
        return rounded({k:sum(t[key][k] for t in group) for k in ticks[0][key]})

    def report(group):
        primary = {}
        for t in group:
            primary.setdefault(t["dominant"],[]).append(t)
        return dict(**group_stats(group), phaseMs=apportioned(group,"phases"),
                    clientMs=apportioned(group,"client"),
                    dominant={k:dist(v) for k,v in primary.items()})

    states = {state:[t for t in ticks if t["state"]==state] for state in ("approach","guard")}
    # Partition by any positive overlap, not by tick flags. A first contact
    # dt may include a sub-millisecond dispatch at its very end.
    active = [t for t in ticks if t["active"] > 0]
    inactive = [t for t in ticks if t["active"] == 0]
    assert len(active)+len(inactive)==len(ticks)
    steady = [t for t in inactive if not t["requests"] and t["phases"]["free"] >= t["dt"]-1e-6]
    # Tight comparison: require the *entire* tick gap inside request through
    # commit (active), or outside both it and observed first-render/fence
    # tails (steady). Never count an almost entirely free-flight interval
    # as active just because the current tick issues a request.
    def classify(t):
        if t["dt"] > 0 and abs(t["active"]-t["dt"]) < 1e-6:
            return "inside"
        if t["active"] == 0 and not t["requests"] and t["phases"]["free"] >= t["dt"]-1e-6:
            return "steady"
        return "transition"

    def conditional(group):
        result = {k:dist([t for t in group if classify(t) == k]) for k in ("inside","steady","transition")}
        assert sum(v["n"] for v in result.values() if v) == len(group)
        result["steadyOrdinals"] = [t["ordinal"] for t in group if classify(t) == "steady"]
        assert all(t["state"] == "approach" for t in group if classify(t) == "steady")
        for k in ("inside","steady"):
            chosen = [t for t in group if classify(t)==k]
            result[k+"WithDraw"] = dist([t for t in chosen if t["client"]["draw"] > 0])
            result[k+"NoDraw"] = dist([t for t in chosen if t["client"]["draw"] == 0])
        return result

    # Same 15-update leg, ordinal matched after excluding both end caps.
    # Strictly free and no worker request must be proved, not assumed.
    centreLeg = [t for t in ticks if t["target"] == [0,0] and t["state"] == "approach"]
    assert len(centreLeg)==15
    matched = centreLeg[1:-1]
    assert all(classify(t)=="steady" for t in matched)
    return dict(name=trial["name"], overall=group_stats(ticks), conditional=conditional(ticks),
                matchedCentre=report(matched),
                **{k:report(v) for k,v in states.items()}, touchesLoad=dist(active), avoidsLoad=dist(inactive),
                steady=report(steady), byTarget=[dict(target=p["target"], conditional=conditional([t for t in ticks if t["target"]==p["target"]]),
                    **{k:group_stats([t for t in v if t["target"]==p["target"]])
                        for k,v in states.items()}) for p in seg["legs"]])


names = [t["name"] for t in summary["trials"]]
assert names == [t["name"] for t in segments["trials"]]
assert names in (["A1","B1","B2","A2"], ["A3","A4"])
answers = [analyse(t,s) for t,s in zip(summary["trials"],segments["trials"])]
# The detailed view stays in local replay output. The committed view keeps
# witnesses and conditional quantiles without duplicating all leg tables.
def compact(a):
    leg = next(q for q in a["byTarget"] if q["target"] == [0,0])
    return dict(name=a["name"], conditional=a["conditional"], overall=a["overall"],
                guard=a["guard"], matchedCentre=a["matchedCentre"], centreLeg=leg)


if "--compact" in sys.argv:
    answers = [compact(a) for a in answers]
print(json.dumps(dict(pin=summary["pin"], trials=answers),indent=2))
