#!/usr/bin/env python3
"""Build the static JSON for the page from the Wikidata query service.

Usage: python tools/build_data.py            (next year, plus the year before and after)
       python tools/build_data.py 2027       (centre on a chosen year)

Needs only the Python standard library.
"""
import datetime
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ENDPOINT = "https://query.wikidata.org/sparql"
AGENT = "public-domain-day-builder/1.0"
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")

TERMS = [50, 60, 70, 80]      # years after death
MIN_LINKS_PEOPLE = 6          # Wikipedia language editions and sister projects
MIN_LINKS_WORKS = 5
MIN_LINKS_RECORDINGS = 1

# Occupation items (P106) behind each filter on the page.
OCCUPATIONS = {
    "writer": "Q36180 Q49757 Q6625963 Q214917 Q482980 Q4853732 Q11774202 Q333634 Q822146 "
              "Q15949613 Q18844224 Q12144794 Q28389",
    "composer": "Q36834 Q753110 Q1415090",
    "artist": "Q1028181 Q1281618 Q644687 Q11569986 Q715301",
    "film": "Q2526255 Q3282637 Q28389",
    "photographer": "Q33231",
}

# Work types (P31) for the United States list.
WORK_TYPES = {
    "film": "Q11424 Q24862 Q226730 Q202866 Q17517379 Q506240",
    "writing": "Q7725634 Q47461344 Q571 Q8261 Q25379 Q49084 Q5185279 Q1004 Q149537",
    "music": "Q2188189 Q105543609 Q7366 Q1344 Q58483083 Q2743 Q207628",
}
RECORDING_TYPES = "Q134556 Q482994 Q3302947 Q7302866 Q55850593"


def sparql(query):
    data = urllib.parse.urlencode({"query": query}).encode()
    for attempt in range(6):
        req = urllib.request.Request(ENDPOINT, data=data, headers={
            "User-Agent": AGENT, "Accept": "application/sparql-results+json"})
        try:
            with urllib.request.urlopen(req, timeout=90) as res:
                rows = json.load(res)["results"]["bindings"]
            time.sleep(1)
            return [{k: v["value"] for k, v in row.items()} for row in rows]
        except urllib.error.HTTPError as err:
            wait = int(err.headers.get("Retry-After") or 0) or 10 * (attempt + 1)
            print(f"  HTTP {err.code}, waiting {wait}s", file=sys.stderr)
        except (urllib.error.URLError, TimeoutError, ConnectionError, ValueError) as err:
            wait = 10 * (attempt + 1)
            print(f"  {err}, waiting {wait}s", file=sys.stderr)
        time.sleep(wait)
    raise SystemExit("Wikidata query failed six times. Nothing was overwritten for this step.")


def qid(uri):
    return uri.rsplit("/", 1)[-1]


def values(ids):
    return " ".join("wd:" + i for i in ids)


def batches(items, size=150):
    for i in range(0, len(items), size):
        yield items[i:i + size]


def year_range(var, year):
    return (f'hint:Prior hint:rangeSafe true. FILTER({var} >= "{year}-01-01T00:00:00Z"^^xsd:dateTime '
            f'&& {var} < "{year + 1}-01-01T00:00:00Z"^^xsd:dateTime)')


