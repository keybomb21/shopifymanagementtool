// Small, finite compositor-friendly entrance animations. No layout reads or timers.
const active = new WeakMap();
export function animateEntrance(nodes, { duration=270, distance=12, stagger=30, limit=4, opacity=.35 }={}) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return 0;
  let count=0;
  for (const node of nodes) {
    if (count>=limit) break;
    if (!node || !node.isConnected || node.closest('[hidden]') || typeof node.animate !== 'function') continue;
    active.get(node)?.cancel();
    try {
      const effect=node.animate([{opacity,transform:'translateY('+distance+'px)'},{opacity:1,transform:'translateY(0)'}], {
        duration, delay:count*stagger, easing:'cubic-bezier(.22,1,.36,1)', fill:'backwards'
      });
      active.set(node,effect);
      count++;
    } catch { /* Older browser: render the final state immediately. */ }
  }
  return count;
}
