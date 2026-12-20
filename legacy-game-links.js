/* Preserve legacy root game OAuth callbacks and shared route links by forwarding them to /game. */
(function () {
  const q = new URLSearchParams(location.search);
  const hash = location.hash || '';
  if (
    /^#(?:pf=|share=|access_token=|error=)/.test(hash) ||
    ['code', 'stream', 'autostart', 'city', 'challenge'].some((k) => q.has(k))
  ) {
    location.replace('/game' + location.search + hash);
  }
})();