def labels_and_links(ids):
    """English (or fallback) name, short description and best Wikipedia article."""
    out = {i: {} for i in ids}
    for batch in batches(ids):
        for r in sparql(f"""SELECT ?x ?xLabel ?xDescription WHERE {{
              VALUES ?x {{ {values(batch)} }}
              SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en,mul,fr,de,es,it,ru,pt,pl,nl,sv,zh,ja". }} }}"""):
            e = out[qid(r["x"])]
            label = r.get("xLabel", "")
            if label and label != qid(r["x"]):
                e["name"] = label
            if r.get("xDescription"):
                e["desc"] = r["xDescription"]
        found = {}
        for r in sparql(f"""SELECT ?x ?article ?lang WHERE {{
              VALUES ?x {{ {values(batch)} }}
              VALUES ?site {{ <https://en.wikipedia.org/> <https://fr.wikipedia.org/> <https://de.wikipedia.org/>
                <https://es.wikipedia.org/> <https://it.wikipedia.org/> <https://ru.wikipedia.org/>
                <https://pt.wikipedia.org/> <https://pl.wikipedia.org/> <https://nl.wikipedia.org/>
                <https://sv.wikipedia.org/> <https://zh.wikipedia.org/> <https://ja.wikipedia.org/> }}
              ?article schema:about ?x; schema:isPartOf ?site; schema:inLanguage ?lang. }}"""):
            found.setdefault(qid(r["x"]), {})[r["lang"]] = r["article"]
        order = "en fr de es it ru pt pl nl sv zh ja".split()
        for i, arts in found.items():
            for lang in order:
                if lang in arts:
                    out[i]["wp"] = arts[lang]
                    break
    return out


def people_who_died(year):
    occ_to_cat = {}
    for cat, ids in OCCUPATIONS.items():
        for i in ids.split():
            occ_to_cat.setdefault(i, set()).add(cat)
    rows = sparql(f"""SELECT ?p ?links ?o ?d WHERE {{
          ?p wdt:P570 ?d. {year_range('?d', year)}
          ?p wikibase:sitelinks ?links. FILTER(?links >= {MIN_LINKS_PEOPLE})
          ?p wdt:P31 wd:Q5; wdt:P106 ?o.
          VALUES ?o {{ {values(occ_to_cat)} }} }}""")
    people = {}
    for r in rows:
        e = people.setdefault(qid(r["p"]), {"links": int(r["links"]), "cats": set()})
        e["cats"] |= occ_to_cat[qid(r["o"])]
    ids = sorted(people)

    born, citizen = {}, {}
    for batch in batches(ids):
        for r in sparql(f"""SELECT ?p ?b WHERE {{ VALUES ?p {{ {values(batch)} }} ?p wdt:P569 ?b. }}"""):
            y = r["b"].split("-")[0]
            if y.isdigit():
                born.setdefault(qid(r["p"]), int(y))
        for r in sparql(f"""SELECT ?p ?c ?gone WHERE {{ VALUES ?p {{ {values(batch)} }} ?p wdt:P27 ?c.
              BIND(EXISTS {{ ?c wdt:P576 ?end }} AS ?gone) }}"""):
            citizen.setdefault(qid(r["p"]), {})[qid(r["c"])] = r["gone"] == "true"

    countries = sorted({c for m in citizen.values() for c in m})
    country_names = {i: v.get("name", i) for i, v in labels_and_links(countries).items()}
    info = labels_and_links(ids)

    out = []
    for i in ids:
        if "name" not in info[i]:
            continue
        # States that still exist come first, then by item number, so the order is stable.
        cs = sorted(citizen.get(i, {}), key=lambda c: (citizen[i][c], int(c[1:])))
        rec = {"id": i, "name": info[i]["name"], "links": people[i]["links"],
               "cats": sorted(people[i]["cats"]),
               "countries": [country_names[c] for c in cs], "died": year}
        if i in born:
            rec["born"] = born[i]
        for k in ("desc", "wp"):
            if k in info[i]:
                rec[k] = info[i][k]
        out.append(rec)
    out.sort(key=lambda r: (-r["links"], r["name"]))
    return out


