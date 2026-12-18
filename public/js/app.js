/* =====================================================================
 * Trendyol KDS - Dashboard
 * Panel karar vermez: her ekran bir karar sorusuna ait verileri gösterir,
 * kararı yönetici verir. Her ekran iki yarıdan oluşur:
 *   1) Bilgi Sistemi: soru → "ne görüyoruz?" → göstergeler → harita / grafikler → tablo
 *   2) Karar Destek · What-if: varsayımlar → 6 / 12 ay sonuçları (public/js/senaryo.js)
 * ===================================================================== */

// ---------------- Yardımcılar ----------------
const $ = (s) => document.querySelector(s);
const fmt = (v, b = 1) => v == null ? '–' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: b, maximumFractionDigits: b });
const tarih = (s) => new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const tarihKisa = (s) => new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const kacis = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kisa = (ad) => ad.split(/[,/&]/)[0].trim();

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

// Çubuk ucuna / noktaya değer yazan küçük eklenti
Chart.register({
  id: 'degerEtiketi',
  afterDatasetsDraw(chart, _, ayar) {
    if (!ayar || !ayar.goster) return;
    const { ctx } = chart;
    ctx.save();
    ctx.font = `600 11px ${Chart.defaults.font.family}`;
    ctx.fillStyle = R.metin;
    chart.data.datasets.forEach((ds, di) => {
      if (ayar.yalnizca != null && ayar.yalnizca !== di) return;
      chart.getDatasetMeta(di).data.forEach((el, i) => {
        const metin = ayar.metin(ds.data[i], i, di);
        if (metin == null) return;
        const negatif = (typeof ds.data[i] === 'number' ? ds.data[i] : 0) < 0;
        if (chart.config.type === 'bubble') {
          ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
          ctx.fillText(metin, el.x, el.y - el.options.radius - 3);
        } else if (chart.options.indexAxis === 'y') {
          // Negatif değerlerin etiketi sıfır çizgisinin sağına yazılır (eksen etiketleriyle çakışmasın)
          const x = negatif ? chart.scales.x.getPixelForValue(0) : el.x;
          ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(metin, x + 6, el.y);
        } else {
          ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
          ctx.fillText(metin, el.x, el.y - 4);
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
// "Bu bölümde ne görüyoruz?" kutusu: verilerden üretilen sade cümleler (yorum ve karar yöneticiye aittir)
function anlatimCiz(hedef, maddeler) {
  $(hedef).innerHTML = `<h4>Bu bölümde ne görüyoruz?</h4><ul>${maddeler.map((m) => `<li>${m}</li>`).join('')}</ul>`;
}
// Bölüm içi gezinme (1 Bilgi Sistemi / 2 What-if)
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-hedef]');
  if (b) document.getElementById(b.dataset.hedef)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
const PALET = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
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
const yukleyiciler = { ozet: ozetYukle, butce: pazarYukle, kampanya: kampanyaYukle, lojistik: lojistikYukle, satici: saticiYukle, kategori: kategoriYukle, senaryolar: karsilastirmaYukle };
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
  const [d, kp, kt] = await Promise.all([api('/ozet'), api('/kampanya'), api('/kategori')]);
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
  // Aylara göre talep (çizgi), kategori payları (halka), ödeme yöntemleri (pasta)
  grafik('gOzetMevsim', {
    type: 'line',
    data: { labels: kp.mevsim.map((m) => m.ay.slice(0, 3)), datasets: [{ data: kp.mevsim.map((m) => m.katsayi), borderColor: R.tur, backgroundColor: R.tur + '22', fill: { value: 1 }, cubicInterpolationMode: 'monotone', pointRadius: 3, pointBackgroundColor: R.tur }] },
    options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `Talep: ${fmt(c.raw, 2)} (ortalama ay = 1,00)` } } },
      scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => fmt(v, 2) } } } },
  });
  const kat = [...kt.kategoriler].sort((a, b) => b.hacim_payi - a.hacim_payi);
  grafik('gOzetKategori', {
    type: 'doughnut',
    data: { labels: kat.map((k) => kisa(k.ad)), datasets: [{ data: kat.map((k) => k.hacim_payi), backgroundColor: PALET, borderColor: '#fff', borderWidth: 2 }] },
    options: { cutout: '58%', plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11 } } }, tooltip: { callbacks: { label: (c) => `${c.label}: %${fmt(c.raw)}` } } } },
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
    const kaydiricilar = t.parametreler.filter((d) => d.soru === r.soru && d.tip === 'aralik').map((d) => kacis(d.ad.replace(/\s*\(.*\)/, ''))).join(' · ');
    return `<button class="kart soru-kart wi-kart" data-wi="${SORU_SAYFA[r.soru]}">
      <div class="ust"><span class="no">${r.soru}</span>${SORU_AD[r.soru]}</div>
      <div class="kaydirici">Değiştirilebilen: ${kaydiricilar}</div>
      <div class="veri">${r.metrikler.map((m) => `<div>${kacis(m.ad)}<span class="iki-kucuk"><span><small>6 ay</small>${mFmt(m, baz[m.anahtar][0], ISARETLI.includes(m.anahtar))}</span><span><small>12 ay</small>${mFmt(m, baz[m.anahtar][1], ISARETLI.includes(m.anahtar))}</span></span></div>`).join('')}</div>
      <span class="git">What-if’i aç →</span>
    </button>`;
  }).join('');
  document.querySelectorAll('#ozetWi [data-wi]').forEach((b) => b.addEventListener('click', () => {
    bolumAc(b.dataset.wi);
    setTimeout(() => document.getElementById(b.dataset.wi + '-wi')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 700);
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
  anlatimCiz('#butceAnlatim', [
    `Türkiye nüfusunun <b>%${fmt(b.nufus_payi)}</b>'i İstanbul, Ankara ve İzmir'de yaşıyor ama e-ticaret satışlarının <b>%${fmt(b.pazar_payi)}</b>'i bu üç ilden geliyor.`,
    `Diğer 78 ilde e-ticaret yılda <b>%${fmt(a.buyume_orani)}</b> büyüyor; büyükşehirlerde bu oran <b>%${fmt(b.buyume_orani)}</b>.`,
    `En hızlı büyüyen il <b>${kacis(d.yukselen[0].ad)}</b> (%${fmt(d.yukselen[0].buyume_orani)}). Haritada koyu renkli iller daha hızlı büyüyor.`,
  ]);
  // İller: kişi başı harcama × büyüme (kabarcık)
  const ilGrup = [true, false].map((bs) => d.iller.filter((i) => i.buyuksehir === bs));
  grafik('gPazarDagilim', {
    type: 'bubble',
    data: { datasets: ilGrup.map((g, k) => ({ label: k === 0 ? 'İstanbul, Ankara, İzmir' : 'Diğer 78 il',
      data: g.map((i) => ({ x: i.kisi_basi_tl / 1000, y: i.buyume_orani, r: 3 + Math.sqrt(i.pazar_payi) * 3.2, ad: i.ad })),
      backgroundColor: k === 0 ? R.tur + 'cc' : R.mavi + '55', borderColor: k === 0 ? R.tur : R.mavi, borderWidth: 1 })) },
    options: { plugins: { legend: { position: 'top', align: 'start' },
      tooltip: { callbacks: { label: (c) => `${c.raw.ad}: kişi başı ${fmt(c.raw.x, 1)} bin ₺ · büyüme %${fmt(c.raw.y)}` } } },
      scales: { x: { title: { display: true, text: 'Kişi başı harcama (bin ₺)' } }, y: { title: { display: true, text: 'Yıllık büyüme (%)' } } } },
  });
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
  anlatimCiz('#kampanyaAnlatim', [
    `Yılın en yoğun ayı <b>${kacis(o.zirve.ay)}</b>: talep ortalama ayın <b>${fmt(o.zirve.katsayi, 2)}</b> katı. En sakin ay <b>${kacis(o.dip.ay)}</b>.`,
    `E-ticaret ödemelerinin <b>%${fmt(o.kart_payi)}</b>'i kartla yapılıyor; taksit ve alışveriş kredisi kampanyaların önemli bir parçası.`,
    `Sıradaki özel dönem <b>${kacis(o.sonraki.ad)}</b>, <b>${o.sonraki.kalan_gun} gün</b> sonra başlıyor.`,
  ]);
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
    { ad: 'Sezonu güçlü kategori', f: (p) => `${kacis(p.sezonu_guclu_kategori)} <span class="t-rozet">×${fmt(p.kategori_katsayi, 2)}</span>` },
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
  anlatimCiz('#lojistikAnlatim', [
    `Türkiye'de bir sipariş ortalama <b>${fmt(o.tr_teslim)} saatte</b> teslim ediliyor; en yavaş bölge <b>${kacis(d.bolgeler[0].bolge)}</b> (${fmt(d.bolgeler[0].ort_teslim_saat)} sa).`,
    `<b>${o.uzun_teslim_il} ilde</b> teslimat 55 saati aşıyor; bu iller haritada koyu renkte.`,
    `100 bin kişiye <b>${fmt(o.tr_yogunluk)}</b> Gel-Al noktası düşüyor; <b>${o.dolapsiz_il} ilde</b> akıllı teslimat dolabı yok.`,
  ]);
  grafik('gLojDagilim', {
    type: 'scatter',
    data: { datasets: [
      { label: '55 saati aşan iller', data: d.iller.filter((i) => i.ort_teslim_saat > 55).map((i) => ({ x: i.gelal_100bin, y: i.ort_teslim_saat, ad: i.ad })), backgroundColor: R.tur, pointRadius: 5 },
      { label: 'Diğer iller', data: d.iller.filter((i) => i.ort_teslim_saat <= 55).map((i) => ({ x: i.gelal_100bin, y: i.ort_teslim_saat, ad: i.ad })), backgroundColor: R.mavi + '88', pointRadius: 4 },
    ] },
    options: { plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.raw.ad}: ${fmt(c.raw.y)} sa · Gel-Al ${fmt(c.raw.x)}` } },
      dikeyCizgi: { isaretler: [[o.tr_yogunluk, `TR ${fmt(o.tr_yogunluk)}`]] } },
      scales: { x: { title: { display: true, text: 'Gel-Al noktası / 100 bin kişi' } }, y: { title: { display: true, text: 'Teslim süresi (saat)' } } } },
  });
  const dolapli = d.iller.filter((i) => i.akilli_dolap > 0).length;
  grafik('gLojDolap', {
    type: 'doughnut',
    data: { labels: [`Dolap var (${dolapli} il)`, `Dolap yok (${81 - dolapli} il)`], datasets: [{ data: [dolapli, 81 - dolapli], backgroundColor: [R.yesil, R.gri], borderColor: '#fff', borderWidth: 3 }] },
    options: { cutout: '64%', plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.label}` } } } },
    plugins: [{ id: 'merkez', afterDraw(c) {
      const { ctx, chartArea: a } = c; const x = (a.left + a.right) / 2, y = (a.top + a.bottom) / 2;
      ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = R.metin; ctx.font = `750 30px ${Chart.defaults.font.family}`; ctx.fillText(`${dolapli}/81`, x, y + 4);
      ctx.font = `500 12px ${Chart.defaults.font.family}`; ctx.fillStyle = R.metin2; ctx.fillText('ilde akıllı dolap', x, y + 24); ctx.restore();
    } }],
  });
  const bl = d.bolgeler;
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
  grafik('gSaticiBolge', {
    type: 'bar',
    data: { labels: d.bolgeler.map((b) => b.bolge), datasets: [{ data: d.bolgeler.map((b) => b.pay), backgroundColor: R.mavi, ...cubuk, maxBarThickness: 20 }] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 56 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => '%' + fmt(v) },
        tooltip: { callbacks: { label: (c) => `%${fmt(c.raw)} · ${fmt(d.bolgeler[c.dataIndex].satici_sayisi, 0)} satıcı` } } },
      scales: { x: { ticks: { callback: (v) => '%' + v } }, y: { grid: { display: false } } },
    },
  });
  anlatimCiz('#saticiAnlatim', [
    `Trendyol'da <b>${fmt(o.toplam_satici / 1000, 0)} bin</b> satıcı var; bunların <b>%${fmt(o.marmara_payi)}</b>'i Marmara'da.`,
    `<b>${o.acik_il} ilin</b> üretim (ihracat) payı, platformdaki satıcı payının 1,5 katından büyük: bu iller üretimine göre az temsil ediliyor.`,
    `En büyük fark <b>${kacis(o.en_yuksek.ad)}</b>'de: üretim payı %${fmt(o.en_yuksek.uretim_payi, 2)}, satıcı payı %${fmt(o.en_yuksek.satici_payi, 2)}.`,
  ]);
  const mx = Math.max(...d.iller.map((i) => Math.max(i.uretim_payi, i.satici_payi)));
  grafik('gSaticiDagilim', {
    type: 'scatter',
    data: { datasets: [
      { label: 'İl', data: d.iller.map((i) => ({ x: i.uretim_payi, y: i.satici_payi, ad: i.ad, oran: i.oran })), backgroundColor: d.iller.map((i) => (i.oran > 1.5 ? R.tur : R.mavi + '99')), pointRadius: 5 },
      { type: 'line', label: 'Üretim payı = satıcı payı', data: [{ x: 0.1, y: 0.1 }, { x: mx * 1.2, y: mx * 1.2 }], borderColor: R.griKoyu, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 },
    ] },
    options: { plugins: { legend: { position: 'top', align: 'start', labels: { filter: (l) => l.datasetIndex === 1 } },
      tooltip: { filter: (c) => c.datasetIndex === 0, callbacks: { label: (c) => `${c.raw.ad}: üretim %${fmt(c.raw.x, 2)} · satıcı %${fmt(c.raw.y, 2)} · oran ${fmt(c.raw.oran)}×` } } },
      scales: { x: { type: 'logarithmic', min: 0.3, title: { display: true, text: 'Üretim (ihracat) payı, % · log' }, ticks: { callback: (v) => ([0.5, 1, 2, 5, 10, 20, 40].includes(v) ? '%' + v : '') } },
        y: { type: 'logarithmic', min: 0.1, title: { display: true, text: 'Satıcı payı, % · log' }, ticks: { callback: (v) => ([0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 40].includes(v) ? '%' + v : '') } } } },
  });
  const gruplar = [['Fazla temsil (oran < 1)', (i) => i.oran < 1, R.mavi], ['Dengeli (1 – 1,5)', (i) => i.oran >= 1 && i.oran <= 1.5, R.gri], ['Az temsil (oran > 1,5)', (i) => i.oran > 1.5, R.tur]];
  grafik('gSaticiGrup', {
    type: 'bar',
    data: { labels: gruplar.map((g) => g[0]), datasets: [{ data: gruplar.map((g) => d.iller.filter(g[1]).length), backgroundColor: gruplar.map((g) => g[2]), ...cubuk, maxBarThickness: 70 }] },
    options: { layout: { padding: { top: 22 } }, plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => `${v} il` }, tooltip: { callbacks: { label: (c) => `${c.raw} il` } } },
      scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } } },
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

