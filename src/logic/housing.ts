import type { Box } from "./geometry";

// An area where a parcel can stand. It is a box in layout metres.
// East and north come from the origin at the brick church.
// The angle runs from east toward north, in degrees.
export interface HousingArea {
  readonly id: string;
  readonly east: number;
  readonly north: number;
  readonly length: number;
  readonly width: number;
  readonly degrees: number;
}

// The zoning plan of the reference town. Only the housing blocks of the old
// town bank (northeast bank) are here: north, east and south-east of the
// market square. A parcel centre must be inside one of these areas.
// The old town core, the parks, the southwest bank, the river and the
// service areas have no housing area, so they get no parcel.
export const HOUSING_AREAS: readonly HousingArea[] = [
  {
    id: "north-street",
    east: 80,
    north: 42,
    length: 40,
    width: 35,
    degrees: 0,
  },
  { id: "north-east", east: 175, north: 60, length: 50, width: 60, degrees: 0 },
  { id: "east", east: 227, north: -8, length: 65, width: 45, degrees: 0 },
  {
    id: "south-street",
    east: 90,
    north: -112,
    length: 40,
    width: 35,
    degrees: 0,
  },
  {
    id: "south-east-1",
    east: 175,
    north: -100,
    length: 50,
    width: 60,
    degrees: 0,
  },
  {
    id: "south-2",
    east: 141,
    north: -160,
    length: 28,
    width: 18,
    degrees: 0,
  },
  {
    id: "south-east",
    east: 230,
    north: -240,
    length: 110,
    width: 30,
    degrees: -64,
  },
  {
    id: "far-south",
    east: 240,
    north: -352,
    length: 50,
    width: 45,
    degrees: 0,
  },
];

// The areas as boxes in game units. One game unit is 1 / scale metres.
export function housingBoxes(scale: number): Box[] {
  return HOUSING_AREAS.map((area) => ({
    x: area.east * scale,
    z: -area.north * scale,
    hu: (area.length * scale) / 2,
    hv: (area.width * scale) / 2,
    a: (-area.degrees * Math.PI) / 180,
  }));
}
