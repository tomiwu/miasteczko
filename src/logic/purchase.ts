// One purchase rule for every shop.
// It takes a balance, the owned item IDs, an item ID and a price.
export interface Wallet {
  readonly coins: number;
  readonly owned: readonly string[];
}

// An owned item is free. A new item costs its price.
export function priceOf(owned: readonly string[], id: string, price: number) {
  return owned.includes(id) ? 0 : price;
}

export function canAfford(wallet: Wallet, id: string, price: number): boolean {
  return wallet.coins >= priceOf(wallet.owned, id, price);
}

// Returns the wallet after the purchase, in one change.
// Returns undefined when the balance is too low. The balance never goes below 0.
// An owned item costs nothing and the wallet stays the same.
export function purchase(
  wallet: Wallet,
  id: string,
  price: number,
): Wallet | undefined {
  if (wallet.owned.includes(id)) {
    return wallet;
  }
  if (!canAfford(wallet, id, price)) {
    return undefined;
  }
  return { coins: wallet.coins - price, owned: [...wallet.owned, id] };
}
