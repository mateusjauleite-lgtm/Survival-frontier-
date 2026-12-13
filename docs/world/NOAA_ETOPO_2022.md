# NOAA ETOPO 2022 elevation data

The Earth physical surface uses NOAA NCEI ETOPO 2022 global relief data.

- Dataset: ETOPO 2022, 60 arc-second source grid.
- Packaged runtime grid: global 0.25-degree samples (1440 × 720).
- Vertical datum: EGM2008 geoid.
- Dataset DOI: https://doi.org/10.25921/fd45-gt74
- Runtime asset: `public/earth/data/etopo2022-global-0.25deg.bin`
- Preparation: `scripts/prepare-etopo2022.py`

The NASA Blue Marble image remains a visual color/shading layer. It is not used as elevation or collision data. The Earth render mesh and radial collision queries share the same displaced vertex-radius grid. If the ETOPO asset cannot be loaded, the Earth uses a zero-elevation reference sphere rather than fabricated geographic relief.

The current Survival Frontier integration uses the packaged global ETOPO grid. High-resolution regional DEM streaming remains a separate refinement and is not claimed as active until its local mesh and collision integration are validated.
