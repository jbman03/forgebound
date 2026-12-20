"""Generates Forgebound's original placeholder pixel art (CC0, made for this game).
Run: python3 tools/make-art.py  -> assets/tiles.png, assets/sprites.png, assets/manifest.json"""
import json, random
from PIL import Image

T = 16
random.seed(1220)

def hexc(h):
    h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) + (255,)

def blank(): return Image.new('RGBA', (T, T), (0, 0, 0, 0))

def noise_fill(base, spots, density=0.18):
    im = Image.new('RGBA', (T, T), hexc(base)); px = im.load()
    for y in range(T):
        for x in range(T):
            if random.random() < density: px[x, y] = hexc(random.choice(spots))
    return im

def from_grid(rows, pal, im=None):
    im = im or blank(); px = im.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.' and ch in pal: px[x, y] = hexc(pal[ch])
    return im

GRASS = ('#5a9a3c', ['#4e8a34', '#68aa46', '#5f9f40'])
def grass(): return noise_fill(*GRASS)

tiles = {}
tiles['grass'] = grass()
f = grass()
for (x, y, c) in [(3, 4, '#f2e27a'), (10, 9, '#e86a8a'), (6, 12, '#ffffff'), (12, 3, '#f2e27a'), (2, 10, '#9ad0ff')]:
    from_grid(['.c.', 'cyc', '.c.'], {'c': c, 'y': '#f7c948'}, f) if False else None
    p = f.load(); p[x, y] = hexc(c); p[x+1, y] = hexc(c); p[x, y+1] = hexc(c); p[x+1, y+1] = hexc('#f7c948')
tiles['flowers'] = f
tiles['dirt'] = noise_fill('#b8925a', ['#a7804b', '#c9a46a', '#9c7543'], 0.22)
w = noise_fill('#3b7dd8', ['#4a8ce6', '#336fc4'], 0.15); p = w.load()
for y in (4, 11):
    for x in range(2, 7): p[x + (y % 3), y] = hexc('#9cc8ff')
tiles['water'] = w
tiles['tree'] = from_grid([
    '................', '......gggg......', '....gGGGGGGg....', '...gGGGgGGGGg...', '..gGGgGGGGgGGg..',
    '..gGGGGGGGGGGg..', '.gGGgGGGGGGgGGg.', '.gGGGGGgGGGGGGg.', '..gGGGGGGGgGGg..', '..ggGGGGGGGGgg..',
    '....ggGGGGgg....', '......bBBb......', '......bBBb......', '......bBBb......', '.....bbBBbb.....', '................'],
    {'g': '#2e6b2a', 'G': '#3f8a37', 'b': '#5a3a22', 'B': '#7a5232'}, grass())
tiles['wall'] = from_grid([
    'ssssssssssssssss', 'sWWWWWWsWWWWWWWs', 'sWWWWWWsWWWWWWWs', 'ssssssssssssssss', 'sWWWsWWWWWWWsWWs', 'sWWWsWWWWWWWsWWs',
    'ssssssssssssssss', 'sWWWWWWsWWWWWWWs', 'sWWWWWWsWWWWWWWs', 'ssssssssssssssss', 'sWWWsWWWWWWWsWWs', 'sWWWsWWWWWWWsWWs',
    'ssssssssssssssss', 'sWWWWWWsWWWWWWWs', 'sWWWWWWsWWWWWWWs', 'ssssssssssssssss'], {'s': '#8c7a66', 'W': '#d8c7a8'})
tiles['roof'] = from_grid(['RRRRRRRRRRRRRRRR', 'rrrrrrrrrrrrrrrr'] * 8, {'R': '#a8432f', 'r': '#7e2f22'})
tiles['bridge'] = from_grid(['pppppppppppppppp', 'PPPPPPPPPPPPPPPP', 'PPPPPPPPPPPPPPPP', 'pppppppppppppppp'] * 4,
                            {'p': '#6b4a2b', 'P': '#9b6e40'})
