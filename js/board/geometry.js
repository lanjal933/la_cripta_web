// Geometría del tablero: paredes, visión y distancias. Sin dependencias; el navegador usa una copia
// idéntica (js/board/geometry.js en el repo de la web): cambiá las dos a la vez.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BoardGeo = factory();
})(this, function () {
  const EPS = 1e-9;

  /** Parámetro t (0..1 sobre a-b) donde a-b cruza c-d, o null. */
  function cross(a, b, c, d) {
    const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1];
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < EPS) return null;
    const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den;
    const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
    return t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS ? t : null;
  }

  // Una pared tapa la vista y el paso; una ventana deja ver pero no pasar; una puerta abierta no tapa nada.
  const blocksSight = (w) => w.kind === 'wall' || (w.kind === 'door' && !w.open);
  const blocksMove = (w) => w.kind === 'wall' || w.kind === 'low' || w.kind === 'window' || (w.kind === 'door' && !w.open);

  const pathBlocked = (path, walls) => {
    const solid = walls.filter(blocksMove);
    for (let i = 1; i < path.length; i++) if (solid.some((w) => cross(path[i - 1], path[i], w.a, w.b) !== null)) return true;
    return false;
  };

  /** Lo que se ve desde `o` hasta `radius`: polígono [[x,y]…] cortado por las paredes. */
  function visibility(o, walls, radius) {
    const near = walls.filter((w) => blocksSight(w) && distToSegment(o, w.a, w.b) <= radius);
    const angles = [];
    for (let i = 0; i < 90; i++) angles.push((i / 90) * Math.PI * 2 - Math.PI);
    for (const w of near) {
      for (const p of [w.a, w.b]) {
        const a = Math.atan2(p[1] - o[1], p[0] - o[0]);
        angles.push(a - 0.0004, a, a + 0.0004);
      }
    }
    angles.sort((x, y) => x - y);
    return angles.map((a) => {
      const end = [o[0] + Math.cos(a) * radius, o[1] + Math.sin(a) * radius];
      let best = 1;
      for (const w of near) {
        const t = cross(o, end, w.a, w.b);
        if (t !== null && t < best) best = t;
      }
      return [Math.round((o[0] + (end[0] - o[0]) * best) * 10) / 10, Math.round((o[1] + (end[1] - o[1]) * best) * 10) / 10];
    });
  }

  function distToSegment(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }

  /** ¿Se ve el punto `p` desde `o`? (dentro del radio y sin pared en el medio) */
  const canSee = (o, p, walls, radius) => Math.hypot(p[0] - o[0], p[1] - o[1]) <= radius
    && !walls.some((w) => blocksSight(w) && cross(o, p, w.a, w.b) !== null);

  const inRect = (p, r) => p[0] >= r.x && p[0] <= r.x + r.w && p[1] >= r.y && p[1] <= r.y + r.h;

  /** Altura del terreno (pies) en un punto: la zona de más arriba (o más abajo) que lo contiene. */
  const groundAt = (p, zones) => zones.reduce((best, z) => (inRect(p, z) && Math.abs(z.feet) >= Math.abs(best) ? z.feet : best), 0);

  /** Distancia en pies (regla 5e: la diagonal cuenta como un cuadro), incluyendo la diferencia de altura. */
  const feetBetween = (a, b, za, zb, cell, feet) =>
    Math.max(Math.round(Math.abs(b[0] - a[0]) / cell) * feet, Math.round(Math.abs(b[1] - a[1]) / cell) * feet, Math.abs(zb - za));

  return { cross, blocksSight, blocksMove, pathBlocked, visibility, canSee, distToSegment, inRect, groundAt, feetBetween };
});
