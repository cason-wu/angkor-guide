#!/usr/bin/env python3
"""Apply visitor-facing curation (tools/curation.json) to data.json.

The guide has two use modes: read the background before arriving, then
follow the spots on site. Curation supplies, per site, a 30-second brief,
must-see spot numbers, and per spot: plain title, where to stand, the
detail to find first, and a short story. Sites without curation get
derived defaults so the UI works everywhere.

Idempotent: safe to re-run. Also bumps the offline cache version in
precache.json and sw.js from a hash of the core files, so phones pick up
the new version while keeping already-downloaded images (sw.js migrates
the old cache on activate).
"""
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def text_of(html):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html or "")).strip()


META = re.compile(r"照片|圖\s*\d|來源|攝影|本文|這張|不將|不要把|不能.*證明|請勿|未涵蓋|對照")


def clean_short(html, limit=230):
    sentences = re.split(r"(?<=[。！？])", text_of(html))
    keep = [s for s in sentences if s.strip() and not META.search(s)]
    out = "".join(keep).strip() or text_of(html)
    return out[:limit]


def reorder_angkor_wat(site):
    spots = site["spots"]
    if len(spots) == 9 and "參道" in spots[0].get("h", ""):
        return
    assert len(spots) == 7, f"angkor-wat spots: {len(spots)}"
    churning, king, kuru, lanka, heaven, devata, bakan = spots

    def new_spot():
        return {"h": "", "html": "", "pv": "", "imgs": [site["hero"]],
                "loc": {"v": 0}, "stories": []}

    # Walking order: west causeway -> pond -> west/south/east galleries
    # (Kurukshetra, king, heaven/hell, churning) -> west-north Lanka ->
    # Devata along the gallery -> Bakan.
    site["spots"] = [new_spot(), new_spot(), kuru, king, heaven,
                     churning, lanka, devata, bakan]


