"""Observe overlaps on a two-boundary stock route; no CPU inference from wall time."""
import json
import math
import sys
from pathlib import Path


def load(path):
    return json.loads(path.read_text())


def r(x):
    return round(x, 2)


def overlap(a,b,c,d):
    return max(0, min(b,d)-max(a,c))


def merge(pairs):
    out = []
    for l,u in sorted(pairs):
        if u <= l:
            continue
        if out and l <= out[-1][1]:
            out[-1] = (out[-1][0], max(u,out[-1][1]))
        else:
            out.append((l,u))
    return out


def union(a,b,pairs):
    return sum(u-l for l,u in merge((max(a,l),min(b,u)) for l,u in pairs))


def trace_witness(a,b,trace):
    if not trace["available"] or trace["overflow"]:
        return None
    by_thread = {}
    for ident,thread,category,task,l,u,cpu in trace["spans"]:
        if overlap(a,b,l,u):
            group = by_thread.setdefault(ident,(thread,[],{}))
            assert group[0] == thread
            group[1].append((l,u,cpu,task))
            group[2].setdefault(category,[]).append((l,u))
    answer = []
    for thread,slices,categories in by_thread.values():
        # Select only non-overlapping outer tasks. Nested trace spans
        # duplicate wall and CPU. Do not prorate CPU of a partially overlapping task.
        all_tasks = sorted({(l,u,cpu or 0,cpu is not None) for l,u,cpu,t in slices if t}, key=lambda v:(v[0],-v[1]))
        outer = []
        for item in all_tasks:
            if outer and item[0] >= outer[-1][0] and item[1] <= outer[-1][1]:
                continue
            outer.append(item)
        disjoint = all(x[1] <= y[0] for x,y in zip(outer,outer[1:]))
        valid = [(l,u,cpu) for l,u,cpu,has in outer if has and a<=l and u<=b]
        answer.append(dict(thread=thread, recordedWallMs=r(union(a,b,[(l,u) for l,u,_,_ in slices])),
                           categoriesMs={k:r(union(a,b,v)) for k,v in categories.items()},
                           cpuTasks=len(valid) if disjoint else None,
                           taskCpuMs=r(sum(c for _,_,c in valid)) if valid and disjoint else None))
    return answer


def pressure(path):
    lines=path.read_text().splitlines()
    assert len(lines)==6
    def vals(line):
        fields=line.split()
        assert fields[0]=="cpu"
        return list(map(int,fields[1:9]))
    delta=[b-a for a,b in zip(vals(lines[1]),vals(lines[4]))]
    assert len(delta)==8 and min(delta)>=0 and sum(delta)>0
    return r(100*delta[7]/sum(delta))


def dist(vals):
    seq=sorted(vals)
    assert seq and min(seq)>=0 and all(math.isfinite(v) for v in seq)
    return dict(n=len(seq),p50=r(seq[math.ceil(.50*len(seq))-1]),p95=r(seq[math.ceil(.95*len(seq))-1]),max=r(seq[-1]))


