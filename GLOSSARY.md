# Miasteczko glossary

## Game

| Term          | Meaning                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| Character     | The 3D figure that the player controls.                                                                            |
| Creator       | The screen for the first character choices.                                                                        |
| Chibi         | An art style with a large head, large eyes and a small body.                                                       |
| Low-poly      | A 3D model with few polygon faces.                                                                                 |
| Toon shading  | A method that shows light and shade in bands. Another name is cel shading.                                         |
| Town layout   | The positions of landmarks, paths and river crossings in the town.                                                 |
| Thermal park  | The park with thermal pools across the river from the old town.                                                    |
| Door          | An entrance to a room. The character returns to the street at the same door.                                       |
| Home          | The house the player chooses or builds after the MVP. She can decorate the room inside.                            |
| Free house    | A town house that the player can choose as her home at no cost.                                                    |
| Building plot | An empty site on a residential street. The player can build a house there.                                         |
| House parts   | Ready-made walls, a roof, a door and windows. The player chooses the colors.                                       |
| Site ID       | A fixed value that identifies a house or plot on the map and in the save.                                          |
| Furniture     | Items the player buys with coins for her home. She can move them for free.                                         |
| Preview       | A temporary change. It does not cost coins or change the save.                                                     |
| Coin          | A unit of game money. It has no real value.                                                                        |
| Purchase      | A confirmed payment that makes an item available for reuse.                                                        |
| Reward        | Coins or progress that the player earns in an activity.                                                            |
| Belt          | The highest karate level that the player has reached.                                                              |
| Save          | One record of confirmed progress in browser localStorage. It includes the home and the positions of the furniture. |
| Origin        | The protocol, host and port of a site. Paths on one origin share localStorage.                                     |

## Development

| Term                  | Meaning                                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| PRD                   | Product requirements document. It defines the game and its acceptance tests.                             |
| MVP                   | Minimum viable product. It includes the reload test after the clothes shop. It does not include Home.    |
| ADR                   | Architecture decision record. It gives the reason for a technical choice.                                |
| CI                    | Continuous integration. GitHub Actions runs the required checks.                                         |
| Coverage              | The part of the code that tests execute.                                                                 |
| Cyclomatic complexity | A count of independent paths through a function.                                                         |
| CRAP                  | Change Risk Anti-Patterns score. It uses complexity and test coverage. Each function must score below 6. |
| Gate                  | The checks that must pass before a merge.                                                                |
| Head SHA              | The identifier of the latest commit on a pull request branch.                                            |
| Sandcastle            | The local loop that takes labeled issues through implementation, review and checks.                      |
| Release artifact      | The static files from one production build.                                                              |
| Smoke test            | A short test of the real output after deployment.                                                        |
