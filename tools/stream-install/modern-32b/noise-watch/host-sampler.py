"""Bounded 1 Hz, host-only sampler; never starts or inspects the browser."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import time

INTERVAL_NS=1_000_000_000
MAX_SECONDS=540
MAX_TEXT=256_000
STEAL_LIMIT=5
SPREAD_LIMIT=3


def fields(line):
    v=line.split()
    if len(v)<9 or v[0]!="cpu":
        raise ValueError("aggregate /proc/stat CPU line missing")
    counts=list(map(int,v[1:9]))
    if min(counts)<0:
        raise ValueError("negative CPU counter")
    return counts


def snapshot():
    a=time.monotonic_ns()
    with Path("/proc/stat").open() as p:
        raw=fields(p.readline())
    b=time.monotonic_ns()
    return {"monoNs":(a+b)//2, "epochNs":time.time_ns(), "cpu":raw, "readNs":b-a}


def status(path):
    try:
        with Path(path).open() as f:
            f.read(1)
        return "available"
    except OSError:
        return "unavailable"


def observe(out,stop,seconds):
    if not 1<=seconds<=MAX_SECONDS or stop.exists():
        raise ValueError("expected a fresh stop file and bounded interval")
    end=time.monotonic_ns()+seconds*INTERVAL_NS
    tick=time.monotonic_ns()
    count=0
    with out.open("x") as f:
        print(json.dumps({"type":"header","intervalNs":INTERVAL_NS,"mode":"host-only",
            "cpuPsi":status("/proc/pressure/cpu"),
            "cgroupCpuStat":status("/sys/fs/cgroup/cpu.stat"),
            "cgroupControllers":status("/sys/fs/cgroup/cgroup.controllers")}),file=f)
        reason="elapsed"
        while time.monotonic_ns()<=end and count<=MAX_SECONDS:
            if stop.exists():
                reason="stop-file"
                break
            # Rebase after late wakeups instead of emitting catch-up bursts.
            row=snapshot()
            print(json.dumps({"type":"sample",**row},separators=(",",":")),file=f)
            count+=1
            tick=max(tick+INTERVAL_NS,row["monoNs"]+INTERVAL_NS//2)
            remaining=min(tick,end)-time.monotonic_ns()
            if remaining>0:time.sleep(remaining/INTERVAL_NS)
        print(json.dumps({"type":"complete","samples":count,"reason":reason}),file=f)


def delta(a,b):
    values=[y-x for x,y in zip(a,b)]
    if len(values)!=8 or min(values)<0 or not sum(values)>0:
        raise ValueError("invalid /proc/stat counter delta")
    return values


def steal(d):
    return 100*d[7]/sum(d)


def buckets(a,b):
    m=b["monoNs"]-a["monoNs"]
    w=b["epochNs"]-a["epochNs"]
    if not 0.5*INTERVAL_NS<=m<=1.8*INTERVAL_NS:
        raise ValueError("sampler scheduling gap")
    if abs(w-m)>0.2*INTERVAL_NS or max(a["readNs"],b["readNs"])>0.08*INTERVAL_NS:
        raise ValueError("clock discontinuity or imprecise read")
    d=delta(a["cpu"],b["cpu"])
    return {"a":a["epochNs"],"b":b["epochNs"],"steal":steal(d),"cpu":d}


def read_log(path):
    # Sized before parser entry; no raw Chromium or user data is accepted.
    if path.stat().st_size>MAX_TEXT:
        raise ValueError("sample file exceeds byte cap")
    rows=[json.loads(line) for line in path.read_text().splitlines()]
    if len(rows)<3 or rows[0].get("type")!="header" or rows[-1].get("type")!="complete":
        raise ValueError("incomplete sample file")
    measurements=rows[1:-1]
    if len(measurements)>MAX_SECONDS+1 or rows[-1]["samples"]!=len(measurements):
        raise ValueError("bad sample count")
    if rows[0]["intervalNs"]!=INTERVAL_NS or not all(x.get("type")=="sample" for x in measurements):
        raise ValueError("unexpected sample record")
    return {**rows[0],"termination":rows[-1]["reason"]},measurements


def run_window(path):
    if path.stat().st_size>8192:raise ValueError("flight load document too long")
    t=path.read_text().splitlines()
    if len(t)!=6:raise ValueError("incomplete flight load document")
    def stamp(s):
        # Existing runner has UTC second precision. Preserve uncertainty;
        # floor readings are not interchangeable with sub-second clocks.
        return int(datetime.strptime(s,"%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp())*INTERVAL_NS
    a,b=stamp(t[0]),stamp(t[3])
    if a>=b:raise ValueError("invalid flight window")
    return {"name":path.parent.name,"a":a,"b":b,"steal":steal(delta(fields(t[1]),fields(t[4])))}


def summarize(window,series):
    a,b=window["a"],window["b"]
    inside=[s for s in series if a+INTERVAL_NS<=s["a"] and s["b"]<=b]
    possible=[s for s in series if s["b"]>a and s["a"]<b+INTERVAL_NS]
    load=sum(s["b"]-s["a"] for s in inside)/INTERVAL_NS
    return {"name":window["name"],"flightStealPct":round(window["steal"],2),
            "strictlyInsideBins":len(inside),"possiblyOverlappingBins":len(possible),
            "secondsStrictlyInside":round(load,2),
            "binMaxStealPct":round(max(s["steal"] for s in inside),2) if inside else None,
            "binSecondsOverLimit":round(sum(s["b"]-s["a"] for s in inside if s["steal"]>STEAL_LIMIT)/INTERVAL_NS,2) if inside else None,
            "routeStartUtcPrecision":"one second"}


def verdict(windows):
    if len(windows)!=2 or len({w["name"] for w in windows})!=2 or (
            windows[0]["b"]>windows[1]["a"]):
        raise ValueError("expected two different, chronological non-overlapping trials")
    # Match the published pressure gate's two-decimal inputs. A boundary
    # tie is the published decision, not a new gate derived from 1 Hz bins.
    v=[round(w["steal"],2) for w in windows]
    reasons=[]
    if max(v)>STEAL_LIMIT:reasons.append("steal")
    if max(v)-min(v)>SPREAD_LIMIT:reasons.append("spread")
    return {"hostPressureAdmit":not reasons,"wholePair":True,"reasons":reasons}


def self_test():
    def row(n,s):
        return {"monoNs":n*INTERVAL_NS,"epochNs":n*INTERVAL_NS,"cpu":[5*n,0,0,95*n-s,0,0,0,s],"readNs":1000}
    series=[buckets(row(1,1),row(2,11)),buckets(row(2,11),row(3,11)),buckets(row(3,11),row(4,13))]
    assert [x["steal"]for x in series]==[10,0,2]
    s=summarize({"name":"A1","a":INTERVAL_NS,"b":4*INTERVAL_NS,"steal":4},series)
    assert s["strictlyInsideBins"]==2 and s["possiblyOverlappingBins"]==3 and s["binMaxStealPct"]==2
    a={"name":"A1","a":1,"b":4,"steal":2}
    b={"name":"B1","a":5,"b":7,"steal":4.999}
    assert verdict([a,b])["hostPressureAdmit"]
    assert verdict([a,{**b,"steal":5.9}])["reasons"]==["steal","spread"]
    assert verdict([a,{**b,"steal":10.0}])["wholePair"]
    for bad in (lambda:fields("cpu 1 2"),lambda:delta([1]*8,[0]*8),
                lambda:buckets(row(2,2),row(4,3)),
                lambda:buckets(row(2,2),{**row(3,3),"epochNs":9*INTERVAL_NS}),
                lambda:verdict([a,{**b,"a":1}])):
        try:bad()
        except ValueError:continue
        raise AssertionError("invalid input accepted")
    print("synthetic pressure checks passed")


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    cmd=ap.add_subparsers(dest="mode",required=True)
    sample=cmd.add_parser("capture")
    sample.add_argument("output",type=Path)
    sample.add_argument("stop_file",type=Path)
    sample.add_argument("--seconds",type=int,default=MAX_SECONDS)
    review=cmd.add_parser("review")
    review.add_argument("capture",type=Path)
    review.add_argument("loads",type=Path,nargs=2)
    cmd.add_parser("self-test")
    opts=ap.parse_args()
    if opts.mode=="self-test":
        if not __debug__:raise ValueError("enable assertions")
        self_test()
    elif opts.mode=="capture":
        observe(opts.output,opts.stop_file,opts.seconds)
    else:
        metadata,samples=read_log(opts.capture)
        windows=[run_window(f) for f in opts.loads]
        result=verdict(windows)
        binned=[]
        errors=0
        for a,b in zip(samples,samples[1:]):
            try:binned.append(buckets(a,b))
            except ValueError:errors+=1
        print(json.dumps({**result,"clockGaps":errors,"host":metadata,
                          "windows":[{**summarize(w,binned), "samplerSpansBoundaryRange":
                                      samples[0]["epochNs"]<=w["a"] and samples[-1]["epochNs"]>=w["b"]+INTERVAL_NS}
                                     for w in windows]},
                         indent=2,allow_nan=False))
        return 0 if result["hostPressureAdmit"] else 2
    return 0


if __name__=="__main__":
    try:
        raise SystemExit(main())
    except (ValueError,KeyError,IndexError,OSError,TypeError) as error:
        print(f"Unavailable: {error}",file=sys.stderr)
        raise SystemExit(2)
