/* Türkiye il haritası (bağımlılıksız SVG çizici) */
const Harita = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 800, H = 360, LON0 = 25.6, LAT0 = 42.2;
  const K = 52.2, COS = Math.cos((39 * Math.PI) / 180);
  const proj = ([lon, lat]) => [((lon - LON0) * K * COS).toFixed(1), ((LAT0 - lat) * K + 8).toFixed(1)];

  function yol(geom) {
    return geom.coordinates.map((poly) => poly.map((ring) => 'M' + ring.map((p) => proj(p).join(',')).join('L') + 'Z').join('')).join('');
  }
  function merkez(geom) {
    // En büyük halkanın sınır kutusu merkezi
    let enBuyuk = null, alan = -1;
    geom.coordinates.forEach((poly) => {
      const r = poly[0];
      const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]);
      const a = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
      if (a > alan) { alan = a; enBuyuk = r; }
    });
    let A = 0, cx = 0, cy = 0;
    for (let i = 0; i < enBuyuk.length - 1; i++) {
      const [x0, y0] = enBuyuk[i], [x1, y1] = enBuyuk[i + 1];
      const c = x0 * y1 - x1 * y0; A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
    }
    return proj([cx / (3 * A), cy / (3 * A)]);
  }

  const balon = (() => {
    let el = null;
    return {
      goster(html, e) {
        if (!el) { el = document.createElement('div'); el.className = 'ipucu-balon'; document.body.appendChild(el); }
        el.innerHTML = html; el.style.opacity = 1;
        const x = Math.min(e.clientX + 14, window.innerWidth - el.offsetWidth - 10);
        const y = Math.min(e.clientY + 14, window.innerHeight - el.offsetHeight - 10);
        el.style.left = x + 'px'; el.style.top = y + 'px';
      },
      gizle() { if (el) el.style.opacity = 0; },
    };
  })();

  function ciz(svg, geo, ayar = {}) {
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = '';
    const gIl = document.createElementNS(NS, 'g');
    const gEtiket = document.createElementNS(NS, 'g');
    svg.append(gIl, gEtiket);
    const yollar = {};
    geo.features.forEach((f) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', yol(f.geometry));
      p.dataset.plaka = f.properties.plaka;
      p.setAttribute('aria-label', f.properties.ad);
      if (ayar.ipucu) {
        p.addEventListener('mousemove', (e) => balon.goster(ayar.ipucu(f.properties), e));
        p.addEventListener('mouseleave', () => balon.gizle());
      }
      if (ayar.tikla) p.addEventListener('click', () => { sec(f.properties.plaka); ayar.tikla(f.properties); });
      gIl.appendChild(p);
      yollar[f.properties.plaka] = { p, f, m: merkez(f.geometry) };
    });

    function boya(renkFn) {
      Object.values(yollar).forEach(({ p, f }) => {
        const r = renkFn(f.properties);
        if (r) p.style.fill = r; else p.style.removeProperty('fill');
      });
    }
    function etiketle(etiketFn) {
      gEtiket.innerHTML = '';
      if (!etiketFn) return;
      Object.values(yollar).forEach(({ f, m }) => {
        const t = etiketFn(f.properties);
        if (!t) return;
        const el = document.createElementNS(NS, 'text');
        el.setAttribute('x', m[0]); el.setAttribute('y', m[1]); el.setAttribute('text-anchor', 'middle');
        el.textContent = t; gEtiket.appendChild(el);
      });
    }
    function sec(plaka) {
      Object.values(yollar).forEach(({ p }) => p.classList.toggle('secili', +p.dataset.plaka === +plaka));
    }
    // fn(props) -> true ise il soluk gösterilir (seçili bölge dışı)
    function soluklastir(fn) {
      Object.values(yollar).forEach(({ p, f }) => p.classList.toggle('soluk', !!(fn && fn(f.properties))));
    }
    if (ayar.renk) boya(ayar.renk);
    if (ayar.etiket) etiketle(ayar.etiket);
    if (ayar.isaretler) {
      // Giriş ekranı için il merkezlerine nokta
      Object.values(yollar).forEach(({ m }) => {
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('cx', m[0]); c.setAttribute('cy', m[1]); c.setAttribute('r', 1.6);
        gEtiket.appendChild(c);
      });
    }
    return { boya, etiketle, sec, soluklastir };
  }

  return { ciz, balon };
})();
