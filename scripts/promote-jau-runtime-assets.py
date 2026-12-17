#!/usr/bin/env python3
"""Promote the validated Jaú Blender-OSM lab output into compact game assets.

The Blender project, raw OSM XML and full SRTM source tile remain build inputs;
only the GLB, OSM feature layer, report and bounded SRTM crop are packaged.
"""
from __future__ import annotations
import argparse
import gzip
import json
import math
import shutil
import struct
import urllib.request
from pathlib import Path

RUN_ARTIFACT_FILES = (
    "jau-osm-terrain-sample.glb",
    "jau-osm-landcover-water.geojson",
    "jau-osm-terrain-report.json",
)
SRTM_URL = "https://elevation-tiles-prod.s3.amazonaws.com/skadi/S23/S23W049.hgt.gz"
CENTER_LAT, CENTER_LON = -22.2964, -48.5570
HALF_EXTENT_DEG = 0.012
TILE_NORTH, TILE_WEST = -22, -49
TILE_SIDE = 3601


def read_hgt(payload: bytes) -> tuple[int, ...]:
    raw = gzip.decompress(payload) if payload[:2] == b"\x1f\x8b" else payload
    if len(raw) != TILE_SIDE * TILE_SIDE * 2:
        raise RuntimeError(f"Unexpected SRTM HGT byte size: {len(raw)}")
    return struct.unpack(">" + str(TILE_SIDE * TILE_SIDE) + "h", raw)


def crop_srtm(values: tuple[int, ...]) -> dict:
    west = CENTER_LON - HALF_EXTENT_DEG
    east = CENTER_LON + HALF_EXTENT_DEG
    south = CENTER_LAT - HALF_EXTENT_DEG
    north = CENTER_LAT + HALF_EXTENT_DEG
    row0 = max(0, math.floor((TILE_NORTH - north) * 3600))
    row1 = min(TILE_SIDE - 1, math.ceil((TILE_NORTH - south) * 3600))
    col0 = max(0, math.floor((west - TILE_WEST) * 3600))
    col1 = min(TILE_SIDE - 1, math.ceil((east - TILE_WEST) * 3600))
    width, height = col1 - col0 + 1, row1 - row0 + 1
    cropped = []
    for row in range(row0, row1 + 1):
        cropped.extend(values[row * TILE_SIDE + col0:row * TILE_SIDE + col1 + 1])
    if width < 10 or height < 10 or -32768 in cropped:
        raise RuntimeError("SRTM crop is incomplete or contains no-data cells")
    return {
        "format": "star-frontier-srtm-grid-v1",
        "source": "NASA/USGS SRTM 3 arc-second HGT via AWS Terrain Tiles",
        "nominalResolutionMeters": 90,
        "center": {"latitude": CENTER_LAT, "longitude": CENTER_LON},
        "width": width,
        "height": height,
        "west": TILE_WEST + col0 / 3600,
        "north": TILE_NORTH - row0 / 3600,
        "longitudeStep": 1 / 3600,
        "latitudeStep": -1 / 3600,
        "noDataValue": -32768,
        "elevationUnit": "meters",
        "values": cropped,
    }


def validate_glb(path: Path) -> None:
    payload = path.read_bytes()
    if len(payload) < 20 or payload[:4] != b"glTF":
        raise RuntimeError("Blender export is not a GLB file")
    version, declared_length = struct.unpack_from("<II", payload, 4)
    if version != 2 or declared_length != len(payload):
        raise RuntimeError("GLB header/version/length validation failed")
    json_length, json_type = struct.unpack_from("<II", payload, 12)
    if json_type != 0x4E4F534A or 20 + json_length > len(payload):
        raise RuntimeError("GLB JSON chunk is invalid")
    document = json.loads(payload[20:20 + json_length])
    if not document.get("meshes") or not document.get("nodes"):
        raise RuntimeError("GLB has no mesh or scene nodes")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", required=True, type=Path)
    parser.add_argument("--output-dir", default=Path("public/earth/jau"), type=Path)
    args = parser.parse_args()
    source = args.source_dir.resolve()
    output = args.output_dir
    output.mkdir(parents=True, exist_ok=True)

    for name in RUN_ARTIFACT_FILES:
        src = source / name
        if not src.is_file() or src.stat().st_size == 0:
            raise RuntimeError(f"Required validated lab output is missing: {src}")
        shutil.copy2(src, output / name)

    validate_glb(output / "jau-osm-terrain-sample.glb")
    report = json.loads((output / "jau-osm-terrain-report.json").read_text(encoding="utf-8"))
    geojson = json.loads((output / "jau-osm-landcover-water.geojson").read_text(encoding="utf-8"))
    if report.get("status") != "sample_imported_and_dem_compared":
        raise RuntimeError("The Blender lab report is not in its successful state")
    if geojson.get("type") != "FeatureCollection" or not geojson.get("features"):
        raise RuntimeError("OSM feature export is empty or invalid")

    request = urllib.request.Request(SRTM_URL, headers={"User-Agent": "StarFrontier-runtime-assets/1.0"})
    with urllib.request.urlopen(request, timeout=180) as response:
        hgt_payload = response.read()
    dem = crop_srtm(read_hgt(hgt_payload))
    dem_path = output / "jau-srtm3-dem.json"
    temporary = dem_path.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(dem, separators=(",", ":")), encoding="utf-8")
    temporary.replace(dem_path)

    attribution = {
        "osm": "© OpenStreetMap contributors",
        "osmLicense": "ODbL 1.0",
        "srtm": "NASA/USGS SRTM 3 arc-second HGT",
        "etopoComparison": "NOAA NCEI ETOPO 2022, DOI 10.25921/fd45-gt74",
        "blenderOsm": "CapeSepias/blender-osm, pinned commit 06bb9e7ab6954b3018130984eabf54d488281b8f",
        "note": "The GLB is a local Blender-OSM scene. Runtime code georeferences it onto the existing spherical Earth; it is not a second flat world surface.",
    }
    (output / "jau-data-attribution.json").write_text(
        json.dumps(attribution, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps({
        "output": str(output),
        "glb_bytes": (output / "jau-osm-terrain-sample.glb").stat().st_size,
        "geojson_features": len(geojson["features"]),
        "dem_grid": {"width": dem["width"], "height": dem["height"]},
        "report_status": report["status"],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
