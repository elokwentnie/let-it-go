// Runs before the page is drawn, so the remembered design shows up without a flash.
// The only thing this site ever stores is this one word: "retro" or "modern".
(function () {
  var era = 'retro';
  try {
    var saved = localStorage.getItem('letitgo-design');
    if (saved === 'retro' || saved === 'modern') era = saved;
  } catch (e) { /* storage blocked: just use the default */ }
  document.documentElement.setAttribute('data-era', era);
})();
