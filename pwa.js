// Phone app glue: fit the A4 sheet to the screen, offline cache, install button
(() => {
  const wrap = document.getElementById('paperWrap'), paper = document.getElementById('paper');
  const fit = () => { if (wrap.clientWidth) paper.style.zoom = Math.min(1, wrap.clientWidth / 820); };
  new ResizeObserver(fit).observe(wrap);
  // Printing: fit every sheet page inside the A4 print area (194 x 281 mm, with a small safety margin)
  addEventListener('beforeprint', () => {
    const old = paper.style.zoom; paper.style.zoom = 1;
    paper.querySelectorAll('.pg').forEach(pg => { const h = pg.offsetHeight; if (h) pg.style.setProperty('--pz', Math.min(725 / 820, 1045 / h).toFixed(3)); });
    paper.style.zoom = old;
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const b = document.getElementById('bApp'); let ev = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; b.hidden = false; });
  b.addEventListener('click', async () => { if (!ev) return; ev.prompt(); await ev.userChoice; ev = null; b.hidden = true; });
})();
