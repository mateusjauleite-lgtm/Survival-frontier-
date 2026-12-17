# Final validation trigger: NumPy is supplied by the Ubuntu Blender runtime workflow.
"""Isolated Jaú OSM + SRTM3 import and regional NOAA ETOPO comparison."""
import csv, gzip, importlib.util, json, math, os, shutil, struct, sys, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
import bpy

LAT, LON = -22.2964, -48.5570
OSM_HALF, DEM_HALF = 0.01, 0.05
R = 6371008.8
UA = "StarFrontier-JauGeospatialLab/1.0"
OUT = None

def fetch(url, path, timeout=180):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        data = response.read()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return len(data)

def osm_download(bounds, path):
    w,s,e,n = bounds
    bbox = ",".join(f"{v:.6f}" for v in (s,w,n,e))
    query = f"[out:xml][timeout:90];(node({bbox});way({bbox});relation({bbox}););out body;>;out skel qt;"
    errors = []
    hosts = (
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
        "https://overpass.nchc.org.tw/api/interpreter",
        "https://overpass.private.coffee/api/interpreter",
        "https://overpass.openstreetmap.ru/api/interpreter",
    )
    for url in hosts:
        for attempt in range(1, 4):
            temp_path = path.with_name(path.stem + f".attempt-{attempt}.tmp")
            try:
                request_url = url + "?" + urllib.parse.urlencode({"data":query})
                size = fetch(request_url, temp_path, timeout=150)
                raw = temp_path.read_bytes()
                root = ET.fromstring(raw)
                if root.tag != "osm" or size < 100 or not (root.findall("node") or root.findall("way") or root.findall("relation")):
                    raise RuntimeError("Overpass returned empty or invalid OSM XML")
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(raw)
                temp_path.unlink(missing_ok=True)
                return {"url":url,"bytes":size,"elements":len(root),"attempt":attempt}
            except Exception as exc:
                errors.append(f"{url} attempt {attempt}: {type(exc).__name__}: {exc}")
                temp_path.unlink(missing_ok=True)
                if attempt < 3:
                    import time
                    time.sleep(2 ** attempt)
    raise RuntimeError("OSM download failed after retrying all Overpass mirrors: " + " | ".join(errors))

def etopo_download(bounds, path):
    w,s,e,n = bounds
    query = f"z[({s:.6f}):1:({n:.6f})][({w+360:.6f}):1:({e+360:.6f})]"
    url = "https://oceanwatch.pifsc.noaa.gov/erddap/griddap/ETOPO_2022_v1_60s.csv?" + urllib.parse.quote(query, safe="[]():,")
    size = fetch(url, path)
    rows = []
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream)
        header = [v.strip().lower() for v in next(reader, [])]
        zi = next((i for i,v in enumerate(header) if v.startswith("z")), None)
        yi = next((i for i,v in enumerate(header) if v.startswith("latitude")), None)
        xi = next((i for i,v in enumerate(header) if v.startswith("longitude")), None)
        if None in (zi,yi,xi):
            raise RuntimeError("Unexpected NOAA ETOPO CSV header: " + repr(header))
        for row in reader:
            try:
                rows.append({"z":float(row[zi]),"lat":float(row[yi]),"lon":float(row[xi])-360.0})
            except (ValueError,IndexError):
                continue
    if len(rows) < 4:
        raise RuntimeError(f"ETOPO supplied only {len(rows)} numeric samples")
    return {"url":url,"bytes":size,"rows":rows}

def patch_legacy_version_detection(root):
    """Use Blender's full version tuple; Blender 4.0 has version[1] == 0."""
    old = "bpy.app.version[1] >= 80"
    new = "bpy.app.version >= (2, 80, 0)"
    patched = []
    for path in root.rglob("*.py"):
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        updated = source.replace(old, new)
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            patched.append(str(path.relative_to(root)))
    if not patched:
        raise RuntimeError("Legacy Blender version detection not found; compatibility patch was not applied")
    return patched