def analyse(path):
    d = Path(__file__).resolve().parent
    parent = load(d.parent / "browser.json")
    pinned = parent["scenario"]
    contract = load(d.parent.parent.parent / "centre-split/summary.json")
    assert parent["pin"] == contract["base"] == "52c3e2f89e6d8570aa42b0c9630760afb3dd0e04"
    summary = load(path / "summary.json")
    run, timing, clocks = [load(path / (n + ".json")) for n in ("flight","timing","clocks")]
    common = summary["common"]
    assert run["variant"]=="A" and not run["errors"] and run["last"]=="0:0"
    assert [run["width"],run["height"]]==pinned["fixedView"][1:3]
    for k in ("renderer","chromium","processes","start"):
        assert common[k]==pinned[k]
    assert common["scenario"]==dict(pinned["scenario"],count=2)
    assert common["windows"]==pinned["windows"][:3]
    assert common["fenceViews"]==pinned["fenceViews"][:2]
    policy = load(d.parent / "noise/contract.json")
    assert common["bundle"]==policy["buildA"]
    mode = timing["mode"]
    assert mode in ("off","longtask","trace")
    browser = timing["browser"]
    trace = timing["trace"]
    if mode == "off":
        assert browser is None and not trace["available"]
    if mode != "trace":
        assert not trace["available"] and timing["processCpu"] is None
    rows, client = run["rows"], clocks["client"]
    if browser:
        assert browser["origin"] == client["origin"]
    jobs = sorted(load(path / "workers.json"),key=lambda j:j["id"])
    # The control's first three central owners plus exact remote claims.
    assert [j["id"] for j in jobs] == list(range(1,len(jobs)+1))
    prefix = [j for j in jobs if j["epoch"] <= 3]
    assert [j["id"] for j in prefix] == list(range(1,21))
    for i in range(3):
        centre,*crops = [j for j in prefix if j["epoch"] == i+1]
        w = pinned["windows"][i]
        assert not centre["crop"] and centre["slot"]==1 and [centre["x"],centre["z"]]==w["page"]
        assert centre["instances"] == contract["pages"][i]["centralInstances"]
        assert all(c["crop"] and c["slot"] in (1,2) for c in crops)
        assert [([c["x"],c["z"]],c["instances"]) for c in crops] == [
            ([int(n) for n in c["key"].split(":")],c["instances"]) for c in contract["claims"][i]]
    def event(e,name):
        found, = [z for z in rows if z["name"]==name and z.get("epoch")==e]
        return found["at"]
    start,end = event(0,"start"),event(3,"gpu")
    # The keyboard-up handshake can lag after the terminating fence.
    # Any extra dispatch *before* that fence invalidates the short trace.
    assert all(j["sent"] > end for j in jobs if j["epoch"] > 3)
    if browser:
        m=browser["marks"]
        assert set(m)=={"generate","ready","fly","fence"}
        assert m["generate"] < m["ready"] < m["fly"] <= start < end <= m["fence"]
        assert m["fence"]-end < 10 and start-m["fly"] < 10
        assert len(browser["records"])<=512
    spans=client["intervals"]
    frames=[(a,b) for kind,a,b,_ in spans if kind=="frame"]
    ticks=[q for q in rows if q["name"]=="tick"]
    assert len(frames)==len(ticks) and all(a<=q["at"]<=b for q,(a,b) in zip(ticks,frames))
    assert 0 < len(ticks) <= 30000
    first=next(i for i,(a,b) in enumerate(frames) if a<=event(2,"commit")<=b)+1
    stop=next(i for i,(a,b) in enumerate(frames) if a<=event(3,"commit")<=b)
    assert stop == len(ticks)-1
    contact=next(i for i in range(first,stop+1) if ticks[i]["blocked"])
    approach=ticks[first:contact+1]
    # Label phases in the browser clock. Sub-ms receiver callback skew is checked.
    phases = []
    last=start
    for e in (2,3):
        owners=[j for j in prefix if j["epoch"]==e]
        centre=owners[0]
        packet=event(e,"packet")
        reply=max(j["at"] for j in owners)
        assert reply<=packet+1
        for name,b in (
            ("free",centre["sent"]),("centre",centre["at"]),("owners",min(reply,packet)),
            ("delivery",packet),("stage",event(e,"uploaded")),("drain",event(e,"warm")),
            ("warm",event(e,"prepared")),("publish",event(e,"commit")),("project",event(e,"render")),
            ("fence",event(e,"gpu"))):
            assert last<=b
            phases.append((name,last,b))
            last=b
    assert last==end

    def nearest(a,b,kind):
        # Preserve exact clock alignment around both edges, not just a
        # total from the immediately preceding renderer callback.
        pairs = [(l,u,clear) for k,l,u,clear in spans if k==kind]
        if not pairs:
            return None
        prev = max((p for p in pairs if p[0]<=a),key=lambda p:p[0],default=None)
        next_ = min((p for p in pairs if b<=p[0]),key=lambda p:p[0],default=None)
        def describe(item):
            if item is None:
                return None
            l,u,clear=item
            return dict(fromFlightMs=[r(l-start),r(u-start)], queueClearAtEnd=clear)
        return dict(beforeLeft=describe(prev),afterRight=describe(next_))

    def explain(a,b):
        measured={}
        for kind,l,u,_ in spans:
            measured[kind]=measured.get(kind,0)+overlap(a,b,l,u)
        measured["outsideObserved"]=b-a-measured.get("frame",0)-measured.get("spare",0)
        assert measured["outsideObserved"]>=-.2
        active={}
        for kind,l,u in phases:
            active[kind]=active.get(kind,0)+overlap(a,b,l,u)
        longtasks=None
        if browser and browser["supported"]:
            records=browser["records"]
            hits=[(l,l+d) for l,d in records if overlap(a,b,l,l+d)]
            longtasks=dict(count=len(hits), alignedWallMs=r(union(a,b,hits)),
                           availableTotal=not browser["overflow"] and not browser["browserDrops"],
                           browserDrops=browser["browserDrops"])
        return dict(fromFlightMs=[r(a-start),r(b-start)], wallMs=r(b-a),
                    phasesMs={k:r(v) for k,v in active.items() if r(v)},
                    inFlightIds=[j["id"] for j in prefix if overlap(a,b,j["sent"],j["at"])],
                    clientMs={k:r(v) for k,v in measured.items() if r(v)},
                    nearest={k:nearest(a,b,k) for k in ("frame","draw")},
                    longtasks=longtasks,traceThreads=trace_witness(a,b,trace))

    def endpoints(t):
        return t["at"]-t["dt"],t["at"]

    matched=approach[1:-1]
    matched_ok=len(approach)==15 and all(not t["blocked"] and endpoints(t)[0]>=event(2,"gpu")
                                      and endpoints(t)[1]<=prefix[13]["sent"] for t in matched)
    candidate=matched if matched_ok else approach
    guarded=[t for t in ticks[contact+1:] if prefix[13]["sent"]<=endpoints(t)[0] and
             endpoints(t)[1]<=event(3,"commit")]
    ordered=sorted(guarded,key=lambda t:t["dt"])
    p95=ordered[math.ceil(.95*len(ordered))-1] if ordered else None
    startup=None
    if browser:
        startup=explain(browser["marks"]["generate"],browser["marks"]["ready"])
        startup["initialSceneMs"]=r(event(1,"initial")-browser["marks"]["generate"])
        startup["initialGatewayMs"]=summary["summary"]["initial"]["workerRequest"]
        # No boot viewer spans in the flight observer, intentionally. Do not
        # interpret all of startup outside observed callbacks as a JS block.
    compact_trace={k:v for k,v in trace.items() if k != "spans"}
    return dict(pin=parent["pin"],mode=mode,route="two crossings, not a full A/B sample",
                controls=dict(matchedApproach=matched_ok, approachUpdates=len(approach),
                              reportedGaps="steady ordinals 2–14" if matched_ok else "all approach, not ordinal-matched"),
                diagnostics=dict(trace=compact_trace,processCpu=timing["processCpu"],
                                 longtasks={k:v for k,v in browser.items() if k not in ("origin","marks","records")} if browser else None),
                trials=[dict(hostStealPct=pressure(path/"load"))],
                tick=dist([t["dt"] for t in ticks]), approach=dist([t["dt"] for t in candidate]),
                guarded=dist([t["dt"] for t in ordered]) if ordered else None,
                startup=startup, approachPeak=explain(*endpoints(max(candidate,key=lambda t:t["dt"]))),
                guardedP95=explain(*endpoints(p95)) if p95 else None)


def self_test():
    assert merge([(1,3),(2,4),(5,6),(4,4)])==[(1,4),(5,6)]
    assert union(0,6,[(1,3),(2,4),(3,6)])==5
    trace=dict(available=True,overflow=0,spans=[
        [1,"renderer.main","toplevel",True,10,20,4],
        [1,"renderer.main","toplevel",True,11,15,2],
        [1,"renderer.main","devtools.timeline",False,11,15,None],
        [2,"gpu.main","gpu",False,11,12,None],
        [1,"renderer.main","toplevel",True,25,40,6],
    ])
    all_=trace_witness(0,30,trace)
    assert all_[0]["recordedWallMs"]==15 and all_[0]["cpuTasks"]==1 and all_[0]["taskCpuMs"]==4
    assert all_[1]["taskCpuMs"] is None
    assert trace_witness(9,19,trace)[0]["taskCpuMs"] is None
    trace["overflow"]=1
    assert trace_witness(0,30,trace) is None
    print("interval controls passed")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Keep assertions enabled")
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    else:
        print(json.dumps(analyse(Path(sys.argv[1])),indent=2,allow_nan=False))
