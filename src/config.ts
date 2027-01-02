// Game rules that the code and the tests share.

// The player gets these coins once, when the character is first confirmed.
export const START_COINS = 30;

// A hair style that the player does not own costs this many coins, once.
export const HAIR_STYLE_PRICE = 2;

// A shop outfit that the player does not own costs this many coins.
// The four start outfits are free.
export const OUTFIT_PRICE = 4;

// A parcel costs coins. A parcel with a free house costs more than an empty plot.
export const PARCEL_PRICES = { house: 20, plot: 10 } as const;
