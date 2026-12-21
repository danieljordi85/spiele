// Umzug: holt einen Spielstand vom alten Ort (danieljordi-85.github.io/games/glocken/).
// Weg 1: Link mit #spielstand=GL1.… ; Weg 2: Knopf "Alten Spielstand einfügen" (Code aus der Zwischenablage).
// Muss VOR js/main.js laufen (normales Skript, kein Modul).
(function () {
  var KEY = 'glocken_v1';
  function dec(s) {
    var m = String(s || '').replace(/\s+/g, '').match(/GL1\.([A-Za-z0-9_-]+)/);
    if (!m) return null;
    try {
      var j = decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))));
      var o = JSON.parse(j);
      return o && o.v ? j : null;
    } catch (e) { return null; }
  }
  function stageOf(j) { try { return +(JSON.parse(j).stage || 0); } catch (e) { return -1; } }
  function take(j) {
    var cur = null;
    try { cur = localStorage.getItem(KEY); } catch (e) {}
    if (cur && stageOf(cur) > stageOf(j)) return false;
    try { localStorage.setItem(KEY, j); return true; } catch (e) { return false; }
  }
  if (location.hash.indexOf('#spielstand=') === 0) {
    var j = dec(location.hash.slice(12));
    if (j) take(j);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  }
  var has = false;
  try { has = !!localStorage.getItem(KEY); } catch (e) {}
  if (has) return;
  function addBtn() {
    var b = document.createElement('button');
    b.id = 'umzugBtn';
    b.textContent = '📦 Alten Spielstand einfügen';
    b.style.cssText = 'position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:99999;padding:12px 20px;border-radius:999px;background:#f6f8f3;color:#16302b;font:700 17px -apple-system,system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);pointer-events:auto;touch-action:manipulation';
    function done(ok) {
      if (ok) { b.textContent = '✅ Spielstand geladen'; setTimeout(function () { location.reload(); }, 700); }
      else { b.textContent = '❌ Kein Code gefunden. Nochmal?'; }
    }
    function ask() {
      var t = window.prompt('Code vom alten Spiel hier einfügen:');
      var j = dec(t); done(!!(j && take(j)));
    }
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) {
          var j = dec(t); if (j) done(take(j)); else ask();
        }, ask);
      } else ask();
    });
    ['pointerdown', 'touchstart'].forEach(function (ev) { b.addEventListener(ev, function (e) { e.stopPropagation(); }); });
    document.body.appendChild(b);
    // Weg, sobald das Spiel läuft oder ein Spielstand da ist.
    var iv = setInterval(function () {
      var hud = document.getElementById('hud');
      var saved = false; try { saved = !!localStorage.getItem(KEY); } catch (e) {}
      if (saved || (hud && hud.classList.contains('show'))) { b.remove(); clearInterval(iv); }
    }, 800);
  }
  if (document.body) addBtn(); else document.addEventListener('DOMContentLoaded', addBtn);
})();
