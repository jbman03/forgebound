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

def tint(im):  # rift floor: cold and dark
    out = im.copy(); px = out.load()
    for y in range(T):
        for x in range(T):
            r, g, b, a = px[x, y]; l = (r + g + b) / 3; px[x, y] = (int(l * .34), int(l * .32), int(l * .62), 255)
    return out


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
    'stone': kt(DUN, 40), 'dark': tint(kt(DUN, 0)), 'rubble': tint(over(kt(DUN, 0), kt(DUN, 24))),
}
TILE_ORDER = ['grass', 'flowers', 'dirt', 'water', 'tree', 'wall', 'roof', 'bridge', 'fence', 'rock', 'door', 'tent',
              'campfire', 'tall_grass', 'sign', 'stone', 'dark', 'rubble']
sheet = Image.new('RGBA', (T * len(TILE_ORDER), T))
for i, k in enumerate(TILE_ORDER): sheet.paste(tiles[k], (i * T, 0))
sheet.save('assets/tiles.png')

# --- characters and monsters: Kenney Tiny Dungeon (front-facing; walk = 1px bob) ---
HEROES = {'warrior': 97, 'ranger': 112, 'mage': 84, 'cleric': 100, 'rogue': 98, 'warden': 87}
MONSTERS = {'mon_rat': 123, 'mon_slime': 108, 'mon_spider': 122, 'mon_bandit': 111, 'mon_ogre': 109, 'mon_bat': 120, 'mon_shade': 121, 'mon_vorl': 110, 'mon_mimic': 92}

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

# --- gathering spots, the anvil and gear icons ---
OUT = '#3e2731'
ore = kt(TOWN, 5); px = ore.load()
for y in range(T):
    for x in range(T):  # recolour the round bush into a grey boulder
        r, g, b, a = px[x, y]
        if a and g > r and g > b: px[x, y] = hexc('#8b93af' if g > 180 else '#5a6988')
for x, y in [(5, 5), (6, 5), (6, 6), (10, 7), (10, 8), (11, 8), (6, 10), (7, 10), (7, 11)]: px[x, y] = hexc('#f77622')
flax = from_grid(['', '', '....b...b.......', '...bBb.bBb......', '....b...b..b....', '....g...g.bBb...', '.b..g...g..b....', 'bBb.gg.gg..g....',
                  '.b...g.g...g....', '.g...g.g..gg....', '.gg..g.g.gg.....', '..gg.ggggg......', '...gggggg.......', '....ggg.........'],
                 {'b': '#4d65f0', 'B': '#c8d4ff', 'g': '#1e6f3a'})
helm = from_grid(['', '', '.....oooooo.....', '....oLLLLlgo....', '...oLLLllllgo...', '...oLlllllggo...', '...oLlllllggo...', '...ollooooggo...',
                  '...oloddddogo...', '...oloddddogo...', '...oloddddogo...', '...oooddddooo...'], {'o': OUT, 'L': '#ffffff', 'l': '#c0cbdc', 'g': '#8b9bb4', 'd': '#262b44'})
vest = from_grid(['', '...ooo....ooo...', '..oBBbo..obbbo..', '.oBBbbboobbbbbo.', '.oBbbbbbbbbbbbo.', '..oobbbYYbbboo..', '...obbbbbbbbo...',
                  '...oBbbYYbbdo...', '...oBbbbbbbdo...', '...oBbbYYbbdo...', '...oBbbbbbbdo...', '...oddddddddo...', '....oooooooo....'],
                 {'o': OUT, 'B': '#e4a672', 'b': '#b86f50', 'd': '#743f39', 'Y': '#feae34'})
boots = from_grid(['', '', '..oooo..oooo....', '..oBbo..oBbo....', '..oBbo..oBbo....', '..oBbo..oBbo....', '..oBbo..oBbo....', '..oBbboooBbbooo.',
                   '..obbbbbobbbbbo.', '..odddddoddddDo.', '..ooooooooooooo.'], {'o': OUT, 'B': '#e4a672', 'b': '#b86f50', 'd': '#743f39', 'D': '#743f39'})
charm = from_grid(['', '...o......o.....', '...o......o.....', '....o....o......', '....o....o......', '.....o..o.......', '......oo........', '.....oooo.......',
                   '....oYYYYo......', '...oYGGGGYo.....', '...oYGWgGYo.....', '...oYGggGYo.....', '...oYGGGGYo.....', '....oYYYYo......', '.....oooo.......'],
                  {'o': OUT, 'Y': '#feae34', 'G': '#2ce8a5', 'g': '#1a9f73', 'W': '#ffffff'})
