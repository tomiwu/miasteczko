# Uniejów - real town layout

Research date: 1 January 2027. The schematic map is `town-layout-map.png`. Keep the cute animated style, but use these positions and building shapes.

## Main layout

The Warta flows from the southeast to the northwest through the center of Uniejów. The old town is on the northeast bank (the right bank). The castle, the castle park and the thermal park are all on the southwest bank (the left bank). Thus, the player crosses the same river to go from the old town to the castle or to the thermal pools. [OSM] [A] [C]

## Coordinates

The origin is the collegiate church: 51.97459 N, 18.79176 E. X increases to the east. Y increases to the north. Values are approximate centers, in metres. [OSM]

| Place | X (east) | Y (north) | Latitude, longitude |
|---|---:|---:|---|
| Collegiate church | 0 | 0 | 51.97459, 18.79176 |
| Church bell tower | 41 | -9 | 51.97451, 18.79235 |
| Rynek (market square) | 90 | -40 | 51.97423, 18.79307 |
| Town hall | 166 | -184 | 51.97294, 18.79419 |
| Castle | -207 | -173 | 51.97304, 18.78874 |
| Castle round tower | -191 | -162 | Not separately listed |
| Pedestrian bridge | -44 | -225 | 51.97257, 18.79111 |
| Thermal park | -98 | -414 | 51.97087, 18.79033 |
| Sandy beach | -49 | -332 | 51.97161, 18.79104 |
| Road bridge on Łęczycka | 89 | -644 | 51.96880, 18.79305 |

For a Three.js map, use X for east and -Z for north. Reduce all coordinates by the same scale to keep the real proportions.

## Distances

Approximate straight-line distances between centers. [OSM]

| From | To | Distance |
|---|---|---:|
| Church | Church bell tower | 40 m |
| Church | Rynek | 100 m |
| Rynek | Town hall | 160 m |
| Church | Castle | 270 m |
| Rynek | Castle | 330 m |
| Church | Pedestrian bridge | 230 m |
| Castle | Thermal park | 265 m |
| Church | Thermal park | 425 m |
| Rynek | Thermal park | 420 m |
| Pedestrian bridge | Road bridge | 440 m |

## Landmarks

### Collegiate church and bell tower

- The church is immediately northwest of Rynek, at Plac Kolegiacki. It stands in its own grounds with grass and a low brick wall. [CH] [A]
- The church is a 14th-century Gothic building of red brick. It has one main nave, a narrower chancel and a polygonal apse. It has brick buttresses, pointed windows, light plaster bands and small side entrances. The roofs are steep, dark grey and without dormers. [CH]
- The long axis of the church goes from west-southwest to east-northeast. The main entrance is at the west-southwest end. The apse is at the east-northeast end, toward Rynek. [A] [OSM]
- The real bell tower is not attached to the church. It is a separate white, square neo-Baroque tower from 1901, 25 m high. It has an arched passage at the bottom, clock faces, arched openings above them and a dark bulb-shaped cap with a thin spire. [CH2] [W]
- The bell tower is just east of the church apse, between the church and the northwest part of Rynek. The church and its tower form one local group. In version 1, the tower was incorrectly in the center of the square. Do not attach the tower to the church body, because this is not the real structure. Do not put a tower in the center of Rynek. [OSM] [R-market] [R-slides]

### Rynek and town hall

- Rynek is a small, rotated rectangular square, approximately 60 m by 70 m. It has paths, grass, trees, flower beds and fountains in its center. Low town houses surround it. No central building stands there. [A] [OSM]
- The municipal office (Urząd Miasta w Uniejowie) is a two-storey building approximately 160 m southeast of Rynek, near the fire station. It is not a historic town hall in the middle of the square. [OSM]

### Castle and castle park

