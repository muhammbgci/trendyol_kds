/* =====================================================================
 * Trendyol KDS - Dashboard
 * Panel karar vermez: her ekran bir karar sorusuna ait verileri gösterir,
 * kararı yönetici verir. Her ekran iki yarıdan oluşur:
 *   1) Bilgi Sistemi: soru → göstergeler → harita / grafikler → tablo
 *   2) Karar Destek · What-if: varsayımlar → 6 / 12 ay sonuçları (public/js/senaryo.js)
 * ===================================================================== */

// ---------------- Yardımcılar ----------------
const $ = (s) => document.querySelector(s);
const fmt = (v, b = 1) => v == null ? '–' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: b, maximumFractionDigits: b });
const tarih = (s) => new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const tarihKisa = (s) => new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const kacis = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(yol) {
  const r = await fetch('/api' + yol);
  if (r.status === 401) { location.href = '/giris'; throw new Error('Oturum yok'); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.hata || 'Hata');
  return j;
}
function bildir(metin) {
  const b = $('#bildirim'); b.textContent = metin; b.classList.add('goster');
  clearTimeout(bildir.t); bildir.t = setTimeout(() => b.classList.remove('goster'), 3000);
}

// Renkler: turuncu = vurgulanan veri, gri = karşılaştırma, mavi = ikinci seri / negatif değişim
const R = { tur: '#f27a1a', turAcik: '#fbd0ad', gri: '#cfd3dc', griKoyu: '#8b90a3', mavi: '#257de0', yesil: '#00b894', metin: '#191c2b', metin2: '#5f6478' };
// Sıralı (açık → koyu turuncu) renk skalası
function rampa(t) {
  const a = [253, 236, 220], b = [168, 64, 0];
  t = Math.max(0, Math.min(1, t));
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`;
}

// ---------------- Chart.js ortak ayarlar ----------------
Chart.defaults.font.family = "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
Chart.defaults.font.size = 12;
Chart.defaults.color = R.metin2;
Chart.defaults.plugins.legend.labels.usePointStyle = true;
Chart.defaults.plugins.legend.labels.pointStyle = 'rectRounded';
Chart.defaults.plugins.tooltip.backgroundColor = '#141a33';
Chart.defaults.plugins.tooltip.padding = 10;
Chart.defaults.plugins.tooltip.cornerRadius = 8;
Chart.defaults.maintainAspectRatio = false;
Chart.defaults.scale.grid.color = '#eef0f5';
Chart.defaults.scale.border.display = false;

// Dikey kesikli çizgi: options.plugins.dikeyCizgi.isaretler = [[değer, metin, renk], ...] (x ekseni değeri)
Chart.register({ id: 'dikeyCizgi', afterDatasetDraw(c, args, ayar) {
  if (args.index !== 0) return; // en son çizilen veri kümesi 0'dır: çizgi çubukların üstünde, değer etiketlerinin altında kalır
  const isaretler = ayar && ayar.isaretler; if (!isaretler || !isaretler.length) return;
  const { ctx, chartArea: a, scales: { x } } = c;
  ctx.save(); ctx.font = `600 10.5px ${Chart.defaults.font.family}`; ctx.textAlign = 'center';
  isaretler.forEach(([deger, metin, renk]) => {
    const px = x.getPixelForValue(deger);
    if (px == null || Number.isNaN(px) || px < a.left - 1 || px > a.right + 1) return;
    ctx.strokeStyle = renk || '#8b90a3'; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke();
    // Kenara yakın etiketler grafiğin içine hizalanır
    const w = ctx.measureText(metin).width / 2;
    ctx.textAlign = px + w > c.width / (c.currentDevicePixelRatio || 1) - 2 ? 'right' : px - w < 2 ? 'left' : 'center';
    ctx.setLineDash([]); ctx.fillStyle = renk || '#5f6478'; ctx.fillText(metin, px, a.top - 5);
  });
  ctx.restore();
} });

// Çubuk ucuna / noktaya değer yazan küçük eklenti
Chart.register({
  id: 'degerEtiketi',
  afterDatasetsDraw(chart, _, ayar) {
    if (!ayar || !ayar.goster) return;
    const { ctx } = chart;
    ctx.save();
    ctx.font = `600 11px ${Chart.defaults.font.family}`;
    ctx.fillStyle = R.metin; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    const yaz = (m, x, y) => { ctx.strokeText(m, x, y); ctx.fillText(m, x, y); }; // beyaz kenar: çizgilerin üzerinde okunur
    chart.data.datasets.forEach((ds, di) => {
      if (ayar.yalnizca != null && ayar.yalnizca !== di) return;
      chart.getDatasetMeta(di).data.forEach((el, i) => {
        const metin = ayar.metin(ds.data[i], i, di);
        if (metin == null) return;
        const negatif = (typeof ds.data[i] === 'number' ? ds.data[i] : 0) < 0;
        if (chart.options.indexAxis === 'y') {
          // Negatif değerlerin etiketi sıfır çizgisinin sağına yazılır (eksen etiketleriyle çakışmasın)
          const x = negatif ? chart.scales.x.getPixelForValue(0) : el.x;
          ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          yaz(metin, x + 6, el.y);
        } else {
          ctx.textAlign = 'center'; ctx.textBaseline = negatif ? 'top' : 'bottom';
          yaz(metin, el.x, el.y + (negatif ? 4 : -4));
        }
      });
    });
    ctx.restore();
  },
});

const grafikler = {};
function grafik(id, config) {
  if (grafikler[id]) grafikler[id].destroy();
  grafikler[id] = new Chart(document.getElementById(id), config);
  return grafikler[id];
}
const cubuk = { borderRadius: 4, borderSkipped: 'start', maxBarThickness: 26 };
const ayrikCubuk = { borderColor: '#fff', borderWidth: { right: 2 }, borderRadius: 4, borderSkipped: false, maxBarThickness: 22 }; // yığılmış çubuk: parçalar arası 2 px boşluk

// ---------------- Ortak bileşenler ----------------
function kpiCiz(hedef, kartlar) {
  $(hedef).innerHTML = kartlar.map((k) => `
    <div class="kart kpi ${k.vurgu ? 'vurgu' : ''}">
      <div class="etiket">${k.etiket}</div>
      <div class="deger ${k.metin ? 'metin' : ''}">${k.deger}${k.birim ? `<small>${k.birim}</small>` : ''}</div>
      <div class="not">${k.not || ''}</div>
    </div>`).join('');
}
function tabloCiz(hedef, kolonlar, satirlar) {
  $(hedef).innerHTML = `<thead><tr>${kolonlar.map((k) => `<th class="${k.s ? 's' : ''}">${k.ad}</th>`).join('')}</tr></thead>
    <tbody>${satirlar.map((s) => `<tr>${kolonlar.map((k) => `<td class="${k.s ? 's' : ''}">${k.f(s)}</td>`).join('')}</tr>`).join('')}</tbody>`;
}
const satir = (ad, deger, tr) => `<div class="satir"><span>${ad}</span><b>${deger}${tr ? `<small>TR ${tr}</small>` : ''}</b></div>`;

// Harita (GeoJSON bir kez yüklenir)
let geoVeri = null;
const geo = async () => geoVeri || (geoVeri = await (await fetch('/data/turkiye-iller.geojson')).json());

/**
 * Ölçüsü değiştirilebilen il haritası.
 * olcular: { anahtar: { ad, birim(v), ters } }  ters = düşük değer koyu renk
 */
async function olcuHaritasi({ svg, lejant, baslik, secici, ilKart, veri, olcular }) {
  const ilVeri = Object.fromEntries(veri.map((i) => [i.plaka, i]));
  let olcu = Object.keys(olcular)[0];
  const h = Harita.ciz($(svg), await geo(), {
    ipucu: (p) => {
      const i = ilVeri[p.plaka];
      return `<b>${p.ad}</b>` + Object.entries(olcular).map(([k, o]) => `<div class="satir"><span>${o.ad}</span><span>${o.birim(i[k])}</span></div>`).join('');
    },
    tikla: (p) => ilKarti(ilKart, p.plaka),
  });
  function boya() {
    const o = olcular[olcu];
    // Uç değerlerin (ör. İstanbul'un satış payı) renk skalasını ezmemesi için %5-%95 aralığı kullanılır
    const s = veri.map((i) => i[olcu]).sort((a, b) => a - b);
    const mn = s[Math.floor(s.length * 0.05)], mx = s[Math.floor(s.length * 0.95)];
    h.boya((p) => { const t = (ilVeri[p.plaka][olcu] - mn) / (mx - mn); return rampa(o.ters ? 1 - t : t); });
    $(baslik).textContent = `İllere göre ${o.ad.toLocaleLowerCase('tr-TR')}`;
    const uc = o.ters ? [o.birim(mx), o.birim(mn)] : [o.birim(mn), o.birim(mx)];
    $(lejant).innerHTML = `<span>${uc[0]}</span><span class="rampa" style="background:linear-gradient(90deg, ${rampa(0)}, ${rampa(0.5)}, ${rampa(1)})"></span><span>${uc[1]}${o.ters ? ' (az = koyu)' : ''}</span>`;
  }
  document.querySelectorAll(`${secici} button`).forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll(`${secici} button`).forEach((x) => x.classList.toggle('aktif', x === b));
    olcu = b.dataset.olcu; boya();
  }));
  boya();
}

// Haritada tıklanan ilin verileri (Türkiye geneliyle birlikte)
async function ilKarti(hedef, plaka) {
  const kutu = $(hedef);
  kutu.innerHTML = '<div class="bos">Yükleniyor…</div>';
  const d = await api(`/il/${plaka}`);
  const i = d.il;
  kutu.innerHTML = `
    <h4>${kacis(i.ad)}</h4><div class="bolge">${kacis(i.bolge)} · ${fmt(i.nufus / 1e6, 2)} mn kişi</div>
    ${satir('Satış payı', '%' + fmt(i.pazar_payi, 2))}
    ${satir('Nüfus payı', '%' + fmt(d.nufus_payi, 2))}
    ${satir('Yıllık büyüme', '%' + fmt(i.buyume_orani), '%' + fmt(d.tr.buyume_orani))}
    ${satir('Kişi başı harcama', fmt(i.kisi_basi_tl / 1000, 1) + ' bin ₺', fmt(d.tr.kisi_basi_tl / 1000, 1))}
    ${satir('Teslim süresi', fmt(i.ort_teslim_saat) + ' sa', fmt(d.tr.ort_teslim_saat))}
    ${satir('Gel-Al / 100 bin kişi', fmt(i.gelal_100bin), fmt(d.tr.gelal_100bin))}
    ${satir('Üretim / satıcı payı', `%${fmt(d.uretim_payi, 2)} / %${fmt(d.satici_payi, 2)}`)}
    <div class="not">Bölgede en çok satan ürün: <b>${kacis(i.favori_urun)}</b></div>`;
}

// ---------------- Gezinme ----------------
const yuklendi = {};
const yukleyiciler = { ozet: ozetYukle, butce: pazarYukle, kampanya: kampanyaYukle, lojistik: lojistikYukle, satici: saticiYukle, senaryolar: karsilastirmaYukle };
function bolumAc(ad) {
  if (!yukleyiciler[ad]) ad = 'ozet';
  document.querySelectorAll('.menu-ogesi[data-bolum]').forEach((m) => m.classList.toggle('aktif', m.dataset.bolum === ad));
  document.querySelectorAll('.bolum').forEach((b) => b.classList.toggle('aktif', b.id === ad));
  if (location.hash !== '#' + ad) history.replaceState(null, '', '#' + ad);
  window.scrollTo(0, 0);
  if (!yuklendi[ad]) {
    yuklendi[ad] = true;
    yukleyiciler[ad]().catch((e) => { yuklendi[ad] = false; bildir(e.message); });
  }
}
document.querySelectorAll('.menu-ogesi[data-bolum]').forEach((m) => m.addEventListener('click', () => bolumAc(m.dataset.bolum)));

// =====================================================================
// GENEL BAKIŞ
// =====================================================================
async function ozetYukle() {
  const [d, kp] = await Promise.all([api('/ozet'), api('/kampanya')]);
  ozetWiYukle().catch((e) => bildir(e.message));
  kpiCiz('#ozetKpi', [
    { etiket: `E-ticaret hacmi (${d.kpi.yil})`, deger: fmt(d.kpi.hacim_milyar_tl / 1000, 2), birim: 'trilyon ₺', not: `Yıllık büyüme %${fmt(d.kpi.buyume_orani)} · ETBİS`, vurgu: true },
    { etiket: 'Ortalama teslim süresi', deger: fmt(d.kpi.ort_teslim_saat), birim: 'saat', not: 'Türkiye geneli · ETBİS 2025' },
    { etiket: 'Trendyol satıcı (iş ortağı)', deger: fmt(d.kpi.satici_sayisi / 1000, 0), birim: 'bin', not: 'Sosyoekonomik Etki Raporu 2025' },
    { etiket: 'Gel-Al teslimat noktası', deger: fmt(d.kpi.gelal_nokta, 0), birim: 'nokta', not: '81 il · Trendyol, Nisan 2026' },
  ]);
  $('#ozetSorular').innerHTML = d.sorular.map((s) => `
    <button class="kart soru-kart" data-git="${s.sayfa}">
      <div class="ust"><span class="no">${s.soru}</span>${s.baslik}</div>
      <div class="veri">${s.veriler.map(([ad, v]) => `<div>${kacis(ad)}<b>${kacis(v)}</b></div>`).join('')}</div>
      <span class="git">Verileri incele →</span>
    </button>`).join('');
  document.querySelectorAll('#ozetSorular [data-git]').forEach((b) => b.addEventListener('click', () => bolumAc(b.dataset.git)));

  grafik('gYillik', {
    type: 'bar',
    data: { labels: d.yillik.map((y) => y.yil), datasets: [{ data: d.yillik.map((y) => y.hacim_milyar_tl), backgroundColor: d.yillik.map((_, i) => i === d.yillik.length - 1 ? R.tur : R.turAcik), ...cubuk, maxBarThickness: 44 }] },
    options: {
      layout: { padding: { top: 18 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v, i) => (i >= d.yillik.length - 3 ? fmt(v, 0) : null) },
        tooltip: { callbacks: { label: (c) => `${fmt(c.raw, 0)} milyar ₺` + (d.yillik[c.dataIndex].buyume_orani ? ` (+%${fmt(d.yillik[c.dataIndex].buyume_orani)})` : '') } } },
      scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => fmt(v, 0) } } },
    },
  });
  // Aylara göre talep (çizgi), ödeme yöntemleri (pasta)
  grafik('gOzetMevsim', {
    type: 'line',
    data: { labels: kp.mevsim.map((m) => m.ay.slice(0, 3)), datasets: [{ data: kp.mevsim.map((m) => m.katsayi), borderColor: R.tur, backgroundColor: R.tur + '22', fill: { value: 1 }, cubicInterpolationMode: 'monotone', pointRadius: 3, pointBackgroundColor: R.tur }] },
    options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `Talep: ${fmt(c.raw, 2)} (ortalama ay = 1,00)` } } },
      scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => fmt(v, 2) } } } },
  });
  grafik('gOzetOdeme', {
    type: 'pie',
    data: { labels: kp.odeme.map((x) => x.ad), datasets: [{ data: kp.odeme.map((x) => x.pay), backgroundColor: [R.tur, R.mavi, R.yesil, R.griKoyu], borderColor: '#fff', borderWidth: 2 }] },
    options: { plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11 } } }, tooltip: { callbacks: { label: (c) => `${c.label}: %${fmt(c.raw)}` } } } },
  });
  grafik('gBolge', {
    type: 'bar',
    data: { labels: d.bolgeler.map((b) => b.bolge), datasets: [{ data: d.bolgeler.map((b) => b.pazar_payi), backgroundColor: R.tur, ...cubuk }] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 70 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v, i) => `%${fmt(v)} · ▲%${fmt(d.bolgeler[i].buyume_orani, 0)}` },
        tooltip: { callbacks: { label: (c) => { const b = d.bolgeler[c.dataIndex]; return [`Pazar payı: %${fmt(b.pazar_payi)}`, `Büyüme: %${fmt(b.buyume_orani)}`, `Teslim: ${fmt(b.ort_teslim_saat)} sa`]; } } } },
      scales: { x: { ticks: { callback: (v) => '%' + v } }, y: { grid: { display: false } } },
    },
  });
}

// Genel Bakış · What-if yarısı: piyasa tahmini + her sorunun başlangıç değerleri
async function ozetWiYukle() {
  const [pt, t] = await Promise.all([api('/senaryo/pazar'), tanimAl()]);
  const renk = { kotumser: R.griKoyu, baz: R.tur, iyimser: R.mavi };
  $('#pazarTahminAlt').textContent = `Milyar ₺ / ay · ${pt.aylar[0]} – ${pt.aylar[11]} · enflasyon varsayımı %${fmt(pt.enflasyon)} · reel büyüme: ${pt.piyasalar.map((p) => `${p.ad} %${fmt(p.reel_buyume, 0)}`).join(', ')}`;
  grafik('gPazarTahmin', {
    type: 'line',
    data: { labels: pt.aylar, datasets: pt.piyasalar.map((p) => ({ label: p.ad, data: p.seri, borderColor: renk[p.kod] || R.tur, backgroundColor: (renk[p.kod] || R.tur) + '18',
      borderWidth: p.kod === 'baz' ? 3 : 2, borderDash: p.kod === 'baz' ? [] : [6, 4], pointRadius: p.kod === 'baz' ? 3 : 0, tension: 0.3, fill: false })) },
    options: { interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'top', align: 'end' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 0)} milyar ₺` } } },
      scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => fmt(v, 0) } } } },
  });
  grafik('gPazarToplam', {
    type: 'bar',
    data: { labels: pt.piyasalar.map((p) => p.ad), datasets: [
      { label: '6 ay', data: pt.piyasalar.map((p) => p.toplam6), backgroundColor: R.turAcik, ...cubuk, maxBarThickness: 34 },
      { label: '12 ay', data: pt.piyasalar.map((p) => p.toplam12), backgroundColor: pt.piyasalar.map((p) => renk[p.kod] || R.tur), ...cubuk, maxBarThickness: 34 },
    ] },
    options: { layout: { padding: { top: 20 } }, plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => fmt(v / 1000, 1) + ' tr' },
      tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 0)} milyar ₺` } } },
      scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => fmt(v / 1000, 0) + ' tr' } } } },
  });
  const sonuclar = await Promise.all(Object.keys(SORU_AD).map((s) => hesaplaApi(s, {})));
  $('#ozetWi').innerHTML = sonuclar.map((r) => {
    const baz = r.sonuclar.baz.metrikler;
    const kaydiricilar = t.parametreler.filter((d) => d.soru === r.soru).map((d) => kacis(d.ad.replace(/\s*\(.*\)/, ''))).join(' · ');
    return `<button class="kart soru-kart wi-kart" data-wi="${SORU_SAYFA[r.soru]}">
      <div class="ust"><span class="no">${r.soru}</span>${SORU_AD[r.soru]}</div>
      <div class="kaydirici">Değiştirilebilen: ${kaydiricilar}</div>
      <div class="veri">${r.metrikler.filter((m) => !m.kapsam || m.kapsam.includes('TR')).map((m) => `<div>${kacis(m.ad)}<span class="iki-kucuk"><span><small>6 ay</small>${mFmt(m, baz[m.anahtar][0], ISARETLI.includes(m.anahtar))}</span><span><small>12 ay</small>${mFmt(m, baz[m.anahtar][1], ISARETLI.includes(m.anahtar))}</span></span></div>`).join('')}</div>
      <span class="git">What-if’i aç →</span>
    </button>`;
  }).join('');
  document.querySelectorAll('#ozetWi [data-wi]').forEach((b) => b.addEventListener('click', () => {
    bolumAc(b.dataset.wi);
    setTimeout(() => document.querySelector(`#${b.dataset.wi} .kb-bolum`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 700);
  }));
}

