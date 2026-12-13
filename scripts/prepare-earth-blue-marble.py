#!/usr/bin/env python3
"""Download and package NASA Blue Marble global visual texture for Android/web builds."""
from io import BytesIO
from pathlib import Path
from urllib.request import Request, urlopen
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
SOURCE_URL = (
    "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/"
    "bmng/bmng-topography-bathymetry/january/"
    "world.topo.bathy.200401.3x21600x10800.jpg"
)
OUTPUT = Path("public/earth/blue-marble-topography-bathymetry.jpg")
SOURCE_SIZE = (21600, 10800)
OUTPUT_SIZE = (6144, 3072)

def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    if OUTPUT.is_file():
        try:
            with Image.open(OUTPUT) as cached:
                if cached.size == OUTPUT_SIZE:
                    print(f"Using cached NASA Blue Marble texture: {OUTPUT}")
                    return
        except OSError:
            pass
    request = Request(SOURCE_URL, headers={"User-Agent": "StarFrontier-build/1.0"})
    with urlopen(request, timeout=180) as response:
        payload = response.read()
    with Image.open(BytesIO(payload)) as source:
        if source.size != SOURCE_SIZE:
            raise RuntimeError(f"Unexpected NASA global image dimensions: {source.size}")
        image = source.convert("RGB")
        image.thumbnail(OUTPUT_SIZE, Image.Resampling.LANCZOS)
        if image.size != OUTPUT_SIZE:
            raise RuntimeError(f"Unexpected optimized image dimensions: {image.size}")
        image.save(OUTPUT, "JPEG", quality=88, optimize=True, progressive=True)
    print(f"Prepared {OUTPUT} at {OUTPUT_SIZE[0]}x{OUTPUT_SIZE[1]} from NASA 2 km Blue Marble.")

if __name__ == "__main__":
    main()
