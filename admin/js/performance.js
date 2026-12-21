// Optimisations légères pour Android : images différées et décodage asynchrone.
const prepareImage = img => {
  if (!(img instanceof HTMLImageElement) || img.dataset.perfReady) return;
  img.dataset.perfReady = '1'; img.decoding = 'async';
  const r = img.getBoundingClientRect();
  if (r.top > innerHeight * 1.15 || r.bottom < 0) {
    if (!img.loading) img.loading = 'lazy';
    if ('fetchPriority' in img) img.fetchPriority = 'low';
  }
};
export function initPerformance() {
  document.querySelectorAll('img').forEach(prepareImage);
  if ('MutationObserver' in window) new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
    if (node.nodeType !== 1) return;
    if (node.matches?.('img')) prepareImage(node);
    node.querySelectorAll?.('img').forEach(prepareImage);
  }))).observe(document.documentElement, { childList: true, subtree: true });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('reduce-motion');
}
