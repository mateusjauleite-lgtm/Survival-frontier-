"""Read-only Blender-OSM API probe.

Blender-OSM's release registers sidebar panels with a UI category. Those
presentation-only panels cannot be registered in a background process, so
the probe registers the add-on's operators and non-Panel GUI classes only.
"""
from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

import bpy

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) != 2:
    raise SystemExit(
        "Usage: blender --background --python blosm-probe.py -- SOURCE_DIR OUTPUT_DIR"
    )

source_root, output_root = (Path(value).resolve() for value in args)
output_root.mkdir(parents=True, exist_ok=True)

init_files = sorted(source_root.rglob("__init__.py"))
addon_roots = []
for init_file in init_files:
    try:
        source = init_file.read_text(encoding="utf-8", errors="replace")
    except OSError:
        continue
    if "bl_info" in source:
        addon_roots.append(init_file.parent)

if not addon_roots:
    raise SystemExit("No Blender add-on package (__init__.py with bl_info) found.")

registered = []
operators = []
for index, addon_root in enumerate(addon_roots):
    # Blender-OSM uses legacy absolute imports (util, gui, parse, app).
    addon_parent = str(addon_root.parent)
    if addon_parent not in sys.path:
        sys.path.insert(0, addon_parent)

    module_name = f"blosm_probe_addon_{index}"
    spec = importlib.util.spec_from_file_location(
        module_name,
        addon_root / "__init__.py",
        submodule_search_locations=[str(addon_root)],
    )
    if spec is None or spec.loader is None:
        registered.append({
            "path": str(addon_root),
            "registered": False,
            "error": "Could not create an import spec for the add-on package.",
        })
        continue

    addon = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = addon
    try:
        spec.loader.exec_module(addon)

        # Sidebar panels are presentation-only and require Blender's UI
        # registration context. Keep operators, UI lists and property groups.
        # Upstream release checks only the minor version (>= 2.80), so
        # Blender 4.0 is misdetected as pre-2.80 and calls the removed
        # scene_update_post handler. Force the modern API path for Blender 2.80+.
        addon._isBlender280 = True
        addon.gui._isBlender280 = True

        # The optional premium realistic-material extension registers extra
        # sidebar panels of its own. It is not part of the OSM import operator
        # API being inspected here, so keep it out of this headless probe.
        addon.app.app.has = lambda _key: False

        gui_classes = tuple(addon.gui._classes)
        skipped_panels = [
            cls.__name__ for cls in gui_classes
            if issubclass(cls, bpy.types.Panel)
        ]
        addon.gui._classes = tuple(
            cls for cls in gui_classes
            if not issubclass(cls, bpy.types.Panel)
        )

        addon.register()
        registered.append({
            "module": module_name,
            "path": str(addon_root),
            "registered": True,
            "skipped_ui_panels": skipped_panels,
        })
    except Exception as exc:
        registered.append({
            "module": module_name,
            "path": str(addon_root),
            "registered": False,
            "error": f"{type(exc).__name__}: {exc}",
        })

for category_name in dir(bpy.ops):
    category = getattr(bpy.ops, category_name)
    for operator_name in dir(category):
        if any(token in operator_name.lower() for token in ("osm", "blosm", "terrain", "import")):
            operator = getattr(category, operator_name)
            try:
                rna = operator.get_rna_type()
                properties = []
                for prop in rna.properties:
                    if prop.identifier == "rna_type":
                        continue
                    item = {"name": prop.identifier, "type": prop.type}
                    if hasattr(prop, "default"):
                        try:
                            item["default"] = prop.default
                        except Exception:
                            pass
                    properties.append(item)
                operators.append({
                    "id": f"bpy.ops.{category_name}.{operator_name}",
                    "name": rna.name,
                    "description": rna.description,
                    "properties": properties,
                })
            except Exception:
                continue

scene_properties = []
try:
    settings = bpy.context.scene.blosm
    for prop in settings.bl_rna.properties:
        if prop.identifier == "rna_type":
            continue
        item = {
            "name": prop.identifier,
            "type": prop.type,
            "description": prop.description,
        }
        if hasattr(prop, "default"):
            try:
                item["default"] = prop.default
            except Exception:
                pass
        if prop.type == "ENUM":
            item["enum_items"] = [
                {"identifier": enum.identifier, "name": enum.name}
                for enum in prop.enum_items
            ]
        try:
            value = getattr(settings, prop.identifier)
            if isinstance(value, (str, int, float, bool)) or value is None:
                item["current_value"] = value
        except Exception:
            pass
        scene_properties.append(item)
except Exception as exc:
    scene_properties = [{"error": f"{type(exc).__name__}: {exc}"}]

source_files = sorted(path for path in source_root.rglob("*") if path.is_file())
(output_root / "source-manifest.txt").write_text(
    "\n".join(str(path.relative_to(source_root)) for path in source_files) + "\n",
    encoding="utf-8",
)

report = {
    "blender_version": bpy.app.version_string,
    "source_branch": "CapeSepias/blender-osm@release",
    "addon_packages": registered,
    "registered_import_and_osm_operators": operators,
    "scene_blosm_properties": scene_properties,
    "operator_count": len(operators),
    "probe_mode": "background; add-on operators and non-Panel classes registered",
    "compatibility_shims": [
        "Force Blender 2.80+ API path because upstream release misdetects Blender 4.0 minor version.",
        "Skip the optional realistic-material extension because it registers additional UI panels outside the importer API."
    ],
    "note": (
        "Read-only API probe. Sidebar panels were skipped because they are UI-only; "
        "no geographic data was downloaded and no game runtime files were changed."
    ),
}
(output_root / "report.json").write_text(
    json.dumps(report, indent=2, ensure_ascii=False) + "\n",
    encoding="utf-8",
)

print(json.dumps(report, indent=2, ensure_ascii=False))
if not any(item.get("registered") for item in registered):
    raise SystemExit("The Blender-OSM core could not be registered; see report above.")
