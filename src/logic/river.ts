// The two banks of the river at one north position, in world units.
export interface BankRow {
  readonly z: number;
  readonly west: number;
  readonly east: number;
}

// The banks come from docs/concept/town-layout-map.png.
// Each row has the north position, the west bank and the east bank in metres.
// The first row and the last row are outside the map. They extend the water.
const BANKS: readonly (readonly [number, number, number])[] = [
  [700, -1630, -1520],
  [190, -512, -402],
  [160, -448, -338],
  [130, -371, -279],
  [100, -315, -251],
  [70, -278, -224],
  [40, -248, -200],
  [10, -226, -173],
  [-20, -199, -152],
  [-50, -167, -137],
  [-80, -159, -102],
  [-110, -144, -82],
  [-140, -130, -65],
  [-170, -118, -52],
  [-200, -105, -40],
  [-230, -86, -13],
  [-260, -71, 7],
  [-290, -63, 22],
  [-320, -50, 33],
  [-350, -31, 53],
  [-380, -7, 66],
  [-410, 24, 79],
  [-440, 43, 91],
  [-470, 52, 104],
  [-500, 57, 113],
  [-530, 71, 125],
  [-560, 82, 132],
  [-590, 87, 147],
  [-620, 94, 151],
  [-650, 103, 159],
  [-680, 114, 163],
  [-710, 123, 177],
  [-740, 131, 185],
  [-1600, 380, 434],
];

export function buildRiver(scale: number): BankRow[] {
  return BANKS.map(([north, west, east]) => ({
    z: -north * scale,
    west: west * scale,
    east: east * scale,
  }));
}

// Returns the banks at a z position. Straight lines connect the rows.
export function banksAt(river: readonly BankRow[], z: number): BankRow {
  const found = river.findIndex((row) => row.z >= z);
  const next = found < 0 ? river.length - 1 : Math.max(1, found);
  const a = river[next - 1] as BankRow;
  const b = river[next] as BankRow;
  const t = (z - a.z) / (b.z - a.z);
  return {
    z,
    west: a.west + (b.west - a.west) * t,
    east: a.east + (b.east - a.east) * t,
  };
}
