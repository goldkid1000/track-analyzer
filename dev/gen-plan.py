#!/usr/bin/env python3
"""Generate the PLANS data block in js/plan.js from dev/plan-spec.json
and the real cards in index.html.

- Each spec ref is a card TITLE; it is resolved to the card's real id
  inside the same (event, level) panel. A title that does not match, or
  matches more than one card in that panel, stops the run with an error.
- Sets/rest wording is copied verbatim from the card (never retyped),
  and the run asserts every copied string appears in index.html.
- No video URL or number is invented: the data holds only card ids,
  titles and the card's own sets/rest lines. The run fails if any
  'youtube' or 'http' string would land in the data.

Usage: python3 dev/gen-plan.py   (run from the app folder)
Re-run after adding cards; do not hand-edit the data block in plan.js.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
START = "/* __PLAN_DATA_START__ */"
END = "/* __PLAN_DATA_END__ */"


def fail(msg):
    print("gen-plan: FAIL —", msg, file=sys.stderr)
    sys.exit(1)


def main():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    spec = json.loads((ROOT / "dev" / "plan-spec.json").read_text(encoding="utf-8"))

    # Index every card by (view, level, title).
    cards = {}
    for m in re.finditer(
        r'<article id="(card-[^"]+)" class="panel (workout-card[^"]*)">(.*?)</article>',
        html, re.S,
    ):
        cid, cls, body = m.group(1), m.group(2), m.group(3)
        view, level = cid.split("-")[1], cid.split("-")[2]
        tm = re.search(r"<h3>(.*?)</h3>", body, re.S)
        title = re.sub(r"<[^>]+>", "", tm.group(1)).strip() if tm else ""
        sm = re.search(
            r'<p class="workout-sets"><strong>(Sets / (?:distance|reps):)</strong> (.*?)</p>',
            body, re.S)
        rm = re.search(r'<p class="workout-rest"><strong>Rest:</strong> (.*?)</p>', body, re.S)
        if not title or not sm or not rm:
            fail(f"card {cid} is missing a title, sets or rest line")
        key = (view, level, title)
        if key in cards:
            fail(f"duplicate title in one panel: {key}")
        cards[key] = {
            "cardId": cid,
            "view": view,
            "level": level,
            "kind": "lift" if "lift-card" in cls else "workout",
            "title": title,
            "setsLabel": sm.group(1),
            "sets": re.sub(r"<[^>]+>", "", sm.group(2)).strip(),
            "rest": re.sub(r"<[^>]+>", "", rm.group(1)).strip(),
        }

    plans = {}
    used = set()
    total_refs = 0
    for event in ["sprints", "distance", "throws", "jumps", "hurdles"]:
        if event not in spec:
            fail(f"spec is missing event {event}")
        plans[event] = {}
        for level in ["hs", "d1", "d2", "d3"]:
            week = spec[event].get(level)
            if not week or len(week) != 7:
                fail(f"spec {event}/{level} must have exactly 7 days")
            out_days = []
            for day in week:
                dtype = day.get("type")
                if dtype == "rest":
                    if "refs" in day:
                        fail(f"rest day in {event}/{level} must not carry refs")
                    out_days.append({"type": "rest"})
                    continue
                if dtype not in ("key", "strength", "easy"):
                    fail(f"bad day type {dtype!r} in {event}/{level}")
                refs = day.get("refs") or []
                if not 1 <= len(refs) <= 2:
                    fail(f"day in {event}/{level} must have 1-2 refs, got {len(refs)}")
                if not day.get("focus"):
                    fail(f"day in {event}/{level} is missing its focus line")
                out_refs = []
                for title in refs:
                    key = (event, level, title)
                    if key not in cards:
                        fail(f"no card titled {title!r} in {event}/{level}")
                    card = cards[key]
                    for s in (card["title"], card["sets"], card["rest"]):
                        if s not in html:
                            fail(f"verbatim check failed for {card['cardId']}: {s[:60]!r}")
                    used.add(key)
                    out_refs.append(card)
                    total_refs += 1
                out_days.append({"type": dtype, "focus": day["focus"], "refs": out_refs})
            plans[event][level] = out_days

    data = "var PLANS = " + json.dumps(plans, ensure_ascii=False, indent=1) + ";"
    if "youtube" in data.lower() or "http" in data.lower():
        fail("data block must not contain video URLs or links")
    plan_js = (ROOT / "js" / "plan.js").read_text(encoding="utf-8")
    if START not in plan_js or END not in plan_js:
        fail("plan.js is missing its data markers")
    before, rest = plan_js.split(START, 1)
    _, after = rest.split(END, 1)
    (ROOT / "js" / "plan.js").write_text(
        before + START + "\n" + data + "\n" + END + after, encoding="utf-8")

    unused = [k for k in cards if k not in used]
    print(f"gen-plan: {len(plans)} events x 4 levels, {total_refs} refs, "
          f"{len(cards)} cards indexed, {len(unused)} cards not used by any week")
    for k in sorted(unused):
        print(f"  unused: {k[0]}/{k[1]} — {k[2]}")


if __name__ == "__main__":
    main()