tiles['fence'] = from_grid(['................', '..f.....f.....f.', '.fFf...fFf...fFf', 'ffFffffffFfffffF', 'FFFFFFFFFFFFFFFF',
    '.fFf...fFf...fFf', '.fFf...fFf...fFf', 'ffFffffffFfffffF', 'FFFFFFFFFFFFFFFF', '.fFf...fFf...fFf', '.fFf...fFf...fFf',
    '.fFf...fFf...fFf', '................', '................', '................', '................'],
    {'f': '#5a3a22', 'F': '#8a5e36'}, grass())
tiles['rock'] = from_grid(['................', '................', '................', '.....kkkkk......', '....kKKKKKkk....',
    '...kKKLLKKKKk...', '...kKLLKKKKKk...', '..kKKKKKKKKKKk..', '..kKKKKKKKKKKk..', '..kkKKKKKKKKkk..', '...kkkkkkkkkk...',
    '................', '................', '................', '................', '................'],
    {'k': '#5e5e66', 'K': '#8a8a94', 'L': '#b4b4be'}, grass())
tiles['door'] = from_grid(['ssssssssssssssss', 'sWWWWddddddWWWWs', 'sWWWdDDDDDDdWWWs', 'sWWWdDDDDDDdWWWs', 'sWWWdDDDDDDdWWWs',
    'sWWWdDDDDDDdWWWs', 'sWWWdDDDDDDdWWWs', 'sWWWdDDDDyDdWWWs', 'sWWWdDDDDDDdWWWs', 'sWWWdDDDDDDdWWWs', 'sWWWdDDDDDDdWWWs',
    'sWWWdDDDDDDdWWWs', 'sWWWdDDDDDDdWWWs', 'sWWWdDDDDDDdWWWs', 'sWWWdDDDDDDdWWWs', 'ssssddddddddssss'],
    {'s': '#8c7a66', 'W': '#d8c7a8', 'd': '#4a2e1a', 'D': '#7a4a2a', 'y': '#f7c948'})
tiles['tent'] = from_grid(['.......tt.......', '......tTTt......', '.....tTTTTt.....', '....tTTTTTTt....', '....tTTTTTTt....',
    '...tTTTddTTTt...', '...tTTddddTTt...', '..tTTTddddTTTt..', '..tTTddddddTTt..', '.tTTTddddddTTTt.', '.tTTdddddddTTTt.',
    'tttttttttttttttt', '................', '................', '................', '................'],
    {'t': '#6e5a3a', 'T': '#a89060', 'd': '#2a2018'}, tiles['dirt'].copy())
tiles['campfire'] = from_grid(['................', '................', '................', '.......o........', '......oOo.......',
    '.....oOYOo......', '.....oOYYOo.....', '....oOYYYOo.....', '....oOYYYYOo....', '.....oOOOOo.....', '...ll.llll.ll...',
    '....llllllll....', '...kk.kkkk.kk...', '................', '................', '................'],
    {'o': '#c8401e', 'O': '#f08a24', 'Y': '#ffe066', 'l': '#6b4a2b', 'k': '#6a6a70'}, tiles['dirt'].copy())
tg = grass(); p = tg.load()
for x in range(0, 16, 3):
    for y in range(6, 15):
        if (y + x) % 2 == 0: p[x, y] = hexc('#3d7a2a')
        p[x, 5 + (x % 2)] = hexc('#7cbc52')
