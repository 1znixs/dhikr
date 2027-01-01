"""Draws icons/: the moon of icon-512.png in every color runtime.js can ask for (iconMoons).
Needs Pillow and node. Run from the repo folder: python3 tools/make-icons.py"""
import json, pathlib, subprocess
from PIL import Image

root = pathlib.Path(__file__).resolve().parent.parent
src = (root / 'runtime.js').read_text(encoding='utf-8')
code = src[src.index('const BASE ='):src.index('let themeMap =')] + src[src.index('const ICON_CACHE'):src.index('const rgb =')]
js = code + '\nconsole.log(JSON.stringify({ d: iconMoons(false), l: iconMoons(true) }))'
moons = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)

# 16 steps from background (0) to moon (15), taken from the red channel of the gold icon
steps = Image.open(root / 'icon-512.png').convert('RGB').getchannel(0).point(lambda r: round(min(1, r / 0xC0) * 15))
out = root / 'icons'
out.mkdir(exist_ok=True)
for old in out.glob('*.png'):
    old.unlink()
for mode, back in (('d', 0), ('l', 255)):
    for hexa in moons[mode]:
        fg = [int(hexa[i:i + 2], 16) for i in (1, 3, 5)]
        im = Image.frombytes('P', steps.size, steps.tobytes())
        im.putpalette([round(back + (c - back) * k / 15) for k in range(16) for c in fg])
        im.save(out / f'{mode}-{hexa[1:].lower()}.png', bits=4, optimize=False)
