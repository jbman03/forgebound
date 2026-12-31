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


def ashen(im, k=1.0, warm=0):  # greens and sand become ash; oranges stay if asked
    out = im.copy(); px = out.load()
    for y in range(T):
        for x in range(T):
            r, g, b, a = px[x, y]
            if not a: continue
            l = (r * .3 + g * .5 + b * .2) * k
            px[x, y] = (min(255, int(l * .62 + warm)), min(255, int(l * .56)), min(255, int(l * .60)), a)
    return out


def dots(im, spots):
    out = im.copy(); px = out.load()
    for x, y, c in spots: px[x, y] = hexc(c)
    return out


ASHG = ashen(GRASS)
black = Image.new('RGBA', (T, T), hexc('#262b44')); p = black.load()
for (x0, y) in [(2, 4), (9, 10), (5, 13)]:
    for x in range(x0, x0 + 4): p[x % T, y] = hexc('#4a5270')
kiln = from_grid(['', '', '......oooo......', '.....oKKKko.....', '....oKKKKkko....', '...oKKKKKkkko...', '...oKKKKKkkko...', '..oKKKooooKkko..', '..oKKooEEookko..', '..oKKoEYYEokko..',
                  '.oKKKoEYYEokkko.', '.oKKKoEEEEokkko.', '.oooooooooooooo.'], {'o': '#262b44', 'K': '#6b6470', 'k': '#4d4858', 'E': '#f77622', 'Y': '#ffe066'}, ASHG.copy())
ash_path = DIRT.copy(); p = ash_path.load()
for y in range(T):
    for x in range(T): r, g, b, a = p[x, y]; p[x, y] = (int(r * .66), int(g * .76), int(b * .9), a)
tiles.update({
    'ash': ASHG, 'ash_tuft': ashen(kt(TOWN, 1), .92),
    'embers': dots(ASHG, [(3, 4, '#f77622'), (4, 4, '#e8432f'), (10, 9, '#f77622'), (11, 10, '#feae34'), (6, 13, '#e8432f'), (13, 3, '#a83a2a')]),
    'ash_path': ash_path, 'burnt_tree': over(ASHG, ashen(kt(TOWN, 4), .55)), 'ember_tree': over(ASHG, kt(TOWN, 3)), 'kiln': kiln,
    'slate_roof': kt(TOWN, 49), 'stone_house': kt(TOWN, 77), 'door2': kt(TOWN, 89), 'sign2': over(kt(TOWN, 77), kt(TOWN, 83)),
    'ash_rock': over(ASHG, ashen(kt(TOWN, 5), .8)), 'black_water': black,
})
TILE_ORDER = ['grass', 'flowers', 'dirt', 'water', 'tree', 'wall', 'roof', 'bridge', 'fence', 'rock', 'door', 'tent',
              'campfire', 'tall_grass', 'sign', 'stone', 'dark', 'rubble',
              'ash', 'ash_tuft', 'embers', 'ash_path', 'burnt_tree', 'ember_tree', 'kiln', 'slate_roof', 'stone_house', 'door2', 'sign2', 'ash_rock', 'black_water']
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


def toned(im, mr, mg, mb):  # keep the outline, push everything else toward one colour
    return recolor(im, [(lambda r, g, b: r + g + b > 170, lambda r, g, b: (min(255, int(r * mr)), min(255, int(g * mg)), min(255, int(b * mb))))])


wolf = from_grid(['', '....o..o........', '...oGooGo.......', '...oGGGGo.....oo', '..oGeGGGgo...oGo', 'ooGGGGGGgoo..oGo', 'okGGGGGGGGGoooGo', 'oWWWoGGGGGGGGggo', '.ooo.oWGGGGGGgo.',
                  '.....oWWGGGGGgo.', '......oWGGGGGgo.', '......oGgoooGgo.', '......oGgo.oGgo.', '......oGgo.oGgo.', '......oooo.oooo.'], {'o': '#262b44', 'G': '#9a93a6', 'g': '#6b6470', 'e': '#ffb13c', 'k': '#262b44', 'W': '#e8e2ea'})
coalback = toned(kt(DUN, 124), .62, .58, .66); px = coalback.load()
for x, y, c in [(7, 5, '#f77622'), (8, 6, '#ffe066'), (10, 7, '#f77622'), (6, 8, '#e8432f')]: px[x, y] = hexc(c)
MON2 = {'mon_wolf': wolf, 'mon_moth': toned(kt(DUN, 120), 1.15, .75, .35), 'mon_cinder': toned(kt(DUN, 122), 1.35, .62, .35), 'mon_coalback': coalback,
        'mon_hood': toned(kt(DUN, 111), .55, .6, 1.25), 'mon_wisp': toned(kt(DUN, 121), 1.2, .62, .3), 'mon_brask': toned(kt(DUN, 87), .95, .55, .45)}
