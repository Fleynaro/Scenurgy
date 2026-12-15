# What coincides with the camera gaps?

Offline only, using the same four [recorded flights](../browser.json) and [same-leg split](../segments.json). No additional browser run, scheduler change or forced GPU flush.

## Recompute

After the AB and BA commands in the [parent README](../README.md), re-read the raw time series:

```sh
python3 "$d/segments.py" "$out/flight" > "$out/flight/segments.json"
python3 "$d/gaps/analyse.py" "$out/flight" > "$out/flight/details.json"
python3 "$d/gaps/analyse.py" "$out/flight" --compact > "$out/flight/attribution.json"
```

[Analysis](analyse.py) rejects missing ticks, unmatched summaries, incomplete or reordered legs and gaps that do not partition back to the original delta. The four-way ordinal comparison also requires the observed 15 updates on the second approach with no loader overlap on the inner 13. A different cadence is a different population; do not manufacture matched ordinals by dropping updates. [Recorded intersections](attribution.json) retain all four trials, not the excluded preflight.

## Slicing wall time, not estimating thread utilization

For each camera interval `[tick.at − tick.dt, tick.at]`, intersect absolute client times with:

1. `free`: before dispatch or after the first draw's successful fence poll until the next dispatch.
2. `centre`: dispatch through observed centre reply. `owners`: from there to the last observed crop reply. `delivery`: to full packet arrival. Sub-ms skew between observers is clamped at the packet, as in the original breakdown.
3. `stage`, `drain`, `warm`, `publish`: arrival through upload, first shader poll, fully prepared, lease swap.
4. `project`, `fence`: swap through first scene render submission marker and then first successful GPU-ready observation, **not** compositor presentation.

Separately intersect those *same intervals* with draw, poll, pump, spare and other in-callback work. `outside` is the residual outside these observed callbacks. It can include other JS, browser scheduling or graphics pressure. The labels are concurrent axes; never add a worker duration to its overlapping frame duration. No long-task observer, task-thread CPU or compositor clock was recorded. A preceding draw is not proof of a GPU stall.

For whole-gap distributions, `inside` means the interval is entirely inside dispatch → commit; `steady` means entirely in free flight with no request in flight, not an idle renderer. `transition` captures the rest, including crossings of phase boundaries into or out of loading and first-draw tails. `touchesLoad` also counts intervals just barely touching dispatch. Only `phaseMs` and `clientMs` split elapsed time; `dominant` puts each whole interval in the phase with the largest overlap. The compact report keeps route, guard and (0,0) results. Use the detailed report for the other three targets. Entries with zero measured duration are omitted from overlap maps.

## Same approach, same target

Destination (0,0), still displaying (−1,0). Each flight has 15 approach ticks. Ticks 2–14 have no new epoch under construction, staging, warming or first-draw tail. Ordinals are within this approach, not absolute frame IDs; intermediate camera coordinates were not logged. All times in ms. P95 = max at n=13.

| Run | Sum, 13 gaps | P50 | Max | Peak ordinal | Outside callbacks during peak | Draw during peak | Pump during peak |
|---|---:|---:|---:|---:|---:|---:|---:|
| A1 | 15438.2 | 1222.7 | 1705.4 | 11 | 1674.0 | 27.2 | 3.0 |
| B1 | 15439.9 | 1018.2 | 1925.1 | 4 | 1896.8 | 24.9 | 2.8 |
| B2 | 9243.5 | 672.6 | 1155.6 | 8 | 1137.5 | 12.1 | 5.9 |
| A2 | 13414.8 | 1011.0 | 1408.8 | 14 | 1394.0 | 14.1 | 0.0 |

These are also the longest camera gaps of each *entire* flight. In the first pair the sum increased by only 1.7 ms, but the worst gap increased by 219.7 ms. Its residual outside observed callbacks increased by 222.8 ms. The reverse pair shows the opposite direction, with different host contention. The four peaks are not even at the same ordinal within the leg.

## During pending requests and installation

Intervals fully inside dispatch → commit, n / P95 / max. Draw columns distinguish intervals by a positive measured overlap with `scene.render()` in the same gap; they do not imply that the whole gap was spent in `scene.render()`.

| Run | Target (0,0) | All targets | All, some draw | All, no draw |
|---|---:|---:|---:|---:|
| A1 | 195 / 30.8 / 1020.1 | 544 / 29.3 / 1020.1 | 8 / 1020.1 / 1020.1 | 536 / 24.0 / 163.1 |
| B1 | 94 / 43.6 / 672.8 | 324 / 41.7 / 672.8 | 8 / 672.8 / 672.8 | 316 / 22.6 / 170.9 |
| B2 | 62 / 30.7 / 423.8 | 241 / 30.7 / 472.3 | 8 / 472.3 / 472.3 | 233 / 23.0 / 112.0 |
| A2 | 176 / 31.5 / 747.4 | 499 / 31.5 / 747.4 | 8 / 747.4 / 747.4 | 491 / 26.1 / 174.2 |

The number of loading intervals containing any draw remains eight in every run; the number without drops by hundreds. In both pairs the worst loading intervals shrink and the no-draw P95 falls, while the combined loading P95 does not consistently improve. Even within the guard, the P95 witness is not tied to one operation: A1 owners, B1 warm, B2 owners + stage, A2 stage. The highest guarded gap always overlaps the *centre* before the first packet, not publication or warming.

**Conclusion:** the first pair's largest gap does not line up with packet processing or an instrumented blocking draw. This does not exonerate the change: different demand timing can indirectly change pressure, and the largest gaps occur outside the observed frame callbacks. Do not roll out on this evidence. First establish same-bundle A/A scatter on these legs. Then compare matching ABBA flights with identical additional passive long-task and renderer/process diagnostics if the noise floor permits.
