// Phone app glue: fit the A4 sheet to the screen, offline cache, install button
(() => {
  const wrap = document.getElementById('paperWrap'), paper = document.getElementById('paper');
  const fit = () => { if (wrap.clientWidth) paper.style.zoom = Math.min(1, wrap.clientWidth / 820); };
  new ResizeObserver(fit).observe(wrap);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const b = document.getElementById('bApp'); let ev = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; b.hidden = false; });
  b.addEventListener('click', async () => { if (!ev) return; ev.prompt(); await ev.userChoice; ev = null; b.hidden = true; });
})();
