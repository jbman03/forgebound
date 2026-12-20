"""Builds Forgebound's art sheets.
Most tiles and every character/monster come from Kenney's CC0 packs (assets/vendor/kenney).
Water, bridge, tent and campfire are original pixel art drawn here (CC0), since the packs have none.
Run: python3 tools/make-art.py  -> assets/tiles.png, assets/sprites.png, assets/manifest.json"""
import json, random
from PIL import Image

T = 16
random.seed(1220)

TOWN = Image.open('assets/vendor/kenney/tiny-town_tilemap_packed.png').convert('RGBA')
DUN = Image.open('assets/vendor/kenney/tiny-dungeon_tilemap_packed.png').convert('RGBA')


def kt(sheet, i):
    return sheet.crop(((i % 12) * T, (i // 12) * T, (i % 12) * T + T, (i // 12) * T + T))


def over(base, top):
    b = base.copy(); b.alpha_composite(top); return b


def hexc(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def from_grid(rows, pal, im=None):
    im = im or Image.new('RGBA', (T, T), (0, 0, 0, 0)); px = im.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in pal: px[x, y] = hexc(pal[ch])
    return im


GRASS, DIRT = kt(TOWN, 0), kt(TOWN, 25)


def shade(im, factor=0.72):
    # Kenney trees/bushes share the grass green; darken their greens so they read on grass.
    out = im.copy(); px = out.load()
    for y in range(T):
        for x in range(T):
            r, g, b, a = px[x, y]
            if a and g > r and g > b: px[x, y] = (int(r * factor), int(g * factor), int(b * factor), a)
    return out

# --- original tiles (match Kenney's palette and dark outline style) ---
water = Image.new('RGBA', (T, T), hexc('#4d9be6')); p = water.load()
for (x0, y) in [(2, 4), (9, 10), (5, 13)]:
    for x in range(x0, x0 + 4): p[x % T, y] = hexc('#8fd3ff')
bridge = from_grid(['oooooooooooooooo', 'pPPPPPPPPPPPPPPp', 'pPPPPPPPPPPPPPPp', 'pppppppppppppppp'] * 4,
                   {'o': '#3e2731', 'p': '#a0623b', 'P': '#d38c52'})
tent = from_grid(['.......oo.......', '......oTTo......', '.....oTTTTo.....', '....oTTTTTTo....', '....oTTTTTTo....',
                  '...oTTTddTTTo...', '...oTTddddTTo...', '..oTTTddddTTTo..', '..oTTddddddTTo..', '.oTTTddddddTTTo.',
                  '.oTTdddddddTTTo.', 'oooooooooooooooo'], {'o': '#3e2731', 'T': '#c9a46a', 'd': '#3e2731'}, DIRT.copy())
fire = from_grid(['................', '................', '................', '.......o........', '......oOo.......',
                  '.....oOYOo......', '.....oOYYOo.....', '....oOYYYOo.....', '....oOYYYYOo....', '.....oOOOOo.....',
                  '...ll.llll.ll...', '....llllllll....', '...kk.kkkk.kk...'],
                 {'o': '#e8432f', 'O': '#ff9a3c', 'Y': '#ffe066', 'l': '#a0623b', 'k': '#8a8f9a'}, DIRT.copy())

tiles = {
    'grass': GRASS,
    'flowers': kt(TOWN, 2),
    'dirt': DIRT,
    'water': water,
    'tree': over(GRASS, shade(kt(TOWN, 4))),
    'wall': kt(TOWN, 73),
    'roof': kt(TOWN, 53),
    'bridge': bridge,
    'fence': over(GRASS, kt(TOWN, 81)),
    'rock': over(GRASS, shade(kt(TOWN, 5), 0.8)),
    'door': kt(TOWN, 85),
    'tent': tent,
    'campfire': fire,
    'tall_grass': kt(TOWN, 1),
    'sign': over(kt(TOWN, 73), kt(TOWN, 83)),
}
TILE_ORDER = ['grass', 'flowers', 'dirt', 'water', 'tree', 'wall', 'roof', 'bridge', 'fence', 'rock', 'door', 'tent',
              'campfire', 'tall_grass', 'sign']
sheet = Image.new('RGBA', (T * len(TILE_ORDER), T))
for i, k in enumerate(TILE_ORDER): sheet.paste(tiles[k], (i * T, 0))
sheet.save('assets/tiles.png')

# --- characters and monsters: Kenney Tiny Dungeon (front-facing; walk = 1px bob) ---
HEROES = {'warrior': 97, 'ranger': 112, 'mage': 84, 'cleric': 100, 'rogue': 98, 'warden': 87}
MONSTERS = {'mon_rat': 123, 'mon_slime': 108, 'mon_spider': 122, 'mon_bandit': 111}

frames, images = {}, []


def add(name, im):
    frames[name] = len(images); images.append(im)


def bob(im):
    b = Image.new('RGBA', (T, T), (0, 0, 0, 0)); b.paste(im.crop((0, 0, T, T - 1)), (0, 1)); return b


for cls, idx in HEROES.items():
    base = kt(DUN, idx)
    for d in ('down', 'up', 'side'):
        add(f'hero_{cls}_{d}0', base)
        add(f'hero_{cls}_{d}1', bob(base))
    frames[f'hero_{cls}'] = frames[f'hero_{cls}_down0']

for name, idx in MONSTERS.items():
    base = kt(DUN, idx)
    add(name + '0', base); add(name + '1', bob(base))
    frames[name] = frames[name + '0']

cols = 8; rows_n = (len(images) + cols - 1) // cols
sp = Image.new('RGBA', (cols * T, rows_n * T))
for i, im in enumerate(images): sp.paste(im, ((i % cols) * T, (i // cols) * T))
sp.save('assets/sprites.png')

json.dump({
    'tiles': {'key': 'tiles', 'file': 'assets/tiles.png', 'frameW': T, 'frameH': T, 'order': TILE_ORDER},
    'sheets': [{'key': 'sprites', 'file': 'assets/sprites.png', 'frameW': T, 'frameH': T}],
    'frames': frames,
}, open('assets/manifest.json', 'w'), indent=1)
print('tiles', len(TILE_ORDER), 'sprite frames', len(images))
