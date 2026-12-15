export function activeWarehouses<T extends { isActive: boolean }>(stocks: T[]): T[] {
  return stocks.filter((stock) => stock.isActive);
}