tiles['tall_grass'] = tg
tiles['sign'] = from_grid(['ssssssssssssssss', 'sWWWWWWWWWWWWWWs', 'sWbbbbbbbbbbbbWs', 'sWbIIIIIIIIIIbWs', 'sWbIyyIyyIyyIbWs',
    'sWbIIIIIIIIIIbWs', 'sWbbbbbbbbbbbbWs', 'sWWWWWWbbWWWWWWs', 'ssssssssssssssss', 'sWWWsWWWWWWWsWWs', 'sWWWsWWWWWWWsWWs',
    'ssssssssssssssss', 'sWWWWWWsWWWWWWWs', 'sWWWWWWsWWWWWWWs', 'ssssssssssssssss', 'sWWWsWWWWWWWsWWs'],
    {'s': '#8c7a66', 'W': '#d8c7a8', 'b': '#5a3a22', 'I': '#c9a46a', 'y': '#3a2a1a'})

TILE_ORDER = ['grass', 'flowers', 'dirt', 'water', 'tree', 'wall', 'roof', 'bridge', 'fence', 'rock', 'door', 'tent',
              'campfire', 'tall_grass', 'sign']
sheet = Image.new('RGBA', (T * len(TILE_ORDER), T))
for i, k in enumerate(TILE_ORDER): sheet.paste(tiles[k], (i * T, 0))
sheet.save('assets/tiles.png')

# ---- characters & monsters (16x16, frames: down0 down1 up0 up1 side0 side1) ----
HERO = {
 'down': ['.....hhhhh......', '....hhhhhhh.....', '....hSSSSSh.....', '....SeSSeSS.....', '....SSSSSSS.....', '.....SSSSS......',
          '...aAAAAAAAa....', '..SaACCCCCAaS...', '..SaACCCCCAaS...', '..S.ACCCCCA.S...', '....AbbbbbA.....', '....LLL.LLL.....',
          '....LLL.LLL.....', '....LL...LL.....', '...BBB...BBB....', '................'],
 'up':   ['.....hhhhh......', '....hhhhhhh.....', '....hhhhhhh.....', '....hhhhhhh.....', '....SSSSSSS.....', '.....SSSSS......',
          '...aAAAAAAAa....', '..SaAAAAAAAaS...', '..SaAAAAAAAaS...', '..S.AAAAAAA.S...', '....AbbbbbA.....', '....LLL.LLL.....',
          '....LLL.LLL.....', '....LL...LL.....', '...BBB...BBB....', '................'],
 'side': ['.....hhhhh......', '....hhhhhhh.....', '....hhhSSSS.....', '....hhSSSeS.....', '....hSSSSSS.....', '.....SSSSS......',
          '....aAAAAAa.....', '....aACCCAa.....', '....aACCCAaS....', '....aACCCAa.....', '.....AbbbA......', '.....LLLLL......',
          '.....LLLLL......', '.....LL.LL......', '....BBB.BBB.....', '................'],
}
def walk(rows, shift):
    if not shift: return rows
    r = list(rows); r[13] = r[13].replace('LL...LL', '.LL.LL.') if 'LL...LL' in r[13] else r[13].replace('LL.LL', 'L..LL')
    r[14] = r[14].replace('BBB...BBB', '.BBB.BBB.') if 'BBB...BBB' in r[14] else r[14].replace('BBB.BBB', 'BB..BBB')
    return r

CLASS_PAL = {
 'warrior': {'A': '#8a8f9a', 'a': '#5e626b', 'C': '#b8434a'},
 'ranger':  {'A': '#3f6b34', 'a': '#2c4c25', 'C': '#8a6a3a'},
 'mage':    {'A': '#3c3f9a', 'a': '#26286b', 'C': '#7a6ad8'},
 'cleric':  {'A': '#e8e2d0', 'a': '#b8ae90', 'C': '#f2c94c'},
 'rogue':   {'A': '#3a3440', 'a': '#221e26', 'C': '#6b2f3a'},
 'warden':  {'A': '#6b5a2e', 'a': '#4a3e1e', 'C': '#4e8a5a'},
}
BASE = {'h': '#5a3a22', 'S': '#f0c8a0', 'e': '#202020', 'b': '#5a3a22', 'L': '#4a4038', 'B': '#2a2018'}

