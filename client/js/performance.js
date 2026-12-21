// Optimisations légères pour Android : images différées, décodage asynchrone et contenu ajouté dynamiquement.
const prepareImage = img => {
  if (!(img instanceof HTMLImageElement) || img.dataset.perfReady) return;
  img.dataset.perfReady = '1';
  img.decoding = 'async';
  const r = img.getBoundingClientRect();
  // Conserver le chargement immédiat des visuels réellement visibles au démarrage.
  if (r.top > innerHeight * 1.15 || r.bottom < 0) {
    if (!img.loading) img.loading = 'lazy';
    if ('fetchPriority' in img) img.fetchPriority = 'low';
  }
};
export function initPerformance() {
  document.querySelectorAll('img').forEach(prepareImage);
  if ('MutationObserver' in window) {
    const observer = new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType !== 1) return;
      if (node.matches?.('img')) prepareImage(node);
      node.querySelectorAll?.('img').forEach(prepareImage);
    })));
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  // Evite les animations coûteuses lorsque l'utilisateur demande moins de mouvement.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('reduce-motion');
}