- The castle is 270 m southwest of the church, on the opposite bank. It is northwest of the pedestrian bridge and northwest of the thermal park. [OSM] [A] [C]
- The brick castle dates from 1360-1365. It was later changed into a residence. It is a compact three-storey group around a small inner courtyard. The original walls formed a rectangle of approximately 23 m by 29 m. The present building, with later additions, is approximately 45 m long. [C] [C2] [OSM]
- The castle has red brick walls, beige plaster sections, regular rows of rectangular windows, a white entrance portal and steep red-orange roofs with many dormers. One round brick tower stands at the northeast corner, on the side toward the river and the old town. The tower has a dark conical roof. There is only one tall castle tower. [OSM] [A] [R-castle]
- A wooden approach bridge leads to the castle entrance. This is not the bridge over the Warta. [R-castle] [OSM]
- Park Zamkowy is a large landscape park of approximately 34 hectares. Most of it is west and northwest of the castle. It has dense trees, paths and ponds. The forest continues south along the west side to the thermal park. [W] [OSM] [A]
- Dom Pracy Twórczej, a long rectangular hotel building, is between the castle and the river, southeast of the castle. [OSM] [A]

### Thermal park

- Termy Uniejów is on the southwest bank, southeast of the castle and south of the church. Its address is on Zamkowa. [OSM] [T]
- The main indoor pool buildings are on the west side of the thermal park, next to the forest. They are low, modern buildings with large glass walls, orange upper bands and a smaller glass pyramidal roof. Some roofs are white and curved. The reference images do not show large domes. Do not add large domes as a main feature. [R-thermal] [R-slides] [A]
- The outdoor pools are east of these buildings. They include a rectangular pool, children's pools and curved pools. White curved structures are along the east side. [A] [OSM] [R-slides]
- A sandy beach is between the thermal park and the Warta. In 2026, a new recreation area opened with green, yellow and blue water slides, a large bowl slide, a water ride and a green maze. It is south and southeast of the main pools, in the direction of the road bridge. The aerial images appear to show this area before or during construction. The slide area on the schematic map is approximate. [T2] [T3] [A] [R-slides]
- South of the thermal park are Zamkowa, car parks and Kasztel Rycerski. The stadium and apartment hotels are farther southwest. [OSM] [A]

### Bridges and streets

- The main pedestrian bridge connects the old town southwest of Rynek to the southwest bank at Zamkowa. It is between the castle to its northwest and the thermal entrance to its south. It goes from northeast to southwest. It is a long, narrow, almost flat bridge, approximately 90 m from end to end, including the approaches. [OSM] [A] [B]
- The southern road bridge carries Łęczycka over the Warta. It is south of the thermal park and is much longer because it also crosses the low ground beside the river. It has parallel pedestrian paths. [OSM] [A] [B2]
- Other mapped small bridges in the area cross park water or are local structures. Do not show them as additional bridges over the Warta.
- Targowa leaves Rynek to the north-northwest. Dąbska leaves Rynek to the northeast. Błogosławionego Bogumiła leaves the south side of Rynek and goes southeast through the old town.
- Kościelnicka passes west and south of the church. Plac Kolegiacki is between the church and Rynek. Kościelna is north of the church and Rynek.
- Turecka goes west toward the pedestrian bridge. Zamkowa is on the southwest bank and passes the thermal park.
- Ogrodowa goes east from the area near the town hall. Rzeczna is in the southeast part of the old town. [OSM]

### Other places

- Riverside boulevards follow the Warta, mainly on the old town bank. They have paths, benches, play areas, small piers and outdoor exercise equipment. There are geothermal fountains near the river. [BL] [OSM]
- The geothermal plant (Geotermia Uniejów) is approximately 610 m northwest of the church, on the old town side. The research did not identify a single geothermal tower in the center. The historic manor house is south of this plant. [OSM] [G]
- The river port is farther northwest, approximately 700 m from the church. A separate outdoor brine graduation tower is more than 1 km south of the church. These places can stay outside a small game map. [OSM]

## Top-down layout for the 3D map

North is up. This diagram is only a summary. Use the coordinate table and the PNG map for exact placement.

```text
                                   NORTH
                                     ^

   Castle park trees       ~~             Targowa          houses
                             ~~ ~~
     Castle park               ~~ ~~
                                 ~~ ~~    CHURCH  Bell tower
                                   ~~ ~~
      [ CASTLE O ]                   ~~ ~~         [ RYNEK ] ---- Dąbska
                                       ~~ ~~
                   hotel                 ~~ ~~       houses
                                            /
                                  [ pedestrian bridge ]
      trees                                  ~~ ~~         Town hall
                                               ~~ ~~
   Zamkowa   [thermal hall]   pools              ~~ ~~
                                pools   beach      ~~ ~~     Bogumiła
                                                     ~~ ~~
                                  water slides         ~~ ~~
                  ===================== [ road bridge ] =================
                                                         ~~ ~~
   SOUTHWEST BANK                                       NORTHEAST BANK
```

