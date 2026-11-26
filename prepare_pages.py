import json
import re
import shutil
import time
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from PIL import Image


ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"
PUBLISH = ROOT / "dist" / "pages"
CACHE = ROOT / ".pages-cache"
REGIONS = {"jp", "en", "tw", "cn", "kr"}
ORIGIN = "https://bestdori.com/assets"
HERO_ASSETS = (
    ("jp", "res001097", "after_training"),
    ("jp", "res021089", "after_training"),
    ("cn", "bili_res036001", "after_training"),
)


def parse_catalog(catalog_text):
    source = catalog_text.split("window.BANDORI_CATALOG = ", 1)[1].splitlines()[0]
    return json.loads(source.removesuffix(";"))


def catalog_art(catalog):
    arts = {}
    for _, _, _, _, _, resource, trained, _, regions in catalog["cards"]:
        if not re.fullmatch(r"[a-zA-Z0-9_-]{1,60}", resource):
            raise ValueError(f"Unexpected card resource name: {resource}")
        stages = ("after_training",) if trained == "after_training" else (
            ("normal", "after_training") if trained else ("normal",)
        )
        for stage in stages:
            candidates = arts.setdefault((resource, stage), [])
            candidates.extend(region for region in regions if region in REGIONS and region not in candidates)
    return arts


def download(url):
    for attempt in range(3):
        try:
            request = Request(url, headers={"User-Agent": "BandoriCardClubPages/1.0"})
            with urlopen(request, timeout=20) as response:
                if not response.headers.get_content_type().startswith("image/"):
                    return None
                return response.read(12_000_000)
        except HTTPError as error:
            if error.code not in {429, 500, 502, 503, 504}:
                return None
        except (URLError, TimeoutError, OSError):
            pass
        if attempt < 2:
            time.sleep(1 + attempt * 2)
    return None


def card_url(region, resource, stage):
    return f"{ORIGIN}/{region}/characters/resourceset/{resource}_rip/card_{stage}.png"


def static_assets(catalog):
    for id, _ in catalog["bands"]:
        yield f"icons/band-{id}.png", f"{ORIGIN}/jp/band/logo/{id:03d}_rip/logoS.png"
    for id, *_ in catalog["characters"]:
        yield f"icons/character-{id}.png", f"https://bestdori.com/res/icon/chara_icon_{id}.png"
        url = f"{ORIGIN}/jp/characters/livesd/sd{id:03d}001_rip/sdchara.png"
        yield f"media/chibi/{id:03d}.png", url
    for region, resource, stage in HERO_ASSETS:
        yield f"art/{region}_{resource}_{stage}.png", card_url(region, resource, stage)


def prepare_static_asset(entry):
    path, url = entry
    output = PUBLISH / path
    if output.is_file():
        return
    cached = CACHE / "static" / path
    if not cached.is_file():
        data = download(url)
        if not data or not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise RuntimeError(f"Bestdori could not provide {path}. Re-run the Pages build.")
        cached.parent.mkdir(parents=True, exist_ok=True)
        cached.write_bytes(data)
    output.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(cached, output)


def resize_card(data, destination):
    try:
        with Image.open(BytesIO(data)) as source:
            artwork = source.convert("RGB")
        artwork.thumbnail((560, 420), Image.Resampling.LANCZOS)
        destination.parent.mkdir(parents=True, exist_ok=True)
        artwork.save(destination, "WEBP", quality=82, method=4)
        return True
    except (ValueError, OSError):
        return False


def cache_card(entry):
    (resource, stage), regions = entry
    relative = Path(resource) / f"{stage}.webp"
    destination = CACHE / relative
    if destination.is_file():
        return relative
    for region in regions:
        local = PUBLISH / "art" / f"{region}_{resource}_{stage}.png"
        if local.is_file() and resize_card(local.read_bytes(), destination):
            return relative
    for region in regions:
        data = download(card_url(region, resource, stage))
        if data and resize_card(data, destination):
            return relative
    return None


def build_pages():
    catalog_text = (SITE / "catalog.js").read_text(encoding="utf-8")
    catalog = parse_catalog(catalog_text)
    variants = catalog_art(catalog)
    shutil.copytree(SITE, PUBLISH, dirs_exist_ok=True)
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(prepare_static_asset, static_assets(catalog)))
    bundled = sorted(path.name for path in (PUBLISH / "art").glob("*.png"))
    (PUBLISH / "catalog.js").write_text(
        catalog_text + "\nwindow.BANDORI_LOCAL_ART = " + json.dumps(bundled)
        + ";\nwindow.BANDORI_PAGES_BUILD = true;\n",
        encoding="utf-8",
    )
    (PUBLISH / ".nojekyll").touch()

    missing = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        for index, (key, asset) in enumerate(zip(variants, pool.map(cache_card, variants.items())), 1):
            if asset:
                target = PUBLISH / "media" / "card" / asset
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(CACHE / asset, target)
            else:
                missing.append("/".join(key))
            if index % 250 == 0:
                print(f"Processed {index}/{len(variants)} card faces", flush=True)
    print(f"Prepared {len(variants) - len(missing)}/{len(variants)} card faces.")
    if missing:
        print("Unavailable card faces: " + ", ".join(missing))
    if len(missing) > len(variants) * 0.03:
        raise SystemExit("Too many Bestdori image requests failed. Re-run the Pages build.")


if __name__ == "__main__":
    build_pages()
