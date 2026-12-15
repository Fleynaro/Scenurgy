"""Conservative Linux host admission for a future diagnostic; starts no workload."""
import argparse
import json
import math
import time
from pathlib import Path

FLOOR_MIB = 3600
WINDOWS = 3
SECONDS = 5
MAX_STEAL = 5.0
MAX_SPREAD = 3.0
MAX_BUSY = 20.0
MAX_IOWAIT = 5.0


def snapshot():
    fields = Path("/proc/stat").read_text().splitlines()[0].split()
    if fields[0] != "cpu" or len(fields) < 9:
        raise ValueError("incomplete CPU counters")
    # Guest and guest_nice already contribute to user/nice. Do not add them again.
    cpu = [int(x) for x in fields[1:9]]
    available, = [s.split() for s in Path("/proc/meminfo").read_text().splitlines()
                  if s.startswith("MemAvailable:")]
    if len(available) != 3 or available[2] != "kB":
        raise ValueError("invalid memory counters")
    return time.monotonic(), cpu, int(available[1]) / 1024


def interval(a,b):
    elapsed = b[0] - a[0]
    if not SECONDS <= elapsed <= SECONDS + 1:
        raise ValueError("unstable sample interval")
    delta = [q-p for p,q in zip(a[1],b[1])]
    total = sum(delta)
    if len(delta) != 8 or min(delta) < 0 or total <= 0:
        raise ValueError("inconsistent CPU counters")
    busy = sum(delta[k] for k in (0,1,2,5,6))
    return dict(seconds=elapsed, minAvailableMiB=min(a[2],b[2]),
                stealPct=100*delta[7]/total, busyPct=100*busy/total,
                ioWaitPct=100*delta[4]/total)


def pressure(values):
    if not values or any(type(x) not in (int,float) or not math.isfinite(x)
                         or not 0 <= x <= 100 for x in values):
        raise ValueError("invalid host steal")
    reasons = []
    if max(values) > MAX_STEAL:
        reasons.append("steal")
    if max(values)-min(values) > MAX_SPREAD:
        reasons.append("spread")
    return reasons


def before(samples):
    if len(samples) != WINDOWS + 1:
        raise ValueError("incomplete preflight")
    rows = [interval(a,b) for a,b in zip(samples,samples[1:])]
    reasons = pressure([x["stealPct"] for x in rows])
    if min(x["minAvailableMiB"] for x in rows) <= FLOOR_MIB:
        reasons.append("memory")
    if max(x["busyPct"] for x in rows) > MAX_BUSY:
        reasons.append("busy")
    if max(x["ioWaitPct"] for x in rows) > MAX_IOWAIT:
        reasons.append("iowait")
    return dict(mode="before", reasons=reasons, intervals=rows)


def after(record):
    # Accept a single short trace, one pair, or the complete two-pair route.
    # This gate checks only pressure; the flight reader separately checks identity.
    trials = record["trials"]
    if not isinstance(trials,list) or len(trials) not in (1,2,4):
        raise ValueError("unexpected trial count")
    vals = [t["hostStealPct"] for t in trials]
    return dict(mode="after", reasons=pressure(vals), hostStealPct=vals)


def self_test():
    if not __debug__:
        raise ValueError("enable assertions for tests")
    def synth(steal=(1,2,1),busy=8,io=0,ram=5000):
        data = [(0,[0]*8,ram)]
        for i,p in enumerate(steal):
            delta = [busy,0,0,100-busy-io-p,io,0,0,p]
            data.append((SECONDS*(i+1),[x+y for x,y in zip(data[-1][1],delta)],ram))
        return data

    assert not before(synth())["reasons"]
    assert not before(synth((2,5,2),20,5,3601))["reasons"]
    assert before(synth(ram=3600))["reasons"] == ["memory"]
    assert before(synth((7,7,7)))["reasons"] == ["steal"]
    assert before(synth((1,5,1)))["reasons"] == ["spread"]
    assert before(synth(busy=21))["reasons"] == ["busy"]
    assert before(synth(io=6))["reasons"] == ["iowait"]
    assert not after({"trials":[{"hostStealPct":2},{"hostStealPct":5}]})["reasons"]
    assert after({"trials":[{"hostStealPct":30},{"hostStealPct":40}]})["reasons"] == ["steal","spread"]
    for invalid in (lambda:before(synth()[:2]), lambda:before(synth((1,-1,1))),
                    lambda:interval((0,[0]*8,5000),(8,[1]*8,5000)),
                    lambda:pressure([None]),lambda:pressure([True]),lambda:pressure([float("nan")]),
                    lambda:after({"trials":[]})):
        try:
            invalid()
        except ValueError:
            continue
        raise AssertionError("invalid input accepted")
    return dict(mode="self-test",reasons=[])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--before",action="store_true",help="read three 5-second windows")
    group.add_argument("--after",type=Path,help="read recorded aggregate host steal")
    group.add_argument("--self-test",action="store_true",help="synthetic inputs only")
    args = parser.parse_args()
    try:
        if args.self_test:
            result = self_test()
        elif args.after:
            result = after(json.loads(args.after.read_text()))
        else:
            samples = [snapshot()]
            for _ in range(WINDOWS):
                time.sleep(SECONDS)
                samples.append(snapshot())
            result = before(samples)
    except (OSError,KeyError,IndexError,TypeError,ValueError,OverflowError):
        result = dict(mode="invalid",reasons=["unavailable or invalid counters"])
    result["admit"] = not result["reasons"]
    print(json.dumps(result,sort_keys=True,allow_nan=False))
    return 0 if result["admit"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
