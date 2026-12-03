// Coordinated, finite workspace motion. Only small surfaces animate.
const active = new WeakMap();
export function motionAllowed() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !document.hidden;
}
export function cancelEntrance(nodes) {
  for (const node of nodes) {
    if (!node) continue;
    active.get(node)?.cancel();
    active.delete(node);
  }
}
export function animateEntrance(nodes, { duration=260, distance=9, stagger=12, limit=4, opacity=.62, axis='Y' }={}) {
  if (!motionAllowed()) return 0;
  let count=0;
  const direction=axis==='X'?'X':'Y';
  for (const node of nodes) {
    if (count>=limit) break;
    if (!node || !node.isConnected || node.closest('[hidden]') || typeof node.animate !== 'function') continue;
    cancelEntrance([node]);
    try {
      const effect=node.animate([{opacity,transform:'translate'+direction+'('+distance+'px)'},{opacity:1,transform:'translate'+direction+'(0)'}], {
        duration, delay:count*stagger, easing:'cubic-bezier(.22,.8,.24,1)', fill:'backwards'
      });
      active.set(node,effect);
      count++;
    } catch { /* Render the final state immediately on older browsers. */ }
  }
  return count;
}
// Reparent the same underline to the new active tab and animate from its previous
// visual position. Two tiny geometry reads only on actual tab changes.
export function moveTabIndicator(button, indicator) {
  if (!button || !indicator || indicator.parentElement===button) return;
  const allowed=motionAllowed();
  const before=allowed && indicator.isConnected ? indicator.getBoundingClientRect() : null;
  cancelEntrance([indicator]);
  button.append(indicator);
  if (!allowed || !before || typeof indicator.animate!=='function') return;
  const after=indicator.getBoundingClientRect();
  if (!after.width || !before.width) return;
  const dx=before.left-after.left, dy=before.top-after.top, scale=before.width/after.width;
  try {
    const effect=indicator.animate([
      {transform:'translate('+dx+'px,'+dy+'px) scaleX('+scale+')'},
      {transform:'translate(0,0) scaleX(1)'}
    ],{duration:280,easing:'cubic-bezier(.22,.8,.24,1)',fill:'backwards'});
    active.set(indicator,effect);
  } catch { /* Active tab remains visible without animation. */ }
}