// =====================================================================
// S5 - KATEGORİ & STOK
// =====================================================================
async function kategoriYukle() {
  const d = await api('/kategori');
  kararBari('#kb-S5', 'S5').catch((e) => bildir(e.message));
  $('#stokAlt').textContent = `${d.donem} döneminde talep payının bugünkü paya göre değişimi (%) · sezon katsayıları ve büyümeye göre`;
  const o = d.ozet, ks = d.kategoriler;
  kpiCiz('#kategoriKpi', [
    { etiket: 'En büyük kategori', deger: o.buyuk.ad, metin: true, not: `${fmt(o.buyuk.hacim_milyar_tl, 0)} milyar ₺ · pazarın %${fmt(o.buyuk.hacim_payi)}'i`, vurgu: true },
    { etiket: 'En hızlı büyüyen', deger: o.hizli.ad, metin: true, not: `Yıllık büyüme %${fmt(o.hizli.buyume_orani)}` },
    { etiket: 'En yüksek net katkı', deger: o.karli.ad, metin: true, not: `100 ₺ satıştan ${fmt(o.karli.net_katki)} ₺ platforma kalır (iade sonrası)` },
  ]);
  const maxH = Math.max(...ks.map((k) => k.hacim_milyar_tl));
  grafik('gMatris', {
    type: 'bubble',
    data: { datasets: [{ data: ks.map((k) => ({ x: k.buyume_orani, y: k.net_katki, r: 8 + 22 * Math.sqrt(k.hacim_milyar_tl / maxH) })),
      backgroundColor: R.tur + 'bb', borderColor: '#fff', borderWidth: 2 }] },
    options: {
      layout: { padding: { top: 26, right: 20 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v, i) => kisa(ks[i].ad) },
        tooltip: { callbacks: { label: (c) => { const k = ks[c.dataIndex]; return [k.ad, `Büyüme: %${fmt(k.buyume_orani)}`, `Net katkı: %${fmt(k.net_katki)}`, `Hacim: ${fmt(k.hacim_milyar_tl, 0)} milyar ₺`]; } } } },
      scales: { x: { title: { display: true, text: 'Yıllık büyüme (%)' }, min: 36, max: 68 }, y: { title: { display: true, text: 'Net katkı (%)' }, min: 4, max: 20 } },
    },
    plugins: [{
      id: 'medyanCizgi',
      beforeDatasetsDraw(c) {
        const { ctx, chartArea: a, scales: { x, y } } = c;
        const ex = x.getPixelForValue(d.esik.buyume), ey = y.getPixelForValue(d.esik.net_katki);
        ctx.save(); ctx.strokeStyle = '#c3c7d3'; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(ex, a.top); ctx.lineTo(ex, a.bottom); ctx.moveTo(a.left, ey); ctx.lineTo(a.right, ey); ctx.stroke();
        ctx.setLineDash([]); ctx.font = `600 11px ${Chart.defaults.font.family}`; ctx.fillStyle = '#8b90a3';
        ctx.textAlign = 'right'; ctx.fillText('Hızlı büyüyen · yüksek katkı', a.right - 6, a.top + 14); ctx.fillText('Hızlı büyüyen · düşük katkı', a.right - 6, a.bottom - 8);
        ctx.textAlign = 'left'; ctx.fillText('Yavaş · yüksek katkı', a.left + 6, a.top + 14); ctx.fillText('Yavaş · düşük katkı', a.left + 6, a.bottom - 8);
        ctx.restore();
      },
    }],
  });
  const sezon = [...ks].sort((a, b) => b.talep_degisim - a.talep_degisim);
  grafik('gStok', {
    type: 'bar',
    data: { labels: sezon.map((k) => kisa(k.ad)), datasets: [{ data: sezon.map((k) => k.talep_degisim), backgroundColor: sezon.map((k) => (k.talep_degisim >= 0 ? R.tur : R.mavi)), ...cubuk, borderSkipped: false, maxBarThickness: 20 }] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 30, left: 10 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => `${v > 0 ? '+' : ''}${fmt(v)}%` },
        tooltip: { callbacks: { label: (c) => { const k = sezon[c.dataIndex]; return [`Bugünkü pay: %${fmt(k.hacim_payi)}`, `${d.donem} payı: %${fmt(k.donem_talep_payi)}`, `Değişim: ${fmt(k.talep_degisim)}%`]; } } } },
      scales: { x: { min: -10, max: 10, ticks: { stepSize: 5, callback: (v) => (v > 0 ? '+' : '') + v } }, y: { grid: { display: false } } },
    },
  });
  anlatimCiz('#kategoriAnlatim', [
    `Pazarın en büyük kategorisi <b>${kacis(o.buyuk.ad)}</b>: ${fmt(o.buyuk.hacim_milyar_tl, 0)} milyar ₺, pazarın %${fmt(o.buyuk.hacim_payi)}'i.`,
    `En hızlı büyüyen <b>${kacis(o.hizli.ad)}</b> (%${fmt(o.hizli.buyume_orani)}); 100 ₺ satıştan platforma en çok kalan <b>${kacis(o.karli.ad)}</b> (${fmt(o.karli.net_katki)} ₺).`,
    `Sağ üstteki kategoriler hem hızlı büyüyor hem de yüksek katkı bırakıyor; sezon grafiği önümüzdeki 6 ayda talebin hangi kategoriye kayacağını gösteriyor.`,
  ]);
  const AY3 = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const dort = ks.slice(0, 4).map((k) => d.sezon.find((s) => s.id === k.id)).filter(Boolean);
  grafik('gKategoriRadar', {
    type: 'radar',
    data: { labels: AY3, datasets: dort.map((s, i) => ({ label: kisa(s.ad), data: s.aylar, borderColor: PALET[i], backgroundColor: PALET[i] + '1c', borderWidth: 2, pointRadius: 2 })) },
    options: { plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 2)}` } } },
      scales: { r: { suggestedMin: 0.6, ticks: { display: false }, grid: { color: '#eef0f5' }, angleLines: { color: '#eef0f5' }, pointLabels: { font: { size: 11 } } } } },
  });
  const kp2 = [...ks].sort((a, b) => b.hacim_payi - a.hacim_payi);
  grafik('gKategoriPay', {
    type: 'doughnut',
    data: { labels: kp2.map((k) => kisa(k.ad)), datasets: [{ data: kp2.map((k) => k.hacim_payi), backgroundColor: PALET, borderColor: '#fff', borderWidth: 2 }] },
    options: { cutout: '55%', plugins: { legend: { position: 'right' }, tooltip: { callbacks: { label: (c) => `${c.label}: %${fmt(c.raw)}` } } } },
  });
  tabloCiz('#kategoriTablo', [
    { ad: 'Kategori', f: (k) => `<b>${kacis(k.ad)}</b>${k.veri_turu === 'tahmin' ? '<span class="t-rozet" title="Hacim tahmini">t</span>' : ''}` },
    { ad: 'Hacim (mlr ₺)', s: 1, f: (k) => fmt(k.hacim_milyar_tl, 0) },
    { ad: 'Pazar payı', s: 1, f: (k) => '%' + fmt(k.hacim_payi) },
    { ad: 'Büyüme', s: 1, f: (k) => '%' + fmt(k.buyume_orani) },
    { ad: 'Komisyon', s: 1, f: (k) => '%' + fmt(k.komisyon_orani) },
    { ad: 'İade', s: 1, f: (k) => '%' + fmt(k.iade_orani) },
    { ad: 'Net katkı', s: 1, f: (k) => `<b>%${fmt(k.net_katki)}</b>` },
    { ad: '6 ay talep değişimi', s: 1, f: (k) => `${k.talep_degisim > 0 ? '+' : ''}${fmt(k.talep_degisim)}%` },
  ], ks);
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