def works_published(year, types, min_links):
    type_to_cat = {i: cat for cat, ids in types.items() for i in ids.split()}
    rows = sparql(f"""SELECT ?w ?links ?t WHERE {{
          ?w wdt:P577 ?d. {year_range('?d', year)}
          ?w wikibase:sitelinks ?links. FILTER(?links >= {min_links})
          ?w wdt:P31 ?t. VALUES ?t {{ {values(type_to_cat)} }} }}""")
    works = {}
    for r in rows:
        works.setdefault(qid(r["w"]), {"links": int(r["links"]), "cat": type_to_cat[qid(r["t"])]})
    # Drop anything that also has an earlier publication date (a reissue or later edition).
    for batch in batches(sorted(works)):
        for r in sparql(f"""SELECT DISTINCT ?w WHERE {{ VALUES ?w {{ {values(batch)} }}
              {{ ?w wdt:P577 ?d }} UNION {{ ?w wdt:P571 ?d }} UNION {{ ?w wdt:P1191 ?d }}
              FILTER(?d < "{year}-01-01T00:00:00Z"^^xsd:dateTime) }}"""):
            works.pop(qid(r["w"]), None)
    ids = sorted(works)
    makers = {}
    for batch in batches(ids):
        for r in sparql(f"""SELECT ?w ?prop ?m WHERE {{ VALUES ?w {{ {values(batch)} }}
              VALUES ?prop {{ wdt:P57 wdt:P50 wdt:P86 wdt:P175 }} ?w ?prop ?m. FILTER(isIRI(?m)) }}"""):
            makers.setdefault(qid(r["w"]), {}).setdefault(qid(r["prop"]), set()).add(qid(r["m"]))
    maker_ids = sorted({m for p in makers.values() for s in p.values() for m in s if m.startswith("Q")})
    maker_info = labels_and_links(maker_ids)
    info = labels_and_links(ids)

    out = []
    for i in ids:
        if "name" not in info[i]:
            continue
        cat = works[i]["cat"]
        order = {"film": ["P57"], "writing": ["P50"], "music": ["P86", "P50"],
                 "recording": ["P175", "P86"]}[cat]
        by = []
        for prop in order:
            found = sorted(makers.get(i, {}).get(prop, ()), key=lambda q: int(q[1:]) if q[1:].isdigit() else 0)
            by = [maker_info[m]["name"] for m in found if m in maker_info and "name" in maker_info[m]]
            if by:
                break
        rec = {"id": i, "name": info[i]["name"], "links": works[i]["links"], "cat": cat,
               "published": year, "by": by[:3]}
        for k in ("desc", "wp"):
            if k in info[i]:
                rec[k] = info[i][k]
        out.append(rec)
    out.sort(key=lambda r: (-r["links"], r["name"]))
    return out


def write(name, obj):
    path = os.path.join(DATA, name)
    with open(path + ".tmp", "w", encoding="utf-8", newline="\n") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    os.replace(path + ".tmp", path)


def main():
    centre = int(sys.argv[1]) if len(sys.argv) > 1 else datetime.date.today().year + 1
    years = [centre - 1, centre, centre + 1]
    os.makedirs(DATA, exist_ok=True)
    cache = {}
    counts = {}
    for year in years:
        entry = {"year": year, "people": {}}
        for term in TERMS:
            died = year - term - 1
            if died not in cache:
                print(f"people who died in {died}", flush=True)
                cache[died] = people_who_died(died)
                if len(cache[died]) < 50:
                    raise SystemExit(f"Only {len(cache[died])} people for {died}. Something is wrong; stopping.")
            entry["people"][str(term)] = cache[died]
        print(f"works published in {year - 96}", flush=True)
        entry["works"] = works_published(year - 96, WORK_TYPES, MIN_LINKS_WORKS)
        print(f"sound recordings published in {year - 101}", flush=True)
        entry["recordings"] = works_published(year - 101, {"recording": RECORDING_TYPES}, MIN_LINKS_RECORDINGS)
        write(f"{year}.json", entry)
        counts[str(year)] = {**{k: len(v) for k, v in entry["people"].items()},
                             "works": len(entry["works"]), "recordings": len(entry["recordings"])}
        print(year, counts[str(year)], flush=True)
    write("index.json", {"years": years, "default": centre,
                         "built": datetime.date.today().isoformat(), "counts": counts})
    for f in os.listdir(DATA):
        if f.endswith(".json") and f[:-5].isdigit() and int(f[:-5]) not in years:
            os.remove(os.path.join(DATA, f))


if __name__ == "__main__":
    main()