def patch_legacy_preferences_api(root):
    """Adapt Blender-OSM's Blender 2.7 context API to Blender 2.8+."""
    patched = []
    for path in root.rglob("*.py"):
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        updated = source.replace(".user_preferences", ".preferences")
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            patched.append(str(path.relative_to(root)))
    if not patched:
        raise RuntimeError("No legacy .user_preferences references found; compatibility patch was not applied")
    return patched

def patch_legacy_srtm_endpoint(root):
    """Use the public HTTPS AWS Terrain Tiles endpoint instead of legacy HTTP."""
    old = "http://s3.amazonaws.com/elevation-tiles-prod"
    new = "https://elevation-tiles-prod.s3.amazonaws.com"
    patched = []
    for path in root.rglob("*.py"):
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        updated = source.replace(old, new)
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            patched.append(str(path.relative_to(root)))
    if not patched:
        raise RuntimeError("Legacy AWS SRTM HTTP endpoint not found; HTTPS compatibility patch was not applied")
    return patched

def patch_legacy_scene_collection_api(root):
    """Adapt Blender 2.7 scene.objects.link to Blender 2.8+ collections."""
    old = "context.scene.objects.link("
    new = "context.scene.collection.objects.link("
    patched = []
    for path in root.rglob("*.py"):
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        updated = source.replace(old, new)
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            patched.append(str(path.relative_to(root)))
    if not patched:
        raise RuntimeError("Legacy context.scene.objects.link call not found; collection compatibility patch was not applied")
    return patched

def patch_legacy_object_selection_api(root):
    """Adapt Blender 2.7 Object.select assignment to Blender 2.8+ select_set()."""
    old = "obj.select = True"
    new = "obj.select_set(True)"
    patched = []
    for path in root.rglob("*.py"):
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        updated = source.replace(old, new)
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            patched.append(str(path.relative_to(root)))
    if not patched:
        raise RuntimeError("Legacy obj.select = True call not found; selection compatibility patch was not applied")
    return patched

def patch_legacy_active_object_api(root):
    """Adapt Blender 2.7 scene.objects.active to Blender 2.8+ view_layer.objects.active."""
    old = "context.scene.objects.active = obj"
    new = "context.view_layer.objects.active = obj"
    patched = []
    for path in root.rglob("*.py"):
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        updated = source.replace(old, new)
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            patched.append(str(path.relative_to(root)))
    if not patched:
        raise RuntimeError("Legacy context.scene.objects.active assignment not found; active-object compatibility patch was not applied")
    return patched

def patch_legacy_matrix_vector_api(root):
    """Use Blender 2.8+ matrix multiplication for Matrix @ Vector transforms."""
    old = "terrain.matrix_world*Vector(v)"
    new = "terrain.matrix_world @ Vector(v)"
    patched = []
    for path in root.rglob("*.py"):
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        updated = source.replace(old, new)
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            patched.append(str(path.relative_to(root)))
    if not patched:
        raise RuntimeError("Legacy Matrix*Vector transform not found; matrix compatibility patch was not applied")
    return patched

def patch_bmesh_delete_context_api(root):
    """Use Blender 2.8+ string enum for bmesh.ops.delete context."""
    old = "context='FACES' if _isBlender280 else 5"
    new = "context='FACES'"
    patched = []
    for path in root.rglob("*.py"):
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        updated = source.replace(old, new)
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            patched.append(str(path.relative_to(root)))
    if not patched:
        raise RuntimeError("Legacy integer BMesh delete context not found; compatibility patch was not applied")
    return patched

def patch_legacy_object_deselect_api(root):
    """Adapt Blender 2.7 Object.select = False to Blender 2.8+ select_set(False)."""
    old = "envelope.select = False"
    new = "envelope.select_set(False)"
    patched = []
    for path in root.rglob("*.py"):
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        updated = source.replace(old, new)
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            patched.append(str(path.relative_to(root)))
    if not patched:
        raise RuntimeError("Legacy envelope.select = False call not found; deselection compatibility patch was not applied")
    return patched

