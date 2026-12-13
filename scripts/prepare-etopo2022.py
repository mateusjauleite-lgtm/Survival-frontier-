#!/usr/bin/env python3
"""Prepare a compact global NOAA ETOPO 2022 elevation grid for offline Android use."""
from pathlib import Path
import shutil
import struct
import urllib.parse
import urllib.request
import numpy as np
from netCDF4 import Dataset

BASE = "https://oceanwatch.pifsc.noaa.gov/erddap/griddap/ETOPO_2022_v1_60s.nc"
QUERY = "z[(-89.875):15:(89.875)][(0.125):15:(359.875)]"
OUTPUT = Path("public/earth/data/etopo2022-global-0.25deg.bin")
SOURCE = Path(".cache/etopo2022-global-0.25deg.nc")
WIDTH, HEIGHT = 1440, 720
WEST, EAST, SOUTH, NORTH = -179.875, 179.875, -89.875, 89.875
NODATA, HEADER = -32768, 56

def main():
    expected = HEADER + WIDTH * HEIGHT * 2
    if OUTPUT.exists() and OUTPUT.stat().st_size == expected:
        print(f"Using prepared ETOPO grid: {OUTPUT}")
        return
    SOURCE.parent.mkdir(parents=True, exist_ok=True)
    if not SOURCE.exists() or SOURCE.stat().st_size < 1_000_000:
        url = BASE + "?" + urllib.parse.quote(QUERY, safe="[]():,")
        request = urllib.request.Request(url, headers={"User-Agent": "StarFrontier-ETOPO2022/1.0"})
        temporary = SOURCE.with_suffix(".nc.download")
        with urllib.request.urlopen(request, timeout=180) as response, temporary.open("wb") as out:
            shutil.copyfileobj(response, out)
        if temporary.stat().st_size < 1_000_000:
            raise RuntimeError("NOAA ERDDAP returned an incomplete ETOPO subset")
        temporary.replace(SOURCE)
    with Dataset(SOURCE, "r") as ds:
        lat = np.asarray(ds.variables["latitude"][:], dtype=np.float64)
        lon = np.asarray(ds.variables["longitude"][:], dtype=np.float64)
        raw = np.ma.asarray(ds.variables["z"][:])
        if raw.shape != (HEIGHT, WIDTH):
            raise RuntimeError(f"Unexpected ETOPO dimensions: {raw.shape}")
        if not np.allclose(lat, np.linspace(SOUTH, NORTH, HEIGHT), atol=1e-5):
            raise RuntimeError("ETOPO latitude axis mismatch")
        if not np.allclose(lon, np.linspace(0.125, 359.875, WIDTH), atol=1e-5):
            raise RuntimeError("ETOPO longitude axis mismatch")
        values = np.asarray(raw.filled(np.nan), dtype=np.float32)
    invalid = ~np.isfinite(values) | (values <= NODATA) | (values > 32767)
    values[invalid] = NODATA
    values = np.rint(values).astype(np.int16)[::-1, :]
    values = np.concatenate((values[:, WIDTH // 2:], values[:, :WIDTH // 2]), axis=1)
    if np.count_nonzero(values != NODATA) < int(WIDTH * HEIGHT * .95):
        raise RuntimeError("ETOPO subset contains too many no-data cells")
    header = struct.pack("<8sII4dhHI", b"ETOPO22\\0", WIDTH, HEIGHT,
        WEST, EAST, SOUTH, NORTH, NODATA, 1, HEADER)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    temporary = OUTPUT.with_suffix(".bin.tmp")
    with temporary.open("wb") as out:
        out.write(header)
        out.write(values.astype("<i2", copy=False).tobytes(order="C"))
    temporary.replace(OUTPUT)
    if OUTPUT.stat().st_size != expected:
        raise RuntimeError("Generated ETOPO binary size mismatch")
    print(f"Created {OUTPUT} ({OUTPUT.stat().st_size:,} bytes)")
    print("Source: NOAA NCEI ETOPO 2022, DOI 10.25921/fd45-gt74; vertical datum EGM2008")

if __name__ == "__main__":
    main()
