// Geometry only: shared by pointer/native drag and tested without a browser.
export function gridInsertion(rects, x, y, rtl = false) {
  if (!rects.length) return null;
  const top = Math.min(...rects.map(rect => rect.top));
  const bottom = Math.max(...rects.map(rect => rect.top + rect.height));
  let chosen;
  if (y < top) chosen = rects[0];
  else if (y > bottom) chosen = rects.at(-1);
  else chosen = rects.reduce((best, rect) => {
    const distance = r => Math.hypot(Math.max(r.left - x, 0, x - r.left - r.width), Math.max(r.top - y, 0, y - r.top - r.height));
    return distance(rect) < distance(best) ? rect : best;
  });
  const columns = rects.filter(rect => Math.abs(rect.top - rects[0].top) < 2).length;
  const axis = columns > 1 ? 'inline' : 'block';
  const after = y < top ? false : y > bottom ? true : axis === 'inline'
    ? (rtl ? x < chosen.left + chosen.width / 2 : x > chosen.left + chosen.width / 2)
    : y > chosen.top + chosen.height / 2;
  return { id: chosen.id, after, axis };
}