def patch_legacy_object_hide_api(root):
    """Adapt Blender 2.7 Object.hide assignment to Blender 2.8+ hide_set()."""
    old = "envelope.hide = True"
    new = "envelope.hide_set(True)"
    patched = []
    for path in root.rglob("*.py"):
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        updated = source.replace(old, new)
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            patched.append(str(path.relative_to(root)))
    if not patched:
        raise RuntimeError("Legacy envelope.hide = True call not found; hide compatibility patch was not applied")
    return patched

def register_addon(root):
    roots = []
    for p in root.rglob("__init__.py"):
        try:
            if "bl_info" in p.read_text(encoding="utf-8",errors="replace"):
                roots.append(p.parent)
        except OSError:
            pass
    if not roots:
        raise RuntimeError("Blender-OSM add-on package not found")
    addon_root = roots[0]
    patched_version_detection = patch_legacy_version_detection(addon_root)
    patched_preferences = patch_legacy_preferences_api(addon_root)
    patched_srtm_endpoint = patch_legacy_srtm_endpoint(addon_root)
    patched_scene_collection = patch_legacy_scene_collection_api(addon_root)
    patched_object_selection = patch_legacy_object_selection_api(addon_root)
    patched_active_object = patch_legacy_active_object_api(addon_root)
    patched_matrix_vector = patch_legacy_matrix_vector_api(addon_root)
    patched_bmesh_delete_context = patch_bmesh_delete_context_api(addon_root)
    patched_object_deselect = patch_legacy_object_deselect_api(addon_root)
    patched_object_hide = patch_legacy_object_hide_api(addon_root)
    sys.path.insert(0,str(addon_root.parent))
    spec = importlib.util.spec_from_file_location("blosm_jau_sample",addon_root/"__init__.py",submodule_search_locations=[str(addon_root)])
    addon = importlib.util.module_from_spec(spec)
    sys.modules["blosm_jau_sample"] = addon
    spec.loader.exec_module(addon)
    addon._isBlender280 = True
    addon.gui._isBlender280 = True
    panels = [c.__name__ for c in addon.gui._classes if issubclass(c,bpy.types.Panel)]
    addon.gui._classes = tuple(c for c in addon.gui._classes if not issubclass(c,bpy.types.Panel))
    # Set capability flags before register(): register() conditionally loads
    # the premium realistic extension, which contains its own sidebar panels.
    addon.app.app.has = lambda key: key == "mode3d"
    addon.app.app.isPremium = False
    addon.register()

    # Blender-OSM resolves its bundled curve profiles from <basePath>/assets.
    # The add-on archive already contains these files under addon_root/assets;
    # stage the complete directory at the exact path expected by App.setAttributes.
    base_path = OUT/"addon"/"a"/"b"/"c"
    source_assets = addon_root/"assets"
    expected_assets = base_path/"assets"
    required_assets = ("base.blend","roofs.blend","way_profiles.blend")
    if not source_assets.is_dir():
        raise RuntimeError(f"Blender-OSM assets directory is missing: {source_assets}")
    missing_assets = [name for name in required_assets if not (source_assets/name).is_file()]
    if missing_assets:
        raise RuntimeError("Blender-OSM release is missing required assets: " + ", ".join(missing_assets))
    expected_assets.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(source_assets, expected_assets, dirs_exist_ok=True)
    staged_missing = [name for name in required_assets if not (expected_assets/name).is_file()]
    if staged_missing:
        raise RuntimeError("Failed to stage Blender-OSM assets: " + ", ".join(staged_missing))

    addon.app.app.basePath = str(base_path)
    return addon,{"skipped_ui_panels":panels,"patched_blender_version_detection":patched_version_detection,"patched_preferences_api":patched_preferences,"patched_srtm_https_endpoint":patched_srtm_endpoint,"patched_scene_collection_api":patched_scene_collection,"patched_object_selection_api":patched_object_selection,"patched_active_object_api":patched_active_object,"patched_matrix_vector_api":patched_matrix_vector,"patched_bmesh_delete_context_api":patched_bmesh_delete_context,"patched_object_deselect_api":patched_object_deselect,"patched_object_hide_api":patched_object_hide}

