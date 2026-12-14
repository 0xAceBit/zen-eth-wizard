/*! Novyn widgets. Usage:
 *  <div data-novyn="market" data-type="event" data-id="1"></div>
 *  <div data-novyn="scorecard"></div>
 *  <div data-novyn="mood"></div>
 *  <script async src="https://YOUR-NOVYN-SITE/embed.js"></script>
 */
(function () {
  var script = document.currentScript || document.querySelector('script[src*="embed.js"]');
  if (!script) return;
  var origin = new URL(script.src).origin;

  function pathFor(el) {
    var kind = el.getAttribute('data-novyn');
    if (kind === 'market') {
      var type = el.getAttribute('data-type');
      var id = el.getAttribute('data-id');
      if ((type !== 'price' && type !== 'event') || !/^\d+$/.test(id || '')) return null;
      return '/embed/market/' + type + '/' + id;
    }
    if (kind === 'scorecard') return '/embed/scorecard';
    if (kind === 'mood') return '/embed/mood';
    return null;
  }

  var frames = [];
  document.querySelectorAll('[data-novyn]').forEach(function (el) {
    var path = pathFor(el);
    if (!path) return;
    var f = document.createElement('iframe');
    f.src = origin + path;
    f.title = 'Novyn widget';
    f.loading = 'lazy';
    f.style.cssText = 'width:100%;max-width:480px;height:220px;border:0;display:block;color-scheme:dark';
    f.setAttribute('referrerpolicy', 'no-referrer');
    el.appendChild(f);
    frames.push(f);
  });

  window.addEventListener('message', function (e) {
    if (e.origin !== origin || !e.data || e.data.type !== 'novyn:height') return;
    frames.forEach(function (f) {
      if (f.contentWindow === e.source) f.style.height = Math.min(1200, Math.max(80, Number(e.data.height) || 220)) + 'px';
    });
  });
})();
