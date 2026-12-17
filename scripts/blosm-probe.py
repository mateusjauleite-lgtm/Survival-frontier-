"""Read-only Blender-OSM release probe; run under Xvfb to provide UI registration context."""
from __future__ import annotations
import json
import sys
from pathlib import Path
import bpy

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(args) != 2:
    raise SystemExit('Usage: blender --background --python blosm-probe.py -- SOURCE_DIR OUTPUT_DIR')
source_root, output_root = (Path(value).resolve() for value in args)
output_root.mkdir(parents=True, exist_ok=True)

init_files = sorted(source_root.rglob('__init__.py'))
addon_roots = []
for init_file in init_files:
    try:
        source = init_file.read_text(encoding='utf-8', errors='replace')
    except OSError:
        continue
    if 'bl_info' in source:
        addon_roots.append(init_file.parent)
if not addon_roots:
    raise SystemExit('No Blender add-on package (__init__.py with bl_info) found in release source.')

installed = []
for addon_root in addon_roots:
    module_name = addon_root.name
    parent = str(addon_root.parent)
    if parent not in sys.path:
        sys.path.insert(0, parent)
    try:
        bpy.ops.preferences.addon_enable(module=module_name)
        installed.append({'module': module_name, 'path': str(addon_root), 'enabled': True})
    except Exception as exc:
        installed.append({'module': module_name, 'path': str(addon_root), 'enabled': False, 'error': f'{type(exc).__name__}: {exc}'})

operators = []
for category_name in dir(bpy.ops):
    category = getattr(bpy.ops, category_name)
    for operator_name in dir(category):
        if any(token in operator_name.lower() for token in ('osm', 'blosm', 'terrain', 'import')):
            operator = getattr(category, operator_name)
            try:
                rna = operator.get_rna_type()
                properties = []
                for prop in rna.properties:
                    if prop.identifier == 'rna_type':
                        continue
                    item = {'name': prop.identifier, 'type': prop.type}
                    if hasattr(prop, 'default'):
                        try:
                            item['default'] = prop.default
                        except Exception:
                            pass
                    properties.append(item)
                operators.append({'id': f'bpy.ops.{category_name}.{operator_name}', 'name': rna.name, 'description': rna.description, 'properties': properties})
            except Exception:
                continue

source_files = sorted(path for path in source_root.rglob('*') if path.is_file())
(output_root / 'source-manifest.txt').write_text('\n'.join(str(path.relative_to(source_root)) for path in source_files) + '\n', encoding='utf-8')
report = {
    'blender_version': bpy.app.version_string,
    'source_branch': 'CapeSepias/blender-osm@release',
    'addon_packages': installed,
    'registered_import_and_osm_operators': operators,
    'operator_count': len(operators),
    'note': 'Read-only API probe only: no geographic data was downloaded and no game runtime files were changed.'
}
(output_root / 'report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
if not any(item['enabled'] for item in installed):
    raise SystemExit('The Blender-OSM add-on could not be enabled; see report.json.')
print(json.dumps(report, indent=2, ensure_ascii=False))