def set_extent(s,b):
    w,so,e,n=b
    s.minLon=w; s.minLat=so; s.maxLon=e; s.maxLat=n

def import_data(addon, osm_path, bounds):
    scene=bpy.context.scene
    s=scene.blosm
    w,so,e,n=bounds
    scene["lat"]=(so+n)/2
    scene["lon"]=(w+e)/2
    set_extent(s,bounds)
    s.osmSource="file"; s.osmFilepath=str(osm_path)
    s.ignoreGeoreferencing=False; s.terrainObject=""
    s.terrainResolution="3"; s.terrainReductionRatio="2"; s.terrainPrimitiveType="quad"
    s.dataType="terrain"
    result=bpy.ops.blosm.import_data()
    if "CANCELLED" in result:
        raise RuntimeError("Blender-OSM cancelled SRTM terrain import")
    terrain=scene.objects.get(s.terrainObject)
    if terrain is None or terrain.type!="MESH" or len(terrain.data.vertices)<4:
        raise RuntimeError("SRTM import produced no terrain mesh")
    set_extent(s,bounds)
    s.dataType="osm"; s.mode="3Dsimple"
    s.buildings=True; s.water=True; s.forests=True; s.vegetation=True
    s.highways=True; s.railways=False; s.loadMissingMembers=False; s.singleObject=False
    s.ignoreGeoreferencing=False
    result=bpy.ops.blosm.import_data()
    if "CANCELLED" in result:
        raise RuntimeError("Blender-OSM cancelled OSM feature import")
    return terrain

def tag_class(t):
    if t.get("natural")=="water" or t.get("waterway")=="riverbank" or t.get("landuse")=="reservoir": return "water"
    if t.get("waterway") in ("river","stream","canal","ditch","drain"): return "waterway"
    if t.get("natural") in ("wood","scrub","grassland","heath") or t.get("landuse") in ("forest","grass","meadow","farmland","recreation_ground") or t.get("leisure") in ("park","garden","nature_reserve"): return "green"
    if "building" in t: return "building"
    return None

def polygon_metrics(coords):
    lat0=sum(p[1] for p in coords)/len(coords)
    sx=math.cos(math.radians(lat0))*math.pi/180*R; sy=math.pi/180*R
    pts=[(x*sx,y*sy) for x,y in coords]
    cross_sum=cx=cy=0
    for i,(x1,y1) in enumerate(pts):
        x2,y2=pts[(i+1)%len(pts)]; q=x1*y2-x2*y1
        cross_sum+=q; cx+=(x1+x2)*q; cy+=(y1+y2)*q
    if abs(cross_sum)<1e-6: return 0,(sum(x for x,y in coords)/len(coords),lat0)
    return abs(cross_sum)/2,(cx/(3*cross_sum*sx),cy/(3*cross_sum*sy))

