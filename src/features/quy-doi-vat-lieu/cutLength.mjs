/** Compare total lengths, without assuming that individual cutting patterns are feasible. */
export function compareCutLengths(sourceLength, sourceQuantity, destinations) {
  const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
  if (!positive(sourceLength) || !positive(sourceQuantity) || !destinations.length ||
      destinations.some(item => !positive(item.length) || !positive(item.quantity))) return null;
  const sourceCm = sourceLength * sourceQuantity;
  const destinationCm = destinations.reduce((sum, item) => sum + item.length * item.quantity, 0);
  const differenceCm = Math.round((sourceCm - destinationCm) * 1e6) / 1e6;
  return { sourceCm, destinationCm, differenceCm };
}
