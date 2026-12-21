// Offline-Modus: alles im Speicher halten, zuerst aus dem Speicher laden.
// Bei einer neuen Version werden nur die geänderten Dateien neu geholt, der Rest wird aus dem alten Speicher übernommen.
const CACHE = 'glocken-57780733bf';
const FILES = [["./", "a5e8b8aab424"], ["assets/fig/auge.png", "d09a83ef074e"], ["assets/fig/fig_f.gltf.json", "832fb0ad8e7e"], ["assets/fig/fig_m.gltf.json", "8adb144b102c"], ["assets/fig/haar1.webp", "21f29a607fb2"], ["assets/fig/haar2.webp", "f107ead50567"], ["assets/fig/haut_f.webp", "8d4a39e02764"], ["assets/fig/haut_m.webp", "26cb176153bb"], ["assets/fig/kleid_alban.webp", "b09dd7771b9f"], ["assets/fig/kleid_blau.webp", "ec0b7a264b6e"], ["assets/fig/kleid_n.webp", "0454310e4613"], ["assets/fig/kleid_rot.webp", "4ac0ae0f4ea3"], ["assets/fig/moves.gltf.json", "48a68a4ce705"], ["assets/mon/bock.gltf.json", "f23ecfad01f3"], ["assets/mon/knorz.gltf.json", "346037bcdf3b"], ["assets/mon/knorz.webp", "5d78233d88f8"], ["assets/mon/krebs.gltf.json", "d7572747c192"], ["assets/mon/krebs.webp", "36d484584fe7"], ["assets/mon/pfiff.gltf.json", "64f61f8b45ef"], ["assets/mon/pfiff.webp", "e915329e2f3f"], ["assets/mon/pilz.gltf.json", "5f553e1b6040"], ["assets/mon/pilz.webp", "a95dd3b099ff"], ["assets/mon/stier.gltf.json", "063a910195db"], ["assets/nat/dinge.gltf.json", "5c73976472e4"], ["assets/nat/natur.gltf.json", "d8c74e59dd62"], ["assets/nat/see.gltf.json", "4ea0f9ff71be"], ["assets/nat/truhe.gltf.json", "b7c6d0235e3e"], ["assets/nat/wald.gltf.json", "2886ac8ae513"], ["assets/tex/arve_zweig.webp", "a92c36882a38"], ["assets/tex/blumen.webp", "ec9afdeee35a"], ["assets/tex/d_dinge.jpg", "f0839c94babc"], ["assets/tex/d_holz.jpg", "1c4eee864f28"], ["assets/tex/d_metall.jpg", "454a6524acd1"], ["assets/tex/d_stoff.jpg", "0f30166b3c84"], ["assets/tex/fels.jpg", "3ae795706740"], ["assets/tex/fenster.webp", "2ec66e10583c"], ["assets/tex/holz_wand.jpg", "9b5c68411238"], ["assets/tex/laub_zweig.webp", "b36760f7c616"], ["assets/tex/n_arve.webp", "fe2505a5b2b0"], ["assets/tex/n_blatt.webp", "360d4958bfea"], ["assets/tex/n_blueten.webp", "adf2394d9538"], ["assets/tex/n_fels.jpg", "efa8d3aa3541"], ["assets/tex/n_gras.webp", "9f3f9986e1c3"], ["assets/tex/n_kiesel.jpg", "91813a19b61a"], ["assets/tex/n_laub.webp", "b5ed010b03dc"], ["assets/tex/n_laub2.webp", "23bc98192820"], ["assets/tex/n_pilze.jpg", "035c0478885e"], ["assets/tex/n_rinde.jpg", "14a406a6fd6b"], ["assets/tex/n_rinde2.jpg", "0bb8b6f9343e"], ["assets/tex/n_rinde3.jpg", "f09cb6b23d44"], ["assets/tex/pflaster.jpg", "ad63a438eb81"], ["assets/tex/putz.jpg", "91ffea1972ac"], ["assets/tex/rinde.jpg", "c191158cdb5f"], ["assets/tex/schindeln.jpg", "cba823cad4e3"], ["assets/tex/steinmauer.jpg", "2a35f1eaacaa"], ["assets/tex/tuer.webp", "2c7629c7e626"], ["assets/tex/weg.jpg", "e297948a6513"], ["assets/tex/wiese.jpg", "364b2579802b"], ["icon-180.png", "795e85c7a99d"], ["icon-192.png", "975664b14ef1"], ["icon-512.png", "4d4a95d44498"], ["js/audio.js", "cd518463d598"], ["js/camera.js", "ca721d5a59c1"], ["js/chars.js", "9b60211f1742"], ["js/critters.js", "0d9fe29a06af"], ["js/fx.js", "f7e8af7cc0bf"], ["js/hero.js", "7f346d7faf53"], ["js/input.js", "4901d43d4bd4"], ["js/look.js", "474104a3ff46"], ["js/main.js", "ae74d4970db6"], ["js/mount.js", "1f756369fa0c"], ["js/people.js", "dfefe042a403"], ["js/plan.js", "3aa15b353f33"], ["js/stage1.js", "091d177af25c"], ["js/stage2.js", "534067b09ef9"], ["js/stage3.js", "4723208d0b6b"], ["js/things.js", "4f4ac9bba4be"], ["js/ui.js", "4ce944cd4942"], ["js/util.js", "a7e1b21984e1"], ["js/world.js", "18eea8f91f5d"], ["manifest.webmanifest", "76d0a6f4b509"], ["umzug.js", "42176d2625d3"], ["vendor/addons/loaders/GLTFLoader.js", "fef4cb23da30"], ["vendor/addons/postprocessing/EffectComposer.js", "827924d08669"], ["vendor/addons/postprocessing/MaskPass.js", "e7b9f5f38c73"], ["vendor/addons/postprocessing/OutputPass.js", "773d8c573f12"], ["vendor/addons/postprocessing/Pass.js", "91abab895a4a"], ["vendor/addons/postprocessing/RenderPass.js", "1d0edec32208"], ["vendor/addons/postprocessing/ShaderPass.js", "d06c07569737"], ["vendor/addons/postprocessing/UnrealBloomPass.js", "da9dea30e747"], ["vendor/addons/shaders/CopyShader.js", "659b8645af07"], ["vendor/addons/shaders/LuminosityHighPassShader.js", "e93f2bd0d5da"], ["vendor/addons/shaders/OutputShader.js", "541821203c92"], ["vendor/addons/utils/BufferGeometryUtils.js", "a1e12e9f8730"], ["vendor/addons/utils/SkeletonUtils.js", "78f29e077101"], ["vendor/three.core.min.js", "f5156dd8e42f"], ["vendor/three.module.min.js", "55ff257d7d6f"]];
const abs = (p) => new URL(p, self.registration.scope).href;
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    let old = null, oldMap = {};
    for (const k of await caches.keys()) {
      if (k === CACHE || k.indexOf('glocken-') !== 0) continue;
      const oc = await caches.open(k), m = await oc.match(abs('__manifest'));
      if (m) { old = oc; oldMap = await m.json(); }
    }
    let i = 0;
    const work = async () => {
      while (i < FILES.length) {
        const [p, h] = FILES[i++], u = abs(p);
        if (old && oldMap[p] === h) { const r = await old.match(u); if (r) { await c.put(u, r); continue; } }
        const r = await fetch(new Request(u, { cache: 'reload' }));
        if (!r.ok) throw new Error('Laden fehlgeschlagen: ' + p);
        await c.put(u, r);
      }
    };
    await Promise.all([0, 1, 2, 3, 4, 5].map(work));
    const map = {}; FILES.forEach(([p, h]) => { map[p] = h; });
    await c.put(abs('__manifest'), new Response(JSON.stringify(map), { headers: { 'Content-Type': 'application/json' } }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k.indexOf('glocken-') === 0).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    return fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
  }));
});