def export_landcover(osm_path, geo_path):
    root=ET.parse(str(osm_path)).getroot()
    nodes={n.attrib["id"]:(float(n.attrib["lon"]),float(n.attrib["lat"])) for n in root.findall("node") if "lon" in n.attrib and "lat" in n.attrib}
    features=[]; counts={"water":0,"waterway":0,"green":0,"building":0}; candidates=[]
    for way in root.findall("way"):
        tags={x.attrib.get("k",""):x.attrib.get("v","") for x in way.findall("tag")}
        cat=tag_class(tags)
        if not cat: continue
        coords=[nodes[x.attrib["ref"]] for x in way.findall("nd") if x.attrib.get("ref") in nodes]
        if len(coords)<2: continue
        closed=len(coords)>=4 and coords[0]==coords[-1]
        if closed:
            geom={"type":"Polygon","coordinates":[[list(p) for p in coords]]}
            area,center=polygon_metrics(coords[:-1])
        else:
            geom={"type":"LineString","coordinates":[list(p) for p in coords]}
            area,center=0,(sum(p[0] for p in coords)/len(coords),sum(p[1] for p in coords)/len(coords))
        counts[cat]+=1
        features.append({"type":"Feature","geometry":geom,"properties":{"osm_id":way.attrib.get("id"),"category":cat,**tags}})
        if cat=="green" and closed and area>=300 and (tags.get("landuse") in ("grass","meadow","recreation_ground") or tags.get("leisure") in ("park","garden","nature_reserve") or tags.get("natural")=="grassland"):
            candidates.append({"osm_id":way.attrib.get("id"),"type":tags.get("leisure") or tags.get("landuse") or tags.get("natural"),"area_m2":round(area,1),"centroid":{"longitude":center[0],"latitude":center[1]},"tags":tags,"validation":"OSM green tag only; visual dryness and obstacles not yet verified"})
    geo_path.write_text(json.dumps({"type":"FeatureCollection","features":features},ensure_ascii=False,indent=2),encoding="utf-8")
    candidates.sort(key=lambda x:x["area_m2"],reverse=True)
    return {"counts":counts,"geojson_features":len(features),"candidate_green_polygons":candidates[:30]}

def load_hgt(directory):
    files=list(directory.rglob("*.hgt.gz"))+list(directory.rglob("*.hgt"))
    if not files: raise RuntimeError("SRTM HGT source tile missing")
    path=files[0]
    raw=(gzip.open(path,"rb").read() if path.suffix==".gz" else path.read_bytes())
    count=len(raw)//2; side=math.isqrt(count)
    if side*side!=count or side not in (1201,3601): raise RuntimeError(f"Unexpected HGT dimensions {side}")
    values=list(struct.unpack(">"+str(count)+"h",raw))
    return path,side,values

def sample_hgt(values,n,lat,lon):
    south,west=math.floor(lat),math.floor(lon)
    x=max(0,min(n-1,(lon-west)*(n-1))); y=max(0,min(n-1,(south+1-lat)*(n-1)))
    x0,y0=int(x),int(y); x1,y1=min(n-1,x0+1),min(n-1,y0+1); tx,ty=x-x0,y-y0
    q=(values[y0*n+x0],values[y0*n+x1],values[y1*n+x0],values[y1*n+x1])
    if -32768 in q:return None
    return (q[0]*(1-tx)+q[1]*tx)*(1-ty)+(q[2]*(1-tx)+q[3]*tx)*ty