// =====================================================================
// S1 - REKLAM BÜTÇESİ: büyükşehirler ve Anadolu
// =====================================================================
async function pazarYukle() {
  const d = await api('/pazar');
  kararBari('#kb-S1', 'S1').catch((e) => bildir(e.message));
  const b = d.buyuksehir, a = d.anadolu;
  kpiCiz('#butceKpi', [
    { etiket: 'Büyükşehirler (İstanbul, Ankara, İzmir)', deger: '%' + fmt(b.pazar_payi), birim: 'satış payı', not: `Nüfus payı %${fmt(b.nufus_payi)} · kişi başı ${fmt(b.kisi_basi_tl / 1000, 1)} bin ₺`, vurgu: true },
    { etiket: 'Diğer 78 il', deger: '%' + fmt(a.pazar_payi), birim: 'satış payı', not: `Nüfus payı %${fmt(a.nufus_payi)} · kişi başı ${fmt(a.kisi_basi_tl / 1000, 1)} bin ₺` },
    { etiket: 'Yıllık büyüme: büyükşehir / diğer', deger: `%${fmt(b.buyume_orani)} / %${fmt(a.buyume_orani)}`, metin: true, not: 'Hacim ağırlıklı ortalama · Türkiye %52,2' },
  ]);
  await olcuHaritasi({
    svg: '#butceHarita', lejant: '#butceLejant', baslik: '#pazarHaritaBaslik', secici: '#pazarSecici', ilKart: '#butceIl', veri: d.iller,
    olcular: {
      buyume_orani: { ad: 'Yıllık büyüme', birim: (v) => '%' + fmt(v) },
      kisi_basi_tl: { ad: 'Kişi başı harcama', birim: (v) => fmt(v / 1000, 1) + ' bin ₺' },
      pazar_payi: { ad: 'Satış payı', birim: (v) => '%' + fmt(v, 2) },
    },
  });
  grafik('gPazarBolge', {
    type: 'bar',
    data: { labels: d.bolgeler.map((x) => x.bolge), datasets: [
      { label: 'Satış payı', data: d.bolgeler.map((x) => x.pazar_payi), backgroundColor: R.tur, ...cubuk, maxBarThickness: 16 },
      { label: 'Nüfus payı', data: d.bolgeler.map((x) => x.nufus_payi), backgroundColor: R.gri, ...cubuk, maxBarThickness: 16 },
    ] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 36 } },
      plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, metin: (v) => '%' + fmt(v) },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: %${fmt(c.raw)}`, afterBody: (c) => `Büyüme: %${fmt(d.bolgeler[c[0].dataIndex].buyume_orani)}` } } },
      scales: { x: { ticks: { callback: (v) => '%' + v } }, y: { grid: { display: false } } },
    },
  });
  // Bölgelere göre kişi başı harcama (sol) ve yıllık büyüme (sağ): aynı sıra, iki ayrı grafik
  const hb = [...d.bolgeler].sort((x, y) => y.kisi_basi_tl - x.kisi_basi_tl);
  const yanYana = (cid, ad, renk, deger, yaz, etiketler) => grafik(cid, {
    type: 'bar',
    data: { labels: hb.map((x) => x.bolge), datasets: [{ data: hb.map(deger), backgroundColor: renk, ...cubuk, maxBarThickness: 22 }] },
    options: { indexAxis: 'y', layout: { padding: { right: 56 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: yaz }, tooltip: { callbacks: { label: (c) => `${ad}: ${yaz(c.raw)}` } } },
      scales: { x: { display: false, beginAtZero: true }, y: { grid: { display: false }, afterFit: (e) => { e.width = etiketler ? 122 : 8; }, ticks: etiketler ? {} : { callback: () => ' ' } } } }, // sabit genişlik: satırlar ve başlıklar hizalı
  });
  yanYana('gPazarHarcama', 'Kişi başı harcama', R.tur, (x) => x.kisi_basi_tl / 1000, (v) => fmt(v, 1) + ' bin ₺', true);
  yanYana('gPazarBuyume', 'Yıllık büyüme', R.mavi, (x) => x.buyume_orani, (v) => '%' + fmt(v), false);
  grafik('gPazarHalka', {
    type: 'doughnut',
    data: { labels: ['İstanbul, Ankara, İzmir', 'Diğer 78 il'], datasets: [
      { label: 'Satış payı', data: [b.pazar_payi, a.pazar_payi], backgroundColor: [R.tur, R.mavi], borderColor: '#fff', borderWidth: 2 },
      { label: 'Nüfus payı', data: [b.nufus_payi, a.nufus_payi], backgroundColor: [R.turAcik, '#b9d6f6'], borderColor: '#fff', borderWidth: 2 },
    ] },
    options: { cutout: '38%', plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label} · ${c.label}: %${fmt(c.raw)}` } } } },
    plugins: [{ id: 'halkaEtiket', afterDraw(c) {
      const { ctx } = c; ctx.save(); ctx.font = `600 11px ${Chart.defaults.font.family}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      c.data.datasets.forEach((ds, di) => c.getDatasetMeta(di).data.forEach((el, i) => {
        const p = el.tooltipPosition(); ctx.fillStyle = di === 0 ? '#fff' : R.metin; ctx.fillText(`${di === 0 ? 'Satış' : 'Nüfus'} %${fmt(ds.data[i], 0)}`, p.x, p.y);
      }));
      ctx.restore();
    } }],
  });
  tabloCiz('#butceTablo', [
    { ad: 'İl', f: (i) => `<b>${kacis(i.ad)}</b>` },
    { ad: 'Büyüme', s: 1, f: (i) => `<b>%${fmt(i.buyume_orani)}</b>` },
    { ad: 'Satış payı', s: 1, f: (i) => '%' + fmt(i.pazar_payi, 2) },
    { ad: 'Nüfus payı', s: 1, f: (i) => '%' + fmt(i.nufus_payi, 2) },
    { ad: 'Ek hacim (mlr ₺)', s: 1, f: (i) => fmt(i.beklenen_artis_milyar_tl, 1) },
  ], d.yukselen);
}

// =====================================================================
// S2 - KAMPANYA & ÖDEME
// =====================================================================
async function kampanyaYukle() {
  const d = await api('/kampanya');
  kararBari('#kb-S2', 'S2').catch((e) => bildir(e.message));
  const o = d.ozet;
  kpiCiz('#kampanyaKpi', [
    { etiket: 'Yılın en yoğun ayı', deger: o.zirve.ay, metin: true, not: `Talep ortalama ayın ${fmt(o.zirve.katsayi, 2)} katı · en sakin ay ${o.dip.ay} (${fmt(o.dip.katsayi, 2)})`, vurgu: true },
    { etiket: 'Sıradaki özel dönem', deger: o.sonraki.ad, metin: true, not: `${tarih(o.sonraki.baslangic)} · ${o.sonraki.kalan_gun} gün sonra` },
    { etiket: 'Kartla ödeme payı', deger: '%' + fmt(o.kart_payi), not: 'E-ticaret hacminde · internetten kartlı ödeme 2025\'te %57 arttı (BKM)' },
  ]);
  const esik = 1.05;
  grafik('gMevsim', {
    type: 'bar',
    data: { labels: d.mevsim.map((m) => m.ay.slice(0, 3)), datasets: [{ data: d.mevsim.map((m) => m.katsayi), backgroundColor: d.mevsim.map((m) => (m.katsayi >= esik ? R.tur : R.gri)), ...cubuk, borderSkipped: false, base: 1 }] },
    options: {
      layout: { padding: { top: 18 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => (v >= esik ? fmt(v, 2) : null) },
        tooltip: { callbacks: { label: (c) => [`Talep katsayısı: ${fmt(c.raw, 2)} (${c.raw >= 1 ? '+' : ''}${fmt((c.raw - 1) * 100, 0)}%)`, d.mevsim[c.dataIndex].eticaret_payi ? `E-ticaretin ticaretteki payı: %${fmt(d.mevsim[c.dataIndex].eticaret_payi)}` : ''] } } },
      scales: { x: { grid: { display: false } }, y: { min: 0.8, max: 1.25, ticks: { callback: (v) => fmt(v, 2) } } },
    },
  });
  const odemeRenk = [R.tur, R.mavi, R.yesil, R.griKoyu];
  grafik('gOdeme', {
    type: 'doughnut',
    data: { labels: d.odeme.map((x) => x.ad), datasets: [{ data: d.odeme.map((x) => x.pay), backgroundColor: odemeRenk, borderColor: '#fff', borderWidth: 2 }] },
    options: { cutout: '62%', plugins: { legend: { position: 'bottom', labels: { generateLabels: (c) => c.data.labels.map((l, i) => ({ text: `${l}  %${fmt(c.data.datasets[0].data[i])}`, fillStyle: odemeRenk[i], strokeStyle: odemeRenk[i], pointStyle: 'rectRounded', index: i })) } },
      tooltip: { callbacks: { label: (c) => `${c.label}: %${fmt(c.raw)}` } } } },
  });
  const payli = d.mevsim.filter((m) => m.eticaret_payi != null);
  grafik('gKampanyaPay', {
    type: 'line',
    data: { labels: payli.map((m) => m.ay.slice(0, 3)), datasets: [{ data: payli.map((m) => m.eticaret_payi), borderColor: R.mavi, backgroundColor: R.mavi + '1f', fill: true, cubicInterpolationMode: 'monotone', pointRadius: 3.5, pointBackgroundColor: R.mavi }] },
    options: { layout: { padding: { top: 18, right: 22, left: 6 } }, plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => '%' + fmt(v) },
      tooltip: { callbacks: { label: (c) => `E-ticaret payı: %${fmt(c.raw)}` } } },
      scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => '%' + fmt(v, 0) } } } },
  });
  const donem = d.takvim.filter((p) => p.tur !== 'sezon').slice(0, 9);
  grafik('gKampanyaDonem', {
    type: 'bar',
    data: { labels: donem.map((p) => p.ad.replace(/\s\d{4}(\/\d{4})?$/, '')), datasets: [{ data: donem.map((p) => p.ay_talep_katsayisi), backgroundColor: donem.map((p) => (p.ay_talep_katsayisi >= 1 ? R.tur : R.gri)), ...cubuk, maxBarThickness: 16 }] },
    options: { indexAxis: 'y', layout: { padding: { right: 40, top: 14 } }, plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => fmt(v, 2) },
      dikeyCizgi: { isaretler: [[1, 'ortalama ay = 1,00']] },
      tooltip: { callbacks: { label: (c) => { const p = donem[c.dataIndex]; return [`${tarihKisa(p.baslangic)} – ${tarihKisa(p.bitis)} · ${p.kalan_gun} gün sonra`, `Ay talebi: ${fmt(c.raw, 2)}`]; } } } },
      scales: { y: { grid: { display: false } }, x: { min: 0.8, max: 1.25, ticks: { callback: (v) => fmt(v, 2) } } } },
  });
  const TUR = { kampanya: 'Kampanya', bayram: 'Bayram', ozel_gun: 'Özel gün', sezon: 'Sezon' };
  tabloCiz('#kampanyaTablo', [
    { ad: 'Dönem', f: (p) => `<b>${kacis(p.ad)}</b>` },
    { ad: 'Tür', f: (p) => TUR[p.tur] },
    { ad: 'Tarih', f: (p) => `<span style="white-space:nowrap">${tarihKisa(p.baslangic)} – ${tarihKisa(p.bitis)}</span>` },
    { ad: 'Kalan gün', s: 1, f: (p) => p.kalan_gun },
    { ad: 'Ay talebi', s: 1, f: (p) => `<b>${fmt(p.ay_talep_katsayisi, 2)}</b>` },
    { ad: 'Not', f: (p) => `<small>${kacis(p.aciklama || '')}</small>` },
  ], d.takvim);
}

// =====================================================================
// S3 - LOJİSTİK & GEL-AL
// =====================================================================
async function lojistikYukle() {
  const d = await api('/lojistik');
  kararBari('#kb-S3', 'S3').catch((e) => bildir(e.message));
  const o = d.ozet;
  $('#trYogunluk').textContent = fmt(o.tr_yogunluk);
  kpiCiz('#lojistikKpi', [
    { etiket: 'Türkiye ortalama teslim süresi', deger: fmt(o.tr_teslim), birim: 'saat', not: 'ETBİS 2025 · iki yıl önce 46 saat' },
    { etiket: 'Teslimatı 55 saati aşan il', deger: o.uzun_teslim_il, birim: '/ 81', not: `En yavaş bölge: ${d.bolgeler[0].bolge} (${fmt(d.bolgeler[0].ort_teslim_saat)} sa)`, vurgu: true },
    { etiket: 'Gel-Al yoğunluğu ortalamanın altındaki il', deger: o.dusuk_yogunluk_il, birim: '/ 81', not: `Türkiye: 100 bin kişiye ${fmt(o.tr_yogunluk)} nokta · ${o.dolapsiz_il} ilde akıllı dolap yok` },
  ]);
  await olcuHaritasi({
    svg: '#lojHarita', lejant: '#lojLejant', baslik: '#lojHaritaBaslik', secici: '#lojSecici', ilKart: '#lojIl', veri: d.iller,
    olcular: {
      ort_teslim_saat: { ad: 'Ortalama teslim süresi', birim: (v) => fmt(v) + ' sa' },
      kargo_maliyet_endeksi: { ad: 'Kargo maliyeti (İst.=100)', birim: (v) => fmt(v, 0) },
      gelal_100bin: { ad: 'Gel-Al / 100 bin kişi', birim: (v) => fmt(v), ters: true },
    },
  });
  const bl = d.bolgeler;
  // Gel-Al yoğunluğu ve akıllı dolap: bölge bölge
  grafik('gLojYogunluk', {
    type: 'bar',
    data: { labels: bl.map((b) => b.bolge), datasets: [{ data: bl.map((b) => b.gelal_100bin), backgroundColor: bl.map((b) => (b.gelal_100bin < o.tr_yogunluk ? R.tur : R.gri)), ...cubuk, maxBarThickness: 22 }] },
    options: { indexAxis: 'y', layout: { padding: { right: 44, top: 18 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => fmt(v) },
        dikeyCizgi: { isaretler: [[o.tr_yogunluk, `TR ${fmt(o.tr_yogunluk)}`, R.metin]] },
        tooltip: { callbacks: { label: (c) => `100 bin kişiye ${fmt(c.raw)} Gel-Al noktası (TR ${fmt(o.tr_yogunluk)})` } } },
      scales: { x: { beginAtZero: true }, y: { grid: { display: false } } } },
  });
  const dolap = bl.map((b) => { const g = d.iller.filter((i) => i.bolge === b.bolge); return { var: g.filter((i) => i.akilli_dolap > 0).length, toplam: g.length }; });
  grafik('gLojDolap', {
    type: 'bar',
    data: { labels: bl.map((b) => b.bolge), datasets: [
      { label: 'Dolabı olan il', data: dolap.map((x) => x.var), backgroundColor: R.mavi, ...ayrikCubuk },
      { label: 'Dolabı olmayan il', data: dolap.map((x) => x.toplam - x.var), backgroundColor: R.gri, ...ayrikCubuk },
    ] },
    options: { indexAxis: 'y', layout: { padding: { right: 90 } },
      plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, yalnizca: 1, metin: (_, i) => `${dolap[i].var} / ${dolap[i].toplam} il` },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.raw}` } } },
      scales: { x: { stacked: true, ticks: { precision: 0 } }, y: { stacked: true, grid: { display: false } } } },
  });
  grafik('gLojistik', {
    type: 'bar',
    data: { labels: bl.map((b) => b.bolge), datasets: [{ data: bl.map((b) => b.ort_teslim_saat), backgroundColor: bl.map((b) => (b.ort_teslim_saat > o.tr_teslim ? R.tur : R.gri)), ...cubuk, maxBarThickness: 22 }] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 120, top: 18 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v, k) => `${fmt(v)} sa · Gel-Al ${fmt(bl[k].gelal_100bin)}` },
        tooltip: { callbacks: { label: (c) => { const b = bl[c.dataIndex]; return [`Teslim: ${fmt(b.ort_teslim_saat)} sa (TR ${fmt(o.tr_teslim)})`, `Gel-Al: 100 bin kişiye ${fmt(b.gelal_100bin)}`, `Kargo maliyeti: ${b.kargo_maliyet_endeksi} (İst.=100)`]; } } } },
      scales: { x: { min: 0, ticks: { callback: (v) => v + ' sa' } }, y: { grid: { display: false } } },
    },
    plugins: [{ id: 'trCizgi', afterDatasetsDraw(c) {
      const { ctx, chartArea: a, scales: { x } } = c; const px = x.getPixelForValue(o.tr_teslim);
      ctx.save(); ctx.strokeStyle = R.metin; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke();
      ctx.setLineDash([]); ctx.font = `600 11px ${Chart.defaults.font.family}`; ctx.fillStyle = R.metin; ctx.textAlign = 'center'; ctx.fillText(`TR ${fmt(o.tr_teslim)} sa`, px, a.top - 6); ctx.restore();
    } }],
  });
  tabloCiz('#lojistikTablo', [
    { ad: 'İl', f: (i) => `<b>${kacis(i.ad)}</b>` },
    { ad: 'Teslim (sa)', s: 1, f: (i) => `<b>${fmt(i.ort_teslim_saat)}</b>` },
    { ad: 'Kargo', s: 1, f: (i) => fmt(i.kargo_maliyet_endeksi, 0) },
    { ad: 'Gel-Al', s: 1, f: (i) => fmt(i.gelal_100bin) },
    { ad: 'Dolap', s: 1, f: (i) => fmt(i.akilli_dolap, 0) },
  ], d.iller.slice(0, 10));
}

