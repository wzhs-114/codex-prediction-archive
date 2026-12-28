# Does resuming a conversation trigger a new Composer Prediction? Observations from 832 prediction events

[Community post](https://community.openai.com/t/one-codex-turn-two-prediction-events-39-hours-apart-what-s-going-on/1450400) · [11 recent resumes](data/resume-observations.csv) · [30 resumes with input counts](data/context-size-comparison.csv) · [Recalculate the tables](#recalculate-the-tables)

**A completed turn can produce a second prediction-related log entry before the user sends another message.** In two cases, a separate sampling request appeared shortly beforehand. The logs lack a shared request ID, so whether the model generated a new suggestion remains open.

## What happened in the 39-hour case?

I reopened a conversation and saw a suggestion before I had sent anything. Was the desktop app showing me a cached result, or had it asked for another prediction?

The desktop logs contained two `cumberbatch_safety_decision` entries with `suppressed=false` and matching `sourceThreadId` and `sourceTurnId`. They were **39 h 28 min 43.593 s apart**. We found no intervening `turn/start` for that thread. I call each such safety-check entry a *prediction event*. It identifies a source turn. It cannot tell us whether the texts were identical, whether either suggestion was accepted, or how often inference ran.

| Time from successful resume | Observation in sample A10 |
|---:|---|
| 0.000 s | The desktop app restored the thread with its last turn completed. |
| 2.267 s | The main session reported no active turn. |
| 3.218 s | A separate temporary instance received an input task. |
| 3.851 s | That instance entered the `/responses` sampling flow with `websocket.warmup=false`. |
| 11.888 s | The temporary instance received a shutdown request. |
| **11.890 s** | The desktop app logged another prediction event for the old turn. |
| 11.943 s | The local archive saved its first prediction for that turn. |
| **36.115 s** | The main session received my next input request. |

The event preceded my next input by **24.225 seconds**. The archive recorded its first capture 53 ms after the second desktop event. Relying on the archive alone would have missed the earlier event.

## Scope and method

One user on one Windows machine, December 24, 2026 at 00:00 through December 29 at 01:10 (UTC+8). These were natural observations with a local prediction display and history tool in use. The tool captures existing suggestions without requesting predictions. There was no parallel run on an unmodified client. Exact app builds across the observation period were not verified.

I noticed the timing, asked whether the same thing happened on other resumes, and asked to compare the cases with no event. Codex assisted with matching local event metadata, grouping samples, checking calculations and preparing this report. The analysis did not compare message or prediction text.

### Starting with events

The desktop logs contained **832 events for 820 distinct thread/turn pairs**. Of these turns, 808 appeared once and 12 appeared twice. Those 12 turns were spread across eight conversations.

- Each pair spanned two different desktop app instances. We found no intervening `turn/start` in the corresponding thread.
- Each second event arrived roughly 8–16 seconds after the completed turn was restored.
- Gaps between events ranged from 3 min 54 s to 61 h 32 min. An instance change alone does not establish why the app restarted or why the event recurred.

### Starting with conversation entries

Both desktop and lower-level request logs were available from December 28 at 08:54 through December 29 at 01:10 (UTC+8). We excluded newly created conversations, immediate sends and observations shorter than 10 seconds. We observed each entry until the next input, departure or other interrupting action, capped at 40 seconds.

| Entry type across 16 conversations | Entries | Matching events during continuous observation |
|---|---:|---:|
| Returned to an already loaded conversation | 19 | 0 |
| Resumed a visible conversation with its last turn completed | 11 | 2 |

[Table A](data/resume-observations.csv) contains the 11 resumes. In A07 and A10, a temporary instance entered a non-warmup sampling flow. Its shutdown request preceded the event by about 1–2 ms. In the other nine, we found no comparable temporary sampling request in the first 10 seconds and no matching prediction event within three minutes. Missing events cannot rule out an attempted request.

A07 offers a within-turn comparison. Two earlier returns to that same turn in the original app instance yielded no observed event. After the instance changed, the turn produced another event 7.976 seconds after resume. Elapsed time changed too, so this comparison cannot isolate the effect of restarting.

### Comparing similar histories over five days

We separately identified 110 visible resumes with a completed last turn, successful resume within 10 seconds of activation and at least 10 seconds of continuous observation. For 78, the timestamp encoded in the old turn ID was less than five seconds from the preceding turn-start request for that thread. We used this subset to compare prior histories.

Here we checked for events with the same source thread and turn in a **fixed 20-second window** after resume, including events that arrived after switching away.

| Prior event for this turn in available logs | Resumes | Matching events within 20 s |
|---|---:|---:|
| None found | 31 | 0 |
| Found, same desktop app instance | 14 | 0 |
| Found, different desktop app instance | 33 | 9 |

The 9 matches and the 12 repeated turns above overlap. The first analysis looked backward from events. This one looked forward from eligible resumes. Do not add the counts.

## Does input size matter?

For 30 of those 33 cross-instance resumes, we could recover the input token count of the **last main model request with recorded usage in the original turn**. The 30 observations in [Table B](data/context-size-comparison.csv) came from 14 conversations. The original requests were labeled GPT-6.3 Astra. Their input sizes are a proxy for prior context size. The prediction request's own token count and KV cache usage are unknown.

| Prior input tokens | Events / resumes within 20 s | Observed share | Restricting to at least 20 s of continuous observation |
|---|---:|---:|---:|
| Below 150,000 | 8 / 15 | 53.3% | 6 / 12 |
| 150,000 or more | 1 / 15 | 6.7% | 1 / 11 |

**We chose the split after looking at the data.** Repeated observations from the same conversation are correlated. The proportions describe this sample only. B17 had 231,402 input tokens (89.6% of its recorded window) and another event. B22 had only 33,256 and none in the window. The data do not establish a hard token limit.

B27 illustrates why the window matters. Continuous observation ended at 12.261 s, but the event arrived at 13.086 s. It counts in the fixed-window analysis and drops out of the restricted sample.

## Recalculate the tables

The CSVs contain only the two specified subsets. The 832-event total and the earlier screening counts are aggregate observations. Reconstructing them would require the underlying logs, which are excluded for privacy.

- `sample_id` identifies a resume within a table. `conversation` is a shared anonymous label. A03, A07 and A10 also appear as B28, B29 and B30 respectively. Use `also_in_b` to avoid double counting.
- `observed_s` is uninterrupted observation time, capped at 40 s. Table A records `event_during_observation_s` before departure. Table B records `event_delay_s` within 20 seconds even after departure. Both are in seconds since successful resume. A blank event field means no match in that table's observation window.
- `prior_input_tokens` is blank when comparable usage is missing. A01 and A02 lacked corresponding local turn records. A05 lacked comparable usage after compaction. Table A also gives the original turn number when available. Table B includes the original context window in tokens.

Run this Python 3 snippet from `docs/research/`. It uses only the standard library.

```python
import csv
from pathlib import Path

def read_rows(name):
    with (Path("data") / name).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))

a = read_rows("resume-observations.csv")
b = read_rows("context-size-comparison.csv")
print("Recent events / resumes:", sum(bool(r["event_during_observation_s"]) for r in a), len(a))
print("B conversations:", len({r["conversation"] for r in b}))
for minimum in (0, 20):
    eligible = [r for r in b if float(r["observed_s"]) >= minimum]
    for label, lower in [("<150k", True), (">=150k", False)]:
        rows = [r for r in eligible if (int(r["prior_input_tokens"]) < 150000) == lower]
        hits = sum(bool(r["event_delay_s"]) for r in rows)
        print(f"Minimum {minimum}s, {label}: {hits}/{len(rows)}")
```

## What would help settle this?

A client may remember processing a prediction for a turn and reassess eligibility on resume in a new instance. Longer inputs could also change latency, cancellation or display behavior. Neither hypothesis explains every observation.

A useful follow-up would hold the completed turn, app build, account, model and idle interval constant, compare a warm return with a full app restart, and observe each for the same duration. Record UI visibility, prediction events and request timing separately. A documented correlation field linking a request to a source turn would help distinguish replay, recomputation and a request that produced no visible suggestion.