frames, images = {}, []
def add(name, im):
    frames[name] = len(images); images.append(im)

for cls, pal in CLASS_PAL.items():
    P = {**BASE, **pal}
    for d in ('down', 'up', 'side'):
        for i in (0, 1):
            add(f'hero_{cls}_{d}{i}', from_grid(walk(HERO[d], i), P))
    frames[f'hero_{cls}'] = frames[f'hero_{cls}_down0']

MON = {
 'mon_rat': (['................', '................', '................', '................', '................', '................',
             '.........ee.....', '....bbbbbebb....', '..bbbbbbbbbbbk..', '.bbBBBBBBbbbbbn.', 'tbbBBBBBBbbbbb..', 't.bbbbbbbbbbb...',
             '...ff..ff..ff...', '................', '................', '................'],
            {'b': '#8a7a6a', 'B': '#a89888', 'e': '#d88a8a', 'k': '#202020', 'n': '#e8a0a0', 't': '#c89090', 'f': '#5a4a3a'}),
 'mon_slime': (['................', '................', '................', '................', '................', '......gggg......',
               '....gGGGGGGg....', '...gGWGGGGGGg...', '..gGWWGGGGGGGg..', '..gGGkGGGGkGGg..', '.gGGGkGGGGkGGGg.', '.gGGGGGGGGGGGGg.',
               '.gGGGGGmmGGGGGg.', '..gggggggggggg..', '................', '................'],
              {'g': '#3a8a5a', 'G': '#6ad08a', 'W': '#d8ffe0', 'k': '#102018', 'm': '#204a30'}),
 'mon_boar': (['................', '................', '................', '........ss......', '...bbbbbbsbb....', '..bbbbbbbbbbbb..',
              '.sbBBBBBBBbbebb.', 'sbbBBBBBBBbbbbbn', '.bbBBBBBBBbbbbwn', '.bbbbbbbbbbbbb..', '..bbbbbbbbbbb...', '..ff.ff..ff.ff..',
              '..ff.ff..ff.ff..', '................', '................', '................'],
             {'b': '#6a4a2e', 'B': '#8a643e', 's': '#c8b070', 'e': '#202020', 'n': '#c89070', 'w': '#f0f0e0', 'f': '#3a2a1a'}),
 'mon_bandit': (['................', '.....hhhhh......', '....hhhhhhh.....', '....mmmmmmm.....', '....SeSSeSS.....', '.....SSSSS......',
                '...vVVVVVVVv....', '..SvVCCCCCVvS..k', '..SvVCCCCCVvS.k.', '..S.VCCCCCV.Sk..', '....VbbbbbV..k..', '....LLL.LLL.....',
                '....LLL.LLL.....', '....LL...LL.....', '...BBB...BBB....', '................'],
               {**BASE, 'm': '#3a3a3a', 'V': '#5a4a3a', 'v': '#3a2e22', 'C': '#7a6a4a', 'k': '#b8b8c0'}),
}
for name, (rows, pal) in MON.items():
    add(name + '0', from_grid(rows, pal))
    bob = ['................'] + rows[:-1]
    add(name + '1', from_grid(bob, pal))
    frames[name] = frames[name + '0']

cols = 8; rows_n = (len(images) + cols - 1) // cols
sp = Image.new('RGBA', (cols * T, rows_n * T))
for i, im in enumerate(images): sp.paste(im, ((i % cols) * T, (i // cols) * T))
sp.save('assets/sprites.png')

manifest = {
    'tiles': {'key': 'tiles', 'file': 'assets/tiles.png', 'frameW': T, 'frameH': T, 'order': TILE_ORDER},
    'sheets': [{'key': 'sprites', 'file': 'assets/sprites.png', 'frameW': T, 'frameH': T}],
    'frames': frames,
}
json.dump(manifest, open('assets/manifest.json', 'w'), indent=1)
print('tiles', len(TILE_ORDER), 'sprite frames', len(images))