def main():
    data = json.loads((ROOT / "data.json").read_text(encoding="utf-8"))
    curation = json.loads((ROOT / "tools/curation.json").read_text(encoding="utf-8"))
    times = json.loads((ROOT / "tools/times.json").read_text(encoding="utf-8"))
    gems = json.loads((ROOT / "tools/gems.json").read_text(encoding="utf-8"))
    _gm = ROOT / "tools/gemmap.json"
    gemmap = json.loads(_gm.read_text(encoding="utf-8")) if _gm.exists() else {}
    _sm = ROOT / "tools/storymap.json"
    storymap = json.loads(_sm.read_text(encoding="utf-8")) if _sm.exists() else {}
    _si = ROOT / "tools/spotimgs.json"
    spotimgs = json.loads(_si.read_text(encoding="utf-8")) if _si.exists() else {}
    newsites = json.loads((ROOT / "tools/newsites.json").read_text(encoding="utf-8"))
    # Append extra sites (city / Tonle Sap / Phnom Penh) once, idempotently.
    extra_slugs = []
    for slug, ns in newsites.items():
        extra_slugs.append(slug)
        if slug in {x["slug"] for x in data["sites"]}:
            continue
        hero = {"src": f"img/extra/{slug}.jpg", "th": f"img/t/extra/{slug}.jpg",
                "cap": ns["name"]}
        spots = []
        for sp in ns["spots"]:
            spots.append({"h": sp["title"], "html": f"<p>{sp['short']}</p>",
                          "pv": sp["find"], "imgs": [hero], "loc": {"v": 0},
                          "stories": [], "where": sp["where"], "find": sp["find"],
                          "short": sp["short"]})
        if slug == "phnom-penh-palace":
            spots[2]["imgs"] = [{"src": "img/extra/silver-pagoda-a2e03b.jpg",
                                 "th": "img/t/extra/silver-pagoda-cb8a7a.jpg", "cap": "銀閣寺"}]
        data["sites"].append({
            "slug": slug, "name": ns["name"], "sub": ns["brief"]["one"],
            "hook": ns["brief"]["one"], "region": "extra",
            "lat": ns["lat"], "lon": ns["lon"], "x": None, "y": None,
            "stay": ns["stay"], "hero": hero, "lead": ns["brief"]["one"],
            "spotIntro": "", "spots": spots, "story": [], "photos": [hero],
            "prac": {}, "views": [], "brief": ns["brief"], "must": ns["must"],
            "time": ns["time"]})
    if not any(r["id"] == "extra" for r in data["regions"]):
        data["regions"].append({"id": "extra", "name": "順遊", "slugs": extra_slugs})
    else:
        for r in data["regions"]:
            if r["id"] == "extra":
                r["slugs"] = extra_slugs
    by_slug = {s["slug"]: s for s in data["sites"]}

    reorder_angkor_wat(by_slug["angkor-wat"])

    for slug, cur in curation.items():
        site = by_slug[slug]
        assert len(cur["spots"]) == len(site["spots"]), (
            f"{slug}: curation {len(cur['spots'])} spots vs data {len(site['spots'])}")
        site["brief"] = cur["brief"]
        site["must"] = cur["must"]
        if cur.get("status"):
            site["status"] = cur["status"]
        for spot, c in zip(site["spots"], cur["spots"]):
            spot["h"] = c["title"]
            spot["where"] = c["where"]
            spot["find"] = c["find"]
            spot["short"] = c["short"]
            spot["pv"] = c["find"]

    illust = re.compile(r"故事插圖|故事圖|插圖|細密畫|古畫|平面圖")
    for site in data["sites"]:
        if site["slug"] in times:
            site["time"] = times[site["slug"]]
        if site["slug"] in gems:
            site["gems"] = gems[site["slug"]]
        sm = storymap.get(site["slug"]) or {}
        for spot in site["spots"]:
            spot.pop("storyIdx", None)
        for k, v in sm.items():
            if v is not None and 0 <= v < len(site["spots"]):
                site["spots"][v].setdefault("storyIdx", []).append(int(k))
        gm = gemmap.get(site["slug"]) or {}
        for spot in site["spots"]:
            spot.pop("gemIdx", None)
        for k, v in gm.items():
            if v is not None and 0 <= v < len(site["spots"]):
                site["spots"][v].setdefault("gemIdx", []).append(int(k))
        pool = spotimgs.get(site["slug"]) or []
        k = 0
        for spot in site["spots"]:
            if pool and not spot.get("imgs"):
                im = dict(pool[k % len(pool)]); k += 1
                im["alt"] = "照片：" + spot["h"]
                spot["imgs"] = [im]
        # On site, the real photo comes first; story illustrations after.
        for spot in site["spots"]:
            spot["imgs"] = sorted(spot.get("imgs") or [],
                                  key=lambda im: bool(illust.search(im.get("alt", ""))))
        hero = site.get("hero") or {}
        if illust.search(hero.get("alt", "")):
            real = [ph for ph in site.get("photos") or [] if not illust.search(ph.get("alt", ""))]
            if not real:
                real = [im for sp in site["spots"] for im in sp.get("imgs") or []
                        if not illust.search(im.get("alt", ""))]
            if real:
                site["hero"] = real[0]
        # Sites without a cover photo: use the first real photo we have.
        if not site.get("hero"):
            cand = [im for im in (site.get("photos") or []) +
                    [im for sp in site["spots"] for im in sp.get("imgs") or []]
                    if im.get("src") and im.get("th") and not illust.search(im.get("alt", ""))]
            if cand:
                site["hero"] = {k: cand[0][k] for k in ("src", "th", "alt") if k in cand[0]}
        if "brief" not in site:
            one = text_of(site.get("lead"))[:150] or site.get("hook") or site.get("sub") or ""
            site["brief"] = {"one": one, "why": [], "route": "", "skip": ""}
            site["must"] = []
        for spot in site["spots"]:
            spot.setdefault("where", (spot.get("loc") or {}).get("label", ""))
            if not spot.get("find"):
                tips = spot.get("tips") or []
                spot["find"] = tips[0] if tips else ""
            if not spot.get("short"):
                spot["short"] = clean_short(spot.get("html"))

    # Photo credits for images added outside the notes repo (shown by the ⓘ button).
    _ec = ROOT / "tools/extracredits.json"
    if _ec.exists():
        data.setdefault("credits", {}).update(json.loads(_ec.read_text(encoding="utf-8")))

    # Recorded audio per viewpoint (tools/audio.json, made by tools/make_audio.py).
    # A recording is attached only while its viewpoint text is unchanged, so an
    # edited text falls back to read-aloud instead of playing stale audio.
    _au = ROOT / "tools/audio.json"
    audio = json.loads(_au.read_text(encoding="utf-8")) if _au.exists() else {}
    for site in data["sites"]:
        for i, sp in enumerate(site["spots"]):
            a = audio.get(f'{site["slug"]}/{i + 1}')
            txt = (sp.get("find") or "") + "|" + (sp.get("short") or "")
            if a and a.get("text") == hashlib.sha256(txt.encode("utf-8")).hexdigest()[:12]:
                sp["audio"] = {"src": a["src"], "dur": a["dur"]}
            else:
                sp.pop("audio", None)

    (ROOT / "data.json").write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8")

    h = hashlib.sha256()
    for name in ["index.html", "app.js", "style.css", "data.json", "basemap.svg"]:
        h.update((ROOT / name).read_bytes())
    version = h.hexdigest()[:10]

    precache = json.loads((ROOT / "precache.json").read_text(encoding="utf-8"))
    precache["version"] = version
    # Regenerate image list from every image referenced in data.json.
    imgs = set()
    def collect(obj):
        if isinstance(obj, dict):
            for k, v in obj.items():
                if k in ("src", "th") and isinstance(v, str) and (v.startswith("img/") or v.startswith("audio/")):
                    imgs.add(v)
                else:
                    collect(v)
        elif isinstance(obj, list):
            for v in obj:
                collect(v)
    collect(data["sites"])
    precache["images"] = sorted(imgs)
    # Total offline size, shown in the settings sheet.
    total = sum((ROOT / f).stat().st_size for f in precache["core"] + precache["images"] if (ROOT / f).exists())
    precache["mb"] = round(total / 1048576)
    (ROOT / "precache.json").write_text(
        json.dumps(precache, ensure_ascii=False) + "\n", encoding="utf-8")

    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    sw = re.sub(r"const VERSION='[^']*';", f"const VERSION='{version}';", sw)
    (ROOT / "sw.js").write_text(sw, encoding="utf-8")
    print(f"curated {len(curation)} sites, cache version {version}")


if __name__ == "__main__":
    main()
