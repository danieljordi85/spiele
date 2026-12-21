// Lageplan für Stufe 1 "Der verstummte Wald". Norden ist +Z. Die Welt (Boden, Weg) und das Spiel (stage1.js) lesen beide hier.
export const PLAN = {
  // Weg vom Aussichtspunkt über die Weite Matte, die Brücke und durch den Flüsterwald bis in die Glockenhalle
  path: [[0, 46], [1, 52], [5, 66], [-2, 84], [-7, 98], [-7.5, 106], [-7.5, 118], [-5, 128], [2, 138], [-2, 147], [-6, 153], [-8, 160], [-14, 167], [-20, 174], [-27, 183], [-33, 191]],
  bridge: { x: -7.5, z0: 107.2, z1: 116.8, w: 3.4, top: 0.4 },
  forestZ: 118,                               // ab hier beginnt der Flüsterwald
  gate1: { x: -4, z: 150 },                   // dürres Geäst vor der Mooshalle
  roomA: { x: -8, z: 160, r: 8 },             // Vorhof: Truhe mit der Glühlaterne
  mist: { x: -14, z: 167 },                   // Nebelwand zwischen Vorhof und Lichthof
  roomB: { x: -20, z: 174, r: 9.5 },          // Lichthof: drei Moosschalen
  gate2: { x: -27, z: 183 },                  // Geäst vor der Glockenhalle
  roomC: { x: -34, z: 193, r: 11.5 },         // Glockenhalle: Brummbart und die Waldglocke
  chest: { x: -3.0, z: 163.4 },
  bowls: [[-25.5, 169.5], [-13.5, 177.5], [-21, 181.5]],
  bell: { x: -38.5, z: 199 },
  boss: { x: -34, z: 193.5 },
  bounds: { x0: -31, x1: 31 }                 // so weit darf man auf der Matte und im Wald nach links und rechts
};
// Lageplan für Stufe 2 "Der Spiegelsee": Seetor im Vorhof der Mooshalle, Uferhof, Steg, See und die Insel mit der Seehalle
export const PLAN2 = {
  gate: { x: 1.2, z: 157.8 },                  // dürres Geäst im Seetor: weicht erst, wenn der Wald erwacht ist
  path: [[-2.4, 158.5], [1.2, 157.8], [8, 158], [15, 161], [20.5, 165]],
  width: 2.6,
  court: { x: 27, z: 169, r: 8.5 },            // Uferhof: Truhe mit dem Blasebalg
  chest: { x: 25.5, z: 174.6 },
  lake: { x: 80, z: 184, rx: 46, rz: 38 },
  jetty: { x0: 33.5, x1: 44.5, z: 169, w: 2.6, top: 0.4 },          // Steg am Ufer
  dockA: { x: 46.6, z: 169, yaw: Math.PI / 2 },                     // hier liegt das Floss am Ufersteg
  isle: { x: 88, z: 186, r: 14, top: 0.16 },   // Insel mit der Seehalle
  jetty2: { x0: 67.5, x1: 75.5, z: 186, w: 2.6, top: 0.4 },         // Steg an der Insel
  dockB: { x: 65.4, z: 186, yaw: Math.PI / 2 },
  wheels: [[88, 196.6], [79.2, 179.6], [96.8, 179.6]],
  boss: { x: 88, z: 186 },
  bell: { x: 99.6, z: 187.5 },
  rocks: [[58, 176, 1.5], [62, 197, 1.9], [71, 164, 1.6], [104, 166, 2.1], [110, 205, 1.7], [84, 212, 1.5], [52, 190, 1.2]],   // Felsen im See
  gems: [[58.6, 205.5], [101, 158.5], [116, 190]]                   // Bergkristalle auf Seerosen-Inselchen
};
const L2 = PLAN2.lake;
// 1 = Uferlinie des Spiegelsees, kleiner = im Wasser
export const lakeD = (x, z) => Math.hypot((x - L2.x) / L2.rx, (z - L2.z) / L2.rz);
// Gehört der Punkt zu Stufe 2 (Seeweg, Uferhof, See)? Dort stehen keine Bäume und Felsen von Stufe 1.
export function inSee(x, z, pad = 0) {
  if (lakeD(x, z) < 1.08 + pad * 0.02) return true;
  const c = PLAN2.court; if (Math.hypot(x - c.x, z - c.z) < c.r + 2.2 + pad) return true;
  const p = PLAN2.path;
  for (let i = 0; i < p.length - 1; i++) {
    const vx = p[i + 1][0] - p[i][0], vz = p[i + 1][1] - p[i][1], t = Math.max(0, Math.min(1, ((x - p[i][0]) * vx + (z - p[i][1]) * vz) / (vx * vx + vz * vz)));
    if (Math.hypot(x - p[i][0] - vx * t, z - p[i][1] - vz * t) < PLAN2.width + 1.6 + pad) return true;
  }
  return false;
}
// Liegt der Punkt im Spielgebiet? Dort setzt die Welt keine zufälligen Bäume und Felsen hin.
export const inPlay = (x, z) => (x > -52 && x < 46 && z > 49 && z < 214) || lakeD(x, z) < 1.25;
// Abstand zum Weg (für freie Schneisen)
export function pathDist(x, z) {
  let best = 1e9; const p = PLAN.path;
  for (let i = 0; i < p.length - 1; i++) {
    const vx = p[i + 1][0] - p[i][0], vz = p[i + 1][1] - p[i][1], l2 = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, ((x - p[i][0]) * vx + (z - p[i][1]) * vz) / l2));
    best = Math.min(best, Math.hypot(x - p[i][0] - vx * t, z - p[i][1] - vz * t));
  }
  return best;
}
