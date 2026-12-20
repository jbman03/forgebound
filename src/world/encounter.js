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
