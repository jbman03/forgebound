// Pure encounter rules for the world map (no Phaser).
const DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export function classifyEncounter({ player, monster, playerAttacked }) {
  const [fx, fy] = DIR[player.facing] || DIR.down;
  const dx = monster.x - player.x, dy = monster.y - player.y;
  const dist = Math.hypot(dx, dy) || 1;
  const facingDot = (dx * fx + dy * fy) / dist; // 1 = straight ahead, -1 = straight behind
  if (facingDot < -0.5) return 'enemy';
  if (playerAttacked && dist <= 20 && facingDot > 0.5) return 'player';
  return null;
}

export function gatherPack(monsters, hit, radius = 64) {
  const near = monsters
    .filter((m) => m !== hit && m.alive && m.packId === hit.packId && Math.hypot(m.x - hit.x, m.y - hit.y) <= radius)
    .sort((a, b) => Math.hypot(a.x - hit.x, a.y - hit.y) - Math.hypot(b.x - hit.x, b.y - hit.y));
  return [hit, ...near].slice(0, 3);
}

// Monsters notice the player within `range` px, but only while the player is inside their home area
// or within `leashTiles` of it. Outside that, they give up and walk home.
export function shouldChase({ area, player, monster, range = 48, leashTiles = 2, tile = 16 }) {
  const l = leashTiles * tile;
  const inLeash = player.x >= area.x * tile - l && player.x <= (area.x + area.w) * tile + l
    && player.y >= area.y * tile - l && player.y <= (area.y + area.h) * tile + l;
  return inLeash && Math.hypot(player.x - monster.x, player.y - monster.y) < range;
}
