# Town layout

This layout is based on a real small town; sources kept privately.
The schematic map is `town-layout-map.png`. Keep the cute animated style, but use these positions and building shapes.

## Main layout

The river flows from the southeast to the northwest through the center of the town. The old town is on the northeast bank (the right bank). The castle, the castle park and the thermal park are all on the southwest bank (the left bank). Thus, the player crosses the same river to go from the old town to the castle or to the thermal pools.

## Coordinates

The origin is the brick church. X increases to the east. Y increases to the north. Values are approximate centers, in metres.

| Place | X (east) | Y (north) |
|---|---:|---:|
| Brick church | 0 | 0 |
| Church bell tower | 41 | -9 |
| Market square | 90 | -40 |
| Town hall | 166 | -184 |
| Castle | -207 | -173 |
| Castle round tower | -191 | -162 |
| Pedestrian bridge | -44 | -225 |
| Thermal park | -98 | -414 |
| Sandy beach | -49 | -332 |
| Road bridge | 89 | -644 |

For a Three.js map, use X for east and -Z for north. Reduce all coordinates by the same scale to keep the real proportions.

## Distances

Approximate straight-line distances between centers.

| From | To | Distance |
|---|---|---:|
| Church | Church bell tower | 40 m |
| Church | Market square | 100 m |
| Market square | Town hall | 160 m |
| Church | Castle | 270 m |
| Market square | Castle | 330 m |
| Church | Pedestrian bridge | 230 m |
| Castle | Thermal park | 265 m |
| Church | Thermal park | 425 m |
| Market square | Thermal park | 420 m |
| Pedestrian bridge | Road bridge | 440 m |

## Landmarks

### Brick church and bell tower

- The church is immediately northwest of the market square, beside a small church square. It stands in its own grounds with grass and a low brick wall.
- The church is an old Gothic building of red brick. It has one main nave, a narrower chancel and a polygonal apse. It has brick buttresses, pointed windows, light plaster bands and small side entrances. The roofs are steep, dark grey and without dormers.
- The long axis of the church goes from west-southwest to east-northeast. The main entrance is at the west-southwest end. The apse is at the east-northeast end, toward the market square.
- The real bell tower is not attached to the church. It is a separate white, square neo-Baroque tower, 25 m high. It has an arched passage at the bottom, clock faces, arched openings above them and a dark bulb-shaped cap with a thin spire.
- The bell tower is just east of the church apse, between the church and the northwest part of the market square. The church and its tower form one local group. In version 1, the tower was incorrectly in the center of the square. Do not attach the tower to the church body, because this is not the real structure. Do not put a tower in the center of the market square.

### Market square and town hall

- The market square is a small, rotated rectangular square, approximately 60 m by 70 m. It has paths, grass, trees, flower beds and fountains in its center. Low town houses surround it. No central building stands there.
- The municipal office is a two-storey building approximately 160 m southeast of the market square, near the fire station. It is not a historic town hall in the middle of the square.

### Castle and castle park

- The castle is 270 m southwest of the church, on the opposite bank. It is northwest of the pedestrian bridge and northwest of the thermal park.
- The brick castle is a compact three-storey group around a small inner courtyard. The original walls formed a rectangle of approximately 23 m by 29 m. The present building, with later additions, is approximately 45 m long.
- The castle has red brick walls, beige plaster sections, regular rows of rectangular windows, a white entrance portal and steep red-orange roofs with many dormers. One round brick tower stands at the northeast corner, on the side toward the river and the old town. The tower has a dark conical roof. There is only one tall castle tower.
- A wooden approach bridge leads to the castle entrance. This is not the bridge over the river.
- The castle park is a large landscape park of approximately 34 hectares. Most of it is west and northwest of the castle. It has dense trees, paths and ponds. The forest continues south along the west side to the thermal park.
- A long rectangular hotel building is between the castle and the river, southeast of the castle.

### Thermal park

