// Build a playback queue without changing the operator's saved track order.
/** @param {string[]} trackIds @param {string|null} [previousTrack] */
export function shuffledHouseOrder(trackIds, previousTrack = null) {
  const order = [...trackIds];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.length > 1 && order[0] === previousTrack) {
    const next = 1 + Math.floor(Math.random() * (order.length - 1));
    [order[0], order[next]] = [order[next], order[0]];
  }
  return order;
}
