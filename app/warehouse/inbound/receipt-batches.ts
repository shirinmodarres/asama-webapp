export function splitInboundReceiptGroups<T extends { units: U[] }, U>(groups: T[], size = 200): T[][] {
  const batches: T[][] = [];
  let batch: T[] = [];
  let remaining = size;
  if (!Number.isInteger(size) || size <= 0) throw new Error("Invalid receipt batch size");
  for (const group of groups) {
    let offset = 0;
    while (offset < group.units.length) {
      const units = group.units.slice(offset, offset + remaining);
      batch.push({ ...group, units });
      offset += units.length;
      remaining -= units.length;
      if (remaining === 0) {
        batches.push(batch);
        batch = [];
        remaining = size;
      }
    }
  }
  if (batch.length) batches.push(batch);
  return batches;
}