- O marks the round tower at the northeast corner of the castle.
- The Warta enters at the southeast and leaves at the northwest.
- The church, its bell tower, Rynek and the town hall are on the northeast bank.
- The castle, the castle park, the thermal park, the beach and the water slides are on the southwest bank.

`make-town-layout-map.py` renders the schematic map from the map data in `layout-data/`.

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

## Reference images

These files are only local references. Do not commit them to a repository.

- `ref/town-aerial-orthophoto.jpg`: north-up aerial image of the whole town. Source: Esri World Imagery, exported for this area.
- `ref/thermal-park-aerial.jpg`: north-up aerial image of the castle, pedestrian bridge and thermal park. Source: Esri World Imagery.
- `ref/castle.jpg`: castle entrance and round tower. Existing local reference.
- `ref/church-west.jpg`: church west entrance. Source: https://uniejow.pl/kolegiata-w-uniejowie-podniesiona-do-godnosci-bazyliki-mniejszej/
- `ref/market-square.jpg`: white bell tower, with the church behind it, and Rynek. Existing local reference.
- `ref/thermal-park-slides.jpg`: 2026 thermal park, with the castle, church and bell tower in the background. Source: https://termyuniejow.pl/letnia-strefa/

Two earlier references are in `ref-previous/`. These are also local references only.

## Sources

- [OSM] OpenStreetMap contributors, data from the Overpass API on 1 January 2027. [Town map](https://www.openstreetmap.org/#map=16/51.9730/18.7905), [church](https://www.openstreetmap.org/way/144834278), [bell tower](https://www.openstreetmap.org/way/853626569), [castle](https://www.openstreetmap.org/way/158080677), [thermal park](https://www.openstreetmap.org/way/170818734), [pedestrian bridge](https://www.openstreetmap.org/way/158080686).
- [A] Aerial imagery: [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer). The mapped outlines were compared with this imagery.
- [W] [Uniejów, English Wikipedia](https://en.wikipedia.org/wiki/Uniej%C3%B3w).
- [CH] [Collegiate church, Medieval Heritage](https://medievalheritage.eu/pl/strona-glowna/zabytki/polska/uniejow-kolegiata/).
- [C] [Uniejów castle, Zamki Obronne](https://zamkiobronne.pl/zamek/uniejow/).
- [CH2] [Collegiate church and bell tower, Dziś w Łodzi](https://www.dziswlodzi.pl/atrakcje/kolegiata-wniebowziecia-nmp).
- [C2] [Castle description, Zamki i pałace województwa łódzkiego](https://www.zamkilodzkie.pl/uniej/).
- [T] [Thermal park information](https://infoturek.pl/termy-uniejow/).
- [T2] [2026 thermal park expansion](https://www.lm.pl/aktualnosci/nowa-strefa-w-termach-uniejow-otwarta-co-zobaczyc-i-z-czego-skorzystac).
- [T3] [New recreation zone at the thermal park, Dziennik Łódzki](https://dzienniklodzki.pl/nowe-otwarcie-wielkiej-atrakcji-lodzkiego-za-nami-super-zjezdzalnie-i-nie-tylko-na18-urodziny-rozrywkowego-kompleksu-mozna-juz-korzystac/ar/c7p2-29005049).
- [B] [Pedestrian bridge, Fotopolska](https://fotopolska.eu/Uniejow/b401004,Kladka_na_Warcie_Uniejow_ul_Turecka.html).
- [B2] [Road bridge, Fotopolska](https://fotopolska.eu/Uniejow/b414768,Most_Uniejow_ul_Leczycka.html).
- [BL] [Riverside boulevards, Kresy](https://kresy.org.pl/9411175,foto.html) and [Uniejów attractions, Dziś w Łodzi](https://www.dziswlodzi.pl/en/attractions/uniejow).
- [G] [Geothermal energy, Uniejów municipality](https://uniejow.pl/energia-geotermalna/).
- [R-market], [R-castle], [R-slides]: reference images listed above.
- [R-thermal]: [Wikimedia Commons thermal park images](https://commons.wikimedia.org/wiki/Category:Termy_Uniej%C3%B3w) and the earlier local thermal park photograph.

