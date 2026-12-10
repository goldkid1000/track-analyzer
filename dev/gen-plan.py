#!/usr/bin/env python3
"""Generate the PLANS and BREAK_PLANS data blocks in js/plan.js from
dev/plan-spec.json and the real cards in index.html.

- Each Weekly Plan spec ref is a card TITLE; it is resolved to the
  card's real id inside the same (event, level) panel. A title that
  does not match, or matches more than one card in that panel, stops
  the run with an error — except that when a title matches several
  cards, the one that is not a coach card wins (Coach Willy's cards
  repeat titles across panels, e.g. Romanian Deadlift in Sprints D3,
  and the Weekly Plan always means the card already in the app).
  A Weekly Plan ref may also be a {"cardId": "..."} dict, resolved
  directly by id — that is how Coach Willy's Lift 1 / Lift 2 days
  name their 14 cards, because titles repeat within a panel (e.g.
  Romanian Deadlift is both cell 1 and cell 15) and a title lookup
  would pick the wrong card. Coach strength days carry up to 14 refs;
  every other day carries 1-2.
- Each Break Plan spec ref is a card ID; it is resolved directly, so
  the same title in two panels is never ambiguous.
- Sets/rest wording is copied verbatim from the card (never retyped),
  and the run asserts every copied string appears in index.html.
- No video URL or number is invented: the data holds only card ids,
  titles and the card's own sets/rest lines. The run fails if any
  'youtube' or 'http' string would land in the data.

Usage: python3 dev/gen-plan.py   (run from the app folder)
Re-run after adding cards; do not hand-edit the data blocks in plan.js.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
START = "/* __PLAN_DATA_START__ */"
END = "/* __PLAN_DATA_END__ */"
BSTART = "/* __BREAK_PLAN_DATA_START__ */"
BEND = "/* __BREAK_PLAN_DATA_END__ */"


def fail(msg):
    print("gen-plan: FAIL —", msg, file=sys.stderr)
    sys.exit(1)


def main():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    spec = json.loads((ROOT / "dev" / "plan-spec.json").read_text(encoding="utf-8"))

    # Index every card by id, and by (view, level, title) for the
    # Weekly Plan title lookups.
    by_id = {}
    by_title = {}
    for m in re.finditer(
        r'<article id="(card-[^"]+)" class="panel (workout-card[^"]*)"[^>]*>(.*?)</article>',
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
        if cid in by_id:
            fail(f"duplicate card id: {cid}")
        card = {
            "cardId": cid,
            "view": view,
            "level": level,
            "kind": "lift" if "lift-card" in cls else "workout",
            "title": title,
            "setsLabel": sm.group(1),
            "sets": re.sub(r"<[^>]+>", "", sm.group(2)).strip(),
            "rest": re.sub(r"<[^>]+>", "", rm.group(1)).strip(),
        }
        by_id[cid] = card
        by_title.setdefault((view, level, title), []).append(card)

    def resolve_title(event, level, title):
        matches = by_title.get((event, level, title)) or []
        if not matches:
            fail(f"no card titled {title!r} in {event}/{level}")
        if len(matches) == 1:
            return matches[0]
        plain = [c for c in matches if "-coach-" not in c["cardId"]]
        if len(plain) == 1:
            return plain[0]
        fail(f"title {title!r} in {event}/{level} matches {len(matches)} cards: "
             + ", ".join(c["cardId"] for c in matches))

    def check_verbatim(card):
        for s in (card["title"], card["sets"], card["rest"]):
            if s not in html:
                fail(f"verbatim check failed for {card['cardId']}: {s[:60]!r}")

    def build_week(week, where, resolve):
        if not week or len(week) != 7:
            fail(f"spec {where} must have exactly 7 days")
        out_days = []
        for day in week:
            dtype = day.get("type")
            if dtype == "rest":
                if "refs" in day:
                    fail(f"rest day in {where} must not carry refs")
                out = {"type": "rest"}
                if day.get("focus"):
                    out["focus"] = day["focus"]
                out_days.append(out)
                continue
            if dtype not in ("key", "strength", "easy"):
                fail(f"bad day type {dtype!r} in {where}")
            refs = day.get("refs") or []
            # Coach strength days carry the whole Lift 1 / Lift 2
            # session (14 cards). A combined strength day — a lift
            # day whose focus says "then" (v3.65.0 Fridays: 2 lifts,
            # then 1 short workout) — carries 3 refs. Every other
            # day carries 1-2 refs.
            if (day.get("focus") or "").startswith("Strength day — Coach Willy"):
                max_refs = 14
            elif day.get("type") == "strength" and "then" in (day.get("focus") or ""):
                max_refs = 3
            else:
                max_refs = 2
            if not 1 <= len(refs) <= max_refs:
                fail(f"day in {where} must have 1-{max_refs} refs, got {len(refs)}")
            if not day.get("focus"):
                fail(f"day in {where} is missing its focus line")
            out_refs = []
            for ref in refs:
                card = resolve(ref)
                check_verbatim(card)
                out_refs.append(card)
            out_days.append({"type": dtype, "focus": day["focus"], "refs": out_refs})
        return out_days

    plans = {}
    used = set()
    total_refs = 0
    for event in ["sprints", "distance", "throws", "jumps", "hurdles"]:
        if event not in spec:
            fail(f"spec is missing event {event}")
        plans[event] = {}
        for level in ["hs", "d1", "d2", "d3"]:
            week = spec[event].get(level)

            def resolve_title_here(ref, event=event, level=level):
                # A {"cardId": ...} dict names the card directly
                # (Coach Willy days); a plain string is a title
                # looked up in this panel.
                if isinstance(ref, dict) and ref.get("cardId"):
                    cid = ref["cardId"]
                    if cid not in by_id:
                        fail(f"no card with id {cid!r} in {event}/{level}")
                    card = by_id[cid]
                    if card["view"] != event or card["level"] != level:
                        fail(f"card {cid} is not in {event}/{level}")
                    return card
                return resolve_title(event, level, ref)

            out_days = build_week(week, f"{event}/{level}", resolve_title_here)
            for d in out_days:
                for r in d.get("refs", []):
                    used.add(r["cardId"])
                    total_refs += 1
            plans[event][level] = out_days

    # Break plan: 4 weeks x 7 days, refs by card id.
    brk = spec.get("break") or {}
    meta = brk.get("meta") or []
    weeks = brk.get("weeks") or {}
    if [m.get("week") for m in meta] != [1, 2, 3, 4]:
        fail("break meta must list weeks 1-4 in order")
    if sorted(weeks) != ["w1", "w2", "w3", "w4"]:
        fail("break weeks must be exactly w1-w4")
    break_plans = {}
    break_refs = 0
    for w in ["w1", "w2", "w3", "w4"]:
        def resolve_id(ref, where=w):
            cid = ref.get("cardId") if isinstance(ref, dict) else ref
            if cid not in by_id:
                fail(f"no card with id {cid!r} in break {where}")
            return by_id[cid]

        out_days = build_week(weeks[w], f"break/{w}", resolve_id)
        for d in out_days:
            for r in d.get("refs", []):
                used.add(r["cardId"])
                break_refs += 1
        break_plans[w] = out_days
    break_data = {"meta": meta, "weeks": break_plans}

    data = "var PLANS = " + json.dumps(plans, ensure_ascii=False, indent=1) + ";"
    bdata = ("var BREAK_PLANS = "
             + json.dumps(break_data, ensure_ascii=False, indent=1) + ";")
    if "youtube" in data.lower() or "http" in data.lower():
        fail("PLANS data block must not contain video URLs or links")
    if "youtube" in bdata.lower() or "http" in bdata.lower():
        fail("BREAK_PLANS data block must not contain video URLs or links")
    plan_js = (ROOT / "js" / "plan.js").read_text(encoding="utf-8")
    if START not in plan_js or END not in plan_js:
        fail("plan.js is missing its PLANS data markers")
    if BSTART not in plan_js or BEND not in plan_js:
        fail("plan.js is missing its BREAK_PLANS data markers")
    before, rest = plan_js.split(START, 1)
    _, after = rest.split(END, 1)
    plan_js = before + START + "\n" + data + "\n" + END + after
    before, rest = plan_js.split(BSTART, 1)
    _, after = rest.split(BEND, 1)
    plan_js = before + BSTART + "\n" + bdata + "\n" + BEND + after
    (ROOT / "js" / "plan.js").write_text(plan_js, encoding="utf-8")

    unused = [c for c in by_id if c not in used]
    print(f"gen-plan: {len(plans)} events x 4 levels, {total_refs} refs, "
          f"break 4 weeks, {break_refs} refs, "
          f"{len(by_id)} cards indexed, {len(unused)} cards not used by any week")
    for cid in sorted(unused):
        c = by_id[cid]
        print(f"  unused: {c['view']}/{c['level']} — {c['title']}")


if __name__ == "__main__":
    main()
