/** Контуры регионов на схематической карте 1000×700. Соседние регионы делят вершины. */
type Pt = [number, number];

const R: Pt = [120, 120];
const B: Pt = [420, 60];
const F: Pt = [700, 80];
const S: Pt = [660, 220];
const C: Pt = [470, 230];
const A: Pt = [260, 170];
const H: Pt = [900, 160];
const I: Pt = [940, 380];
const J: Pt = [820, 450];
const G: Pt = [720, 330];
const D: Pt = [300, 330];
const K: Pt = [560, 450];
const L: Pt = [320, 480];
const P: Pt = [80, 420];
const Q: Pt = [90, 250];
const M: Pt = [860, 600];
const N: Pt = [500, 660];
const O: Pt = [180, 620];

export const REGION_SHAPES: Record<string, Pt[]> = {
  krivorechye: [R, B, F, S, C, A],
  capital: [A, C, S, G, D],
  kryazh: [F, H, I, J, G, S],
  primorye: [R, A, D, L, P, Q],
  tal: [D, G, J, K, L],
  steppe: [P, L, K, J, I, M, N, O],
};

export function centroid(points: Pt[]): Pt {
  const x = points.reduce((s, p) => s + p[0], 0) / points.length;
  const y = points.reduce((s, p) => s + p[1], 0) / points.length;
  return [x, y];
}

export const CAPITAL_CITY: Pt = [470, 280];
