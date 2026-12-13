#!/usr/bin/env python3
"""Prepare the same NASA Blue Marble global topography/bathymetry texture used by Star Frontier Principal."""

from io import BytesIO
from pathlib import Path
from urllib.request import Request, urlopen

from PIL import Image

# NASA's trusted 21600x10800 source exceeds Pillow's default pixel safety limit.
Image.MAX_IMAGE_PIXELS = None

SOURCE_URL = (
    "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/"
    "bmng/bmng-topography-bathymetry/january/"
    "world.topo.bathy.200401.3x21600x10800.jpg"
)
OUTPUT = Path("assets/earth/blue-marble-topography-bathymetry.jpg")
SOURCE_SIZE = (21600, 10800)
TARGET_SIZE = (6144, 3072)


def main() -> None:
    request = Request(SOURCE_URL, headers={"User-Agent": "StarFrontier-Survival-Build/1.0"})
    with urlopen(request, timeout=180) as response:
        source_bytes = response.read()

    with Image.open(BytesIO(source_bytes)) as source:
        if source.size != SOURCE_SIZE:
            raise RuntimeError(
                f"Unexpected NASA Blue Marble dimensions: {source.size}; "
                f"expected {SOURCE_SIZE}"
            )
        image = source.convert("RGB")
        image = image.resize(TARGET_SIZE, Image.Resampling.LANCZOS)

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    image.save(OUTPUT, "JPEG", quality=88, optimize=True, progressive=True)
    with Image.open(OUTPUT) as check:
        if check.size != TARGET_SIZE:
            raise RuntimeError(f"Invalid optimized texture dimensions: {check.size}")

    print(
        f"Prepared the global NASA Blue Marble texture: {OUTPUT} "
        f"({TARGET_SIZE[0]}x{TARGET_SIZE[1]}, {len(source_bytes)} source bytes)."
    )


if __name__ == "__main__":
    main()
