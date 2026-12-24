#!/usr/bin/env python3
"""Make the website version (for EdgeOne) from ios/Web/index.html.

The page normally carries everything inside one 5 MB file (that's what the iPhone app uses, offline).
For the website, the big parts go into their own files, so the page opens quickly and the browser
keeps the big files cached:
  prius-energy.html   the app itself (~0.4 MB)
  three.js gltf.js    3D car code     (loaded when the 3D car card is shown)
  leaflet.js maplibre.js  map code    (loaded when a map is shown)
  prius.glb           the 3D Prius model
usage: python3 tools/make_web.py [out folder]   (default: dist/web)
"""
import base64, os, re, sys

here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, '..', 'ios', 'Web', 'index.html')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'dist', 'web')
os.makedirs(out, exist_ok=True)
html = open(src, encoding='utf-8').read()

libs = [  # file, a line that only that library's script block contains
    ('three.js', 'Copyright 2010-2023 Three.js Authors'),
    ('gltf.js', 'window.GLTFLoader = GLTFLoader;'),
    ('leaflet.js', 'Leaflet 1.9.4, a JS library for interactive maps'),
    ('maplibre.js', 'MapLibre GL JS'),
]
for name, mark in libs:
    found = [m for m in re.finditer(r'<script>([\s\S]*?)</script>\n?', html) if mark in m.group(1)]
    assert len(found) == 1, f'{name}: expected one script block, found {len(found)}'
    m = found[0]
    open(os.path.join(out, name), 'w', encoding='utf-8').write(m.group(1))
    html = html[:m.start()] + html[m.end():]

m = re.search(r'<script type="application/octet-stream" id="priusGlb">([\s\S]*?)</script>', html)
assert m, 'the 3D model block is missing'
open(os.path.join(out, 'prius.glb'), 'wb').write(base64.b64decode(m.group(1).strip()))
html = html[:m.start()] + '<script type="application/octet-stream" id="priusGlb" data-src="prius.glb"></script>' + html[m.end():]

open(os.path.join(out, 'prius-energy.html'), 'w', encoding='utf-8').write(html)
# icons and the install file (web-extra/)
import shutil
extra = os.path.join(here, '..', 'web-extra')
for f in os.listdir(extra):
    shutil.copy(os.path.join(extra, f), os.path.join(out, f))
for f in sorted(os.listdir(out)):
    print(f'{f:22} {os.path.getsize(os.path.join(out, f)) / 1024:8.0f} KB')