dummy = from_grid(['......oooo......', '.....oSSSSo.....', '.....oSsSso.....', '.....oSSSso.....', '......oooo......', '..oooowwwwoooo..', '.oSSSSrSSrSSSSo.', '.osssSSrrSSssso.', '..ooooSrrSoooo..', '.....orSSro.....',
                   '.....oSSSso.....', '.....osssso.....', '......owwo......', '......owwo......', '.....owwwwo.....', '.....oooooo.....'], {'o': '#3f2832', 'S': '#f0cf8a', 's': '#d3a45c', 'w': '#8a5a3c', 'r': '#c0392b'})
MON2['mon_dummy'] = dummy
MON2['mon_golem'] = from_grid(['....oooooooo....', '...oKKKKKKKKo...', '...oKcKKKKcKo...', '...oKKKKKKKko...', '.oooKKccccKkooo.', 'oKKKoKKKKkkoKKKo', 'oKKkoKKcKkkoKkko', 'oKKkoKcKcKkoKkko', 'oKkkoKKcKkkoKkko', 'oKKoKKKcKKkkoKko', '.oooKKKKKKkkooo.', '...oKKkooKkko...', '...oKKko.oKkko..', '..oKKKko.oKkkko.', '..oKkkko.oKkkko.', '..oooooo.oooooo.'], {'o': '#262b44', 'K': '#8b93ad', 'k': '#5d6480', 'c': '#7af0f8'})
purple = lambda r, g, b: b > g + 25 and r > g
brown = lambda r, g, b: r > g + 40 and g > b + 10 and r < 215
NPCS = {
    'npc_maren': recolor(kt(DUN, 100), [(brown, lambda r, g, b: (int(r * .45), int(g * .7), min(255, int(r * .95))))]),
    'npc_tess': recolor(kt(DUN, 99), [(purple, lambda r, g, b: (min(255, int(r * 1.0)), int(b * .5), 40))]),
    'npc_oda': recolor(kt(DUN, 99), [(purple, lambda r, g, b: (int(r * .35), min(255, int(b * .95)), int(b * .6)))]),
    'npc_wren': recolor(kt(DUN, 112), [(lambda r, g, b: g > r + 20, lambda r, g, b: (int(g * .75), int(g * .5), int(g * .45)))]),
    'npc_nan': recolor(kt(DUN, 100), [(brown, lambda r, g, b: (min(255, int(r * 1.1)), int(g * .75), int(b * .6)))]),
    'npc_fenn': recolor(kt(DUN, 84), [(purple, lambda r, g, b: (int(r * .55), int(r * .55), int(r * .42)))]),
    'npc_hale': recolor(kt(DUN, 98), [(brown, lambda r, g, b: (int(r * .8 + 10), int(r * .8 + 10), int(r * .84 + 14)))]),
    'npc_ysra': recolor(kt(DUN, 99), [(purple, lambda r, g, b: (int(r * .25), int(b * .55), min(255, int(b * 1.1)))), (brown, lambda r, g, b: (int(r * .32), int(r * .3), int(r * .42)))]),
    'npc_pip': kt(DUN, 85), 'npc_corrin': kt(DUN, 86),
}
secret = shade(kt(TOWN, 5), 0.92); px = secret.load()
for x, y in [(4, 5), (9, 4), (11, 8), (6, 9)]:  # a few pale berries: the one bush that is different
    px[x, y] = hexc('#ffd1e8'); px[x + 1, y] = hexc('#e86a9a')
for name, im in MON2.items():
    add(name + '0', im); add(name + '1', bob(im)); frames[name] = frames[name + '0']
black_ore = recolor(ore, [(lambda r, g, b: r > 200 and b < 90, lambda r, g, b: (232, 67, 47)), (lambda r, g, b: b > r, lambda r, g, b: (int(r * .55), int(g * .5), int(b * .55)))])
for name, im in {'node_copper_ore': ore, 'node_blackiron_ore': black_ore, 'node_emberwood': toned(kt(TOWN, 106), 1.05, .62, .5), 'node_greenwood': kt(TOWN, 106), 'node_flax': flax, 'anvil': kt(DUN, 74), 'crate': kt(DUN, 89), 'board': kt(TOWN, 83),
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