dice = from_grid(['', '..oooooooooooo..', '.oWWWWWWWWWWWWo.', '.oWkkWWWWWWkkwo.', '.oWkkWWWWWWkkwo.', '.oWWWWWWWWWWWwo.', '.oWWWWWWWWWWWwo.', '.oWWWWWkkWWWWwo.',
                  '.oWWWWWkkWWWWwo.', '.oWWWWWWWWWWWwo.', '.oWWWWWWWWWWWwo.', '.oWkkWWWWWWkkwo.', '.oWkkWWWWWWkkwo.', '.oWwwwwwwwwwwwo.', '..oooooooooooo..'],
                 {'o': OUT, 'W': '#ffffff', 'w': '#c0cbdc', 'k': '#262b44'})
book = from_grid(['', '', '..oooooooooo....', '.oPPPPPPPPPPo...', '.oPpppYYpppPo...', '.oPppYYYYppPo...', '.oPpppYYpppPo...', '.oPppppppppPo...', '.oPppppppppPo...', '.oPPPPPPPPPPo...',
                  '.owwwwwwwwwwo...', '.oWWWWWWWWWWo...', '..oooooooooo....'], {'o': OUT, 'P': '#5a4bb5', 'p': '#7a68d8', 'Y': '#feae34', 'w': '#c0cbdc', 'W': '#ffffff'})


def hue(im):  # red potion -> orange
    out = im.copy(); px = out.load()
    for y in range(T):
        for x in range(T):
            r, g, b, a = px[x, y]
            if a and r > 190 and g < 120: px[x, y] = (254, 160 if g > 70 else 130, 40, a)
    return out


def recolor(im, pairs):  # swap close colours: [(match test, new colour maker)]
    out = im.copy(); px = out.load()
    for y in range(T):
        for x in range(T):
            r, g, b, a = px[x, y]
            for test, make in pairs:
                if a and test(r, g, b): px[x, y] = make(r, g, b) + (a,); break
    return out


purple = lambda r, g, b: b > g + 25 and r > g
brown = lambda r, g, b: r > g + 40 and g > b + 10 and r < 215
NPCS = {
    'npc_maren': recolor(kt(DUN, 100), [(brown, lambda r, g, b: (int(r * .45), int(g * .7), min(255, int(r * .95))))]),
    'npc_tess': recolor(kt(DUN, 99), [(purple, lambda r, g, b: (min(255, int(r * 1.0)), int(b * .5), 40))]),
    'npc_oda': recolor(kt(DUN, 99), [(purple, lambda r, g, b: (int(r * .35), min(255, int(b * .95)), int(b * .6)))]),
    'npc_pip': kt(DUN, 85), 'npc_corrin': kt(DUN, 86),
}
secret = shade(kt(TOWN, 5), 0.92); px = secret.load()
for x, y in [(4, 5), (9, 4), (11, 8), (6, 9)]:  # a few pale berries: the one bush that is different
    px[x, y] = hexc('#ffd1e8'); px[x + 1, y] = hexc('#e86a9a')
for name, im in {'node_copper_ore': ore, 'node_greenwood': kt(TOWN, 106), 'node_flax': flax, 'anvil': kt(DUN, 74), 'crate': kt(DUN, 89), 'board': kt(TOWN, 83),
                 'icon_sword': kt(DUN, 104), 'icon_bow': kt(TOWN, 118), 'icon_staff': kt(DUN, 129), 'icon_mace': kt(DUN, 117),
                 'icon_dagger': kt(DUN, 103), 'icon_spear': kt(DUN, 131), 'icon_head': helm, 'icon_body': vest,
                 'icon_feet': boots, 'icon_charm': charm, 'icon_dice': dice, **NPCS, 'gate_closed': kt(DUN, 45), 'gate_open': kt(DUN, 9), 'rift_gate': kt(DUN, 20), 'secret_bush': secret, 'cauldron': kt(DUN, 82),
                 'icon_shield1': kt(DUN, 101), 'icon_shield2': kt(DUN, 102), 'icon_parry': kt(DUN, 105), 'icon_quiver': kt(TOWN, 119), 'icon_book': book,
                 'icon_hp1': kt(DUN, 127), 'icon_mp1': kt(DUN, 128), 'icon_cure': kt(DUN, 126), 'icon_smoke': kt(TOWN, 105), 'icon_stone': kt(DUN, 113),
                 'icon_troll': kt(DUN, 114), 'icon_might': hue(kt(DUN, 115)), 'icon_hp2': kt(DUN, 115), 'icon_mp2': kt(DUN, 116)}.items(): add(name, im)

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