def compare_dem(etopo,terrain_dir):
    path,n,values=load_hgt(terrain_dir); pairs=[]
    for p in etopo["rows"]:
        h=sample_hgt(values,n,p["lat"],p["lon"])
        if h is not None:pairs.append({"lat":p["lat"],"lon":p["lon"],"etopo_m":p["z"],"srtm3_m":h,"delta_m":h-p["z"]})
    if len(pairs)<4:raise RuntimeError("Fewer than four overlapping valid SRTM/ETOPO samples")
    d=sorted(p["delta_m"] for p in pairs)
    return {"srtm_file":path.name,"srtm_grid_side":n,"sample_count":len(pairs),"mean_delta_m":round(sum(d)/len(d),2),"median_delta_m":round(d[len(d)//2],2),"min_delta_m":round(d[0],2),"max_delta_m":round(d[-1],2),"rmse_m":round(math.sqrt(sum(x*x for x in d)/len(d)),2),"samples":pairs,"datum_note":"Diagnostic only: SRTM and ETOPO vertical references differ; do not apply an automatic offset."}

def main():
    global OUT
    args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if len(args)!=2:raise SystemExit("Expected SOURCE_DIR OUTPUT_DIR")
    source,OUT=Path(args[0]).resolve(),Path(args[1]).resolve(); OUT.mkdir(parents=True,exist_ok=True)
    osm_bounds=(LON-OSM_HALF,LAT-OSM_HALF,LON+OSM_HALF,LAT+OSM_HALF)
    dem_bounds=(LON-DEM_HALF,LAT-DEM_HALF,LON+DEM_HALF,LAT+DEM_HALF)
    osm_path=OUT/"jau-osm-sample.osm"; etopo_path=OUT/"jau-etopo-60s.csv"; geo_path=OUT/"jau-osm-landcover-water.geojson"
    osm_meta=osm_download(osm_bounds,osm_path)
    etopo=etopo_download(dem_bounds,etopo_path)
    land=export_landcover(osm_path,geo_path)
    addon,skipped=register_addon(source)
    terrain=import_data(addon,osm_path,osm_bounds)
    dem=compare_dem(etopo,Path(addon.app.app.terrainDir))
    glb=OUT/"jau-osm-terrain-sample.glb"; blend=OUT/"jau-osm-terrain-sample.blend"
    # Preserve the imported scene before invoking the optional GLB exporter.
    bpy.ops.wm.save_as_mainfile(filepath=str(blend))
    objects=[{"name":o.name,"vertices":len(o.data.vertices),"polygons":len(o.data.polygons)} for o in bpy.context.scene.objects if o.type=="MESH"]
    report={
      "status":"sample_imported_and_dem_compared","center":{"lat":LAT,"lon":LON},
      "osm_bounds":{"west":osm_bounds[0],"south":osm_bounds[1],"east":osm_bounds[2],"north":osm_bounds[3]},
      "osm_extent_approx_m":{"north_south":round((osm_bounds[3]-osm_bounds[1])*math.pi/180*R,1),"east_west":round((osm_bounds[2]-osm_bounds[0])*math.pi/180*R*math.cos(math.radians(LAT)),1)},
      "sources":{"osm":{"attribution":"© OpenStreetMap contributors","license":"ODbL 1.0",**osm_meta},"srtm":{"product":"SRTM 3 arc-second HGT via AWS elevation-tiles-prod","nominal_resolution_m":90},"etopo":{"product":"NOAA NCEI ETOPO 2022 60 arc-second","doi":"10.25921/fd45-gt74","nominal_resolution_m":1850,"url":etopo["url"],"samples":len(etopo["rows"])}},
      "dem_comparison":dem,"osm_landcover_water":land,"terrain_mesh":{"name":terrain.name,"vertices":len(terrain.data.vertices),"polygons":len(terrain.data.polygons)},
      "objects":objects,"addon":{"blender":bpy.app.version_string,**skipped,"mode":"3Dsimple"},
      "limits":["OSM green tags do not prove grass surface, flatness, dryness or absence of obstacles. Candidate summary is based on closed ways; multipolygon relations remain in the Blender import but are not yet polygon-ranked in GeoJSON.","SRTM 90m sampling cannot validate small landing obstacles.","SRTM and ETOPO vertical datums differ; no automatic offset is applied.","Regional comparison uses NOAA 60-arcsecond source, not the project's documented 0.25-degree runtime grid.","No game runtime, collision, LOD, water renderer, spawn logic or main branch was modified."],
      "outputs":[glb.name,blend.name,osm_path.name,etopo_path.name,geo_path.name]
    }
    (OUT/"jau-osm-terrain-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2))
    # Export last so the .blend, OSM, ETOPO, GeoJSON and report survive exporter failures.
    bpy.ops.export_scene.gltf(filepath=str(glb),export_format="GLB",use_selection=False)

if __name__=="__main__":main()