- The thermal park is on the southwest bank, southeast of the castle and south of the church. Its entrance is on the street along the southwest bank.
- The main indoor pool buildings are on the west side of the thermal park, next to the forest. They are low, modern buildings with large glass walls, orange upper bands and a smaller glass pyramidal roof. Some roofs are white and curved. The reference images do not show large domes. Do not add large domes as a main feature.
- The outdoor pools are east of these buildings. They include a rectangular pool, children's pools and curved pools. White curved structures are along the east side.
- A sandy beach is between the thermal park and the river. A recreation area has green, yellow and blue water slides, a large bowl slide, a water ride and a green maze. It is south and southeast of the main pools, in the direction of the road bridge. The aerial images appear to show this area before or during construction. The slide area on the schematic map is approximate.
- South of the thermal park are a street, car parks and a knight-themed recreation site. The stadium and apartment hotels are farther southwest.

### Bridges and streets

- The main pedestrian bridge connects the old town southwest of the market square to a street on the southwest bank. It is between the castle to its northwest and the thermal entrance to its south. It goes from northeast to southwest. It is a long, narrow, almost flat bridge, approximately 90 m from end to end, including the approaches.
- The southern road bridge carries a road over the river. It is south of the thermal park and is much longer because it also crosses the low ground beside the river. It has parallel pedestrian paths.
- Other mapped small bridges in the area cross park water or are local structures. Do not show them as additional bridges over the river.
- One street leaves the market square to the north-northwest. Another street leaves the market square to the northeast. A third street leaves the south side of the market square and goes southeast through the old town.
- One street passes west and south of the church. A small church square is between the church and the market square. Another street is north of the church and the market square.
- A street goes west toward the pedestrian bridge. A street on the southwest bank passes the thermal park.
- A street goes east from the area near the town hall. A street near the river is in the southeast part of the old town.

### Other places

- Riverside boulevards follow the river, mainly on the old town bank. They have paths, benches, play areas, small piers and outdoor exercise equipment. There are geothermal fountains near the river.
- The geothermal plant is approximately 610 m northwest of the church, on the old town side. The research did not identify a single geothermal tower in the center. The historic manor house is south of this plant.
- The river port is farther northwest, approximately 700 m from the church. A separate outdoor brine graduation tower is more than 1 km south of the church. These places can stay outside a small game map.

## Top-down layout for the 3D map

North is up. This diagram is only a summary. Use the coordinate table and the PNG map for exact placement.

```text
                                   NORTH
                                     ^

   Castle park trees       ~~             street           houses
                             ~~ ~~
     Castle park               ~~ ~~
                                 ~~ ~~    CHURCH  Bell tower
                                   ~~ ~~
      [ CASTLE O ]                   ~~ ~~         [SQUARE] ---- street
                                       ~~ ~~
                   hotel                 ~~ ~~       houses
                                            /
                                  [ pedestrian bridge ]
      trees                                  ~~ ~~         Town hall
                                               ~~ ~~
   street    [thermal hall]   pools              ~~ ~~
                                pools   beach      ~~ ~~     street
                                                     ~~ ~~
                                  water slides         ~~ ~~
                  ===================== [ road bridge ] =================
                                                         ~~ ~~
   SOUTHWEST BANK                                       NORTHEAST BANK
```

- O marks the round tower at the northeast corner of the castle.
- The river enters at the southeast and leaves at the northwest.
- The church, its bell tower, the market square and the town hall are on the northeast bank.
- The castle, the castle park, the thermal park, the beach and the water slides are on the southwest bank.

The script that renders the schematic map and its source data are kept privately.

## Concept image v2

`town-overview-v2.png` shows the town from the south, with north at the top. It combines the third generated image with houses from the first generated image at the southeast edge of the market square.

Differences from the real town:

- The church has a large central cross-gable. The real church has a simpler long nave. Some light plaster bands on the church are missing.
- The bell tower does not clearly show the clocks and the arched passage. It stands slightly southeast of the church, at the edge of the market square.
- The thermal park is too close to the castle. The real distance between their centers is approximately 265 m.
- The thermal hall and pools are simplified. The hall does not show the orange upper band or the glass pyramidal roof.
- The castle courtyard, the hotel between the castle and the river, the castle park ponds and the town hall are not clearly visible.
- The streets, house shapes and house colors are simplified or invented. The market square is larger relative to the church than in reality.
- There are fewer houses around the market square than in the real town.
- Both bridges are simplified. The angles of the bridges and streets differ slightly from the map.

## Sources

Map data: OpenStreetMap contributors.
