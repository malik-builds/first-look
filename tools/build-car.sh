#!/bin/sh
# Rebuilds assets/car.glb from the source model. Needs Blender and tools/src-assets/kiri86.glb (see CREDITS.md).
set -e; cd "$(dirname "$0")/.."
blender -b --python tools/build_car.py -- $1 | grep -E "^(TRIS|SHADOW|Traceback|[A-Za-z]*Error)" || true
npx gltf-transform optimize tools/src-assets/car_raw.glb assets/car.glb --compress meshopt --texture-compress webp --texture-size 1024 --join false --flatten false --instance false --palette false --simplify false | tail -1