// =====================================================================
// S4 - SATICI & ÜRETİM
// =====================================================================
async function saticiYukle() {
  const d = await api('/satici');
  kararBari('#kb-S4', 'S4').catch((e) => bildir(e.message));
  const o = d.ozet;
  kpiCiz('#saticiKpi', [
    { etiket: 'Trendyol satıcı (iş ortağı)', deger: fmt(o.toplam_satici / 1000, 0), birim: 'bin', not: `Satıcıların %${fmt(o.marmara_payi)}'ı Marmara'da` },
    { etiket: 'Üretimi satıcısının 1,5 katından büyük il', deger: o.acik_il, birim: 'il', not: 'Üretim payı %0,5 ve üzeri iller arasında', vurgu: true },
    { etiket: 'En büyük fark', deger: o.en_yuksek.ad, metin: true, not: `Üretim payı %${fmt(o.en_yuksek.uretim_payi, 2)}, satıcı payı %${fmt(o.en_yuksek.satici_payi, 2)} (${fmt(o.en_yuksek.oran)}×)` },
  ]);
  const g = d.iller.slice(0, 10);
  grafik('gSatici', {
    type: 'bar',
    data: { labels: g.map((i) => i.ad), datasets: [
      { label: 'Üretim (ihracat) payı', data: g.map((i) => i.uretim_payi), backgroundColor: R.tur, ...cubuk, maxBarThickness: 14 },
      { label: 'Satıcı payı', data: g.map((i) => i.satici_payi), backgroundColor: R.gri, ...cubuk, maxBarThickness: 14 },
    ] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 40 } },
      plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, yalnizca: 0, metin: (v, k) => `${fmt(g[k].oran)}×` },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: %${fmt(c.raw, 2)}` } } },
      scales: { x: { ticks: { callback: (v) => '%' + v } }, y: { grid: { display: false } } },
    },
  });
  // Bölgelerin üretimdeki ve satıcı sayısındaki payı
  grafik('gSaticiBolge', {
    type: 'bar',
    data: { labels: d.bolgeler.map((b) => b.bolge), datasets: [
      { label: 'Üretim (ihracat) payı', data: d.bolgeler.map((b) => b.uretim_payi), backgroundColor: R.tur, ...cubuk, maxBarThickness: 14 },
      { label: 'Satıcı payı', data: d.bolgeler.map((b) => b.pay), backgroundColor: R.gri, ...cubuk, maxBarThickness: 14 },
    ] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 48 } },
      plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, metin: (v) => '%' + fmt(v) },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: %${fmt(c.raw)}`, afterBody: (c) => `${fmt(d.bolgeler[c[0].dataIndex].satici_sayisi, 0)} satıcı` } } },
      scales: { x: { ticks: { callback: (v) => '%' + v } }, y: { grid: { display: false } } },
    },
  });
  // Üretimine göre eksik satıcı: il il ve bölge bölge
  const ek = d.iller.filter((i) => i.eksik_satici > 0).sort((a, b) => b.eksik_satici - a.eksik_satici);
  grafik('gSaticiEksik', {
    type: 'bar',
    data: { labels: ek.map((i) => i.ad), datasets: [
      { label: 'Bugünkü satıcı', data: ek.map((i) => i.satici_sayisi), backgroundColor: R.gri, ...ayrikCubuk },
      { label: 'Üretimine göre eksik satıcı', data: ek.map((i) => i.eksik_satici), backgroundColor: R.tur, ...ayrikCubuk },
    ] },
    options: { indexAxis: 'y', layout: { padding: { right: 84 } },
      plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, yalnizca: 1, metin: (v) => `${fmt(v, 0)} eksik` },
        tooltip: { mode: 'index', callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 0)}` } } },
      scales: { x: { stacked: true, ticks: { callback: (v) => fmt(v, 0) } }, y: { stacked: true, grid: { display: false }, ticks: { autoSkip: false } } } },
  });
  const eb = [...d.bolgeler].sort((a, b) => b.eksik_satici - a.eksik_satici);
  grafik('gSaticiEksikBolge', {
    type: 'bar',
    data: { labels: eb.map((b) => b.bolge), datasets: [{ data: eb.map((b) => b.eksik_satici), backgroundColor: R.tur, ...cubuk, maxBarThickness: 22 }] },
    options: { indexAxis: 'y', layout: { padding: { right: 60 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => fmt(v, 0) },
        tooltip: { callbacks: { label: (c) => `${fmt(c.raw, 0)} eksik satıcı`, afterLabel: (c) => ek.filter((i) => i.bolge === eb[c.dataIndex].bolge).map((i) => `${i.ad}: ${fmt(i.eksik_satici, 0)}`) } } },
      scales: { x: { ticks: { callback: (v) => fmt(v, 0) } }, y: { grid: { display: false } } } },
  });
  tabloCiz('#saticiTablo', [
    { ad: 'İl', f: (i) => `<b>${kacis(i.ad)}</b>` },
    { ad: 'Bölge', f: (i) => kacis(i.bolge) },
    { ad: 'Satıcı sayısı', s: 1, f: (i) => fmt(i.satici_sayisi, 0) },
    { ad: 'İhracat (mn $/ay)', s: 1, f: (i) => fmt(i.ihracat_milyon_usd, 0) },
    { ad: 'Üretim payı', s: 1, f: (i) => '%' + fmt(i.uretim_payi, 2) },
    { ad: 'Satıcı payı', s: 1, f: (i) => '%' + fmt(i.satici_payi, 2) },
    { ad: 'Oran', s: 1, f: (i) => `<b>${fmt(i.oran)}×</b>` },
    { ad: 'Büyüme', s: 1, f: (i) => '%' + fmt(i.buyume_orani) },
  ], d.iller.slice(0, 12));
}

// ---------------- Kullanıcı, kaynaklar, çıkış ----------------
api('/ben').then((u) => {
  $('#kAd').textContent = u.adSoyad; $('#kRol').textContent = (u.rol === 'direktor' ? 'Direktör' : 'Analist') + ' · ' + u.kullaniciAdi;
  $('#avatar').textContent = u.adSoyad.split(' ').map((x) => x[0]).join('').slice(0, 2);
});
$('#kaynakBtn').addEventListener('click', async () => {
  const k = await api('/kaynaklar');
  $('#kaynakListe').innerHTML = k.map((x) => `<li><a href="${kacis(x.url)}" target="_blank" rel="noopener">${kacis(x.ad)}</a><br><small>${kacis(x.kullanim)}</small></li>`).join('');
  $('#kaynakModal').classList.add('acik');
});
$('#kaynakKapat').addEventListener('click', () => $('#kaynakModal').classList.remove('acik'));
$('#kaynakModal').addEventListener('click', (e) => { if (e.target.id === 'kaynakModal') e.target.classList.remove('acik'); });
$('#cikisBtn').addEventListener('click', async () => { await fetch('/auth/cikis', { method: 'POST' }); location.href = '/giris'; });

bolumAc(location.hash.slice(1) || 'ozet');
