/* =====================================================================
 * Trendyol KDS - Dashboard
 * Her ekran aynı düzende: Soru → Karar önerisi → 3 gösterge → 2 grafik → tablo
 * ===================================================================== */

// ---------------- Yardımcılar ----------------
const $ = (s) => document.querySelector(s);
const fmt = (v, b = 1) => v == null ? '–' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: b, maximumFractionDigits: b });
const tarih = (s) => new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const tarihKisa = (s) => new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const kacis = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(yol, ayar) {
  const r = await fetch('/api' + yol, ayar);
  if (r.status === 401) { location.href = '/giris'; throw new Error('Oturum yok'); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.hata || 'Hata');
  return j;
}
function bildir(metin) {
  const b = $('#bildirim'); b.textContent = metin; b.classList.add('goster');
  clearTimeout(bildir.t); bildir.t = setTimeout(() => b.classList.remove('goster'), 2600);
}

// Renkler: turuncu = artır / öncelik, gri = nötr, mavi = azalt
const R = { tur: '#f27a1a', turAcik: '#fbd0ad', gri: '#cfd3dc', griKoyu: '#8b90a3', mavi: '#257de0', yesil: '#00b894', metin: '#191c2b', metin2: '#5f6478' };
const KARAR_RENK = { 'Artır': R.tur, 'Koru': R.gri, 'Azalt': R.mavi };
const CEYREK_RENK = { 'Yıldız': R.tur, 'Büyüyen': R.mavi, 'Nakit': R.yesil, 'İzle': R.griKoyu };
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
        const yatay = chart.options.indexAxis === 'y';
        const negatif = (typeof ds.data[i] === 'number' ? ds.data[i] : 0) < 0;
        if (chart.config.type === 'bubble') {
          ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
          ctx.fillText(metin, el.x, el.y - el.options.radius - 3);
        } else if (yatay) {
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
const kararEtiketi = (k) => `<span class="etiket-k ${({ 'Artır': 'artir', 'Koru': 'koru', 'Azalt': 'azalt' })[k] || 'koru'}">${k}</span>`;
const satir = (ad, deger) => `<div class="satir"><span>${ad}</span><b>${deger}</b></div>`;

// Harita (GeoJSON bir kez yüklenir)
let geoVeri = null;
const geo = async () => geoVeri || (geoVeri = await (await fetch('/data/turkiye-iller.geojson')).json());

// Haritada tıklanan il için kısa karar kartı
async function ilKarti(hedef, plaka) {
  const kutu = $(hedef);
  kutu.innerHTML = '<div class="bos">Yükleniyor…</div>';
  const q = `?toplam=${$('#butceToplam').value}&odak=${$('#butceOdak').value}`;
  const { il, butce, lojistik, satici } = await api(`/il/${plaka}${q}`);
  kutu.innerHTML = `
    <h4>${kacis(il.ad)}</h4><div class="bolge">${kacis(il.bolge)} · ${fmt(il.nufus / 1e6, 2)} mn kişi</div>
    ${satir('Pazar payı', '%' + fmt(il.pazar_payi, 2))}
    ${satir('Yıllık büyüme', '%' + fmt(il.buyume_orani))}
    ${satir('Teslim süresi', fmt(il.ort_teslim_saat) + ' sa')}
    ${satir('Gel-Al noktası', fmt(il.gelal_nokta, 0))}
    ${satir('Önerilen bütçe', fmt(butce.butce_milyon_tl, 1) + ' mn ₺')}
    <div class="eylem"><b>Bütçe:</b> ${kararEtiketi(butce.karar)}<br>
      <b>Lojistik:</b> ${lojistik.ek_nokta ? `+${lojistik.ek_nokta} Gel-Al noktası` : kacis(lojistik.oneri)}<br>
      <b>Satıcı:</b> ${satici && satici.indirim_puan ? `${satici.indirim_puan} puan komisyon indirimi` : 'İndirim gerekmiyor'}<br>
      <b>Favori ürün:</b> ${kacis(il.favori_urun)}</div>`;
}

// ---------------- Gezinme ----------------
const yuklendi = {};
const yukleyiciler = { ozet: ozetYukle, butce: butceYukle, kampanya: kampanyaYukle, lojistik: lojistikYukle, satici: saticiYukle, kategori: kategoriYukle };
function bolumAc(ad) {
  if (!yukleyiciler[ad]) ad = 'ozet';
  document.querySelectorAll('.menu-ogesi[data-bolum]').forEach((m) => m.classList.toggle('aktif', m.dataset.bolum === ad));
  document.querySelectorAll('.bolum').forEach((b) => b.classList.toggle('aktif', b.id === ad));
  if (location.hash !== '#' + ad) history.replaceState(null, '', '#' + ad);
  window.scrollTo(0, 0);
  if (!yuklendi[ad] || ad === 'ozet') {
    yuklendi[ad] = true;
    yukleyiciler[ad]().catch((e) => { yuklendi[ad] = false; bildir(e.message); });
  }
}
document.querySelectorAll('.menu-ogesi[data-bolum]').forEach((m) => m.addEventListener('click', () => bolumAc(m.dataset.bolum)));

// =====================================================================
// GENEL BAKIŞ
// =====================================================================
async function ozetYukle() {
  const d = await api('/ozet');
  kpiCiz('#ozetKpi', [
    { etiket: `E-ticaret hacmi (${d.kpi.yil})`, deger: fmt(d.kpi.hacim_milyar_tl / 1000, 2), birim: 'trilyon ₺', not: `Yıllık büyüme %${fmt(d.kpi.buyume_orani)} · ETBİS`, vurgu: true },
    { etiket: 'Ortalama teslim süresi', deger: fmt(d.kpi.ort_teslim_saat), birim: 'saat', not: 'Türkiye geneli · ETBİS 2025' },
    { etiket: 'Trendyol satıcı (iş ortağı)', deger: fmt(d.kpi.satici_sayisi / 1000, 0), birim: 'bin', not: 'Satıcıların %50\'si Marmara\'da' },
    { etiket: 'Gel-Al teslimat noktası', deger: fmt(d.kpi.gelal_nokta, 0), birim: 'nokta', not: '81 il · Trendyol, Nisan 2026' },
  ]);
  $('#ozetCevaplar').innerHTML = d.cevaplar.map((c) => `
    <button class="kart cevap" data-git="${c.sayfa}">
      <div class="ust"><span class="no">${c.soru}</span>${c.baslik}</div>
      <p>${kacis(c.cevap)}</p><span class="git">Detayı gör →</span>
    </button>`).join('');
  document.querySelectorAll('[data-git]').forEach((b) => b.addEventListener('click', () => bolumAc(b.dataset.git)));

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
  await kararlariYukle();
}

async function kararlariYukle() {
  const liste = await api('/kararlar');
  $('#kararListe').innerHTML = liste.length ? liste.map((k) => `
    <li><span class="no">${k.soru}</span>
      <div class="metin"><b>${kacis(k.baslik)}</b><span>${kacis(k.ad_soyad)} · ${new Date(k.olusturma_tarihi).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })}${k.detay ? ' · ' + kacis(k.detay) : ''}</span></div>
      <button title="Sil" data-sil="${k.id}">×</button></li>`).join('')
    : '<li class="bos-not">Henüz kaydedilmiş karar yok. Bir karar ekranında “Kararı kaydet” düğmesine basın.</li>';
  document.querySelectorAll('[data-sil]').forEach((b) => b.addEventListener('click', async () => {
    await api('/kararlar/' + b.dataset.sil, { method: 'DELETE' });
    kararlariYukle();
  }));
}

// Kararı kaydet (her ekrandaki düğme)
const kayitBilgisi = {}; // soru -> { detay, parametreler }
document.querySelectorAll('[data-kaydet]').forEach((b) => b.addEventListener('click', async () => {
  const soru = b.dataset.kaydet;
  const kutu = b.closest('.karar-kutu').querySelector('.oneri');
  const k = kayitBilgisi[soru] || {};
  await api('/kararlar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ soru, baslik: kutu.textContent.trim().split(/(?<=\.)\s/)[0].slice(0, 150), detay: k.detay, parametreler: k.parametreler }) });
  bildir('Karar kaydedildi. Genel Bakış ekranında görebilirsiniz.');
}));

// =====================================================================
// S1 - REKLAM BÜTÇESİ
// =====================================================================
let butceHarita = null;
async function butceYukle() {
  const toplam = Number($('#butceToplam').value) || 500, odak = Number($('#butceOdak').value);
  $('#butceOdakDeger').textContent = '%' + odak;
  const d = await api(`/butce?toplam=${toplam}&odak=${odak}`);
  $('#butceKarar').textContent = d.karar;
  kayitBilgisi.S1 = { detay: `Toplam ${fmt(toplam, 0)} mn ₺, büyüme odaklılık %${odak}`, parametreler: { toplam, odak } };
  const o = d.ozet;
  kpiCiz('#butceKpi', [
    { etiket: 'Büyükşehirler (İst., Ank., İzm.)', deger: '%' + fmt(o.buyuksehir_payi), not: `${fmt(o.buyuksehir_milyon_tl, 1)} mn ₺ · satış payları %${fmt(o.buyuksehir_pazar_payi)}`, vurgu: true },
    { etiket: 'Diğer 78 il (Anadolu)', deger: '%' + fmt(o.anadolu_payi), not: `${fmt(o.anadolu_milyon_tl, 1)} mn ₺ · satış payları %${fmt(100 - o.buyuksehir_pazar_payi)}` },
    { etiket: 'Bütçesi artırılacak il', deger: o.artir_il_sayisi, birim: '/ 81', not: 'Öne çıkan: ' + o.one_cikan.slice(0, 3).join(', ') },
  ]);

  // Harita: Artır / Koru / Azalt
  const ilKarar = Object.fromEntries(d.iller.map((i) => [i.plaka, i]));
  if (!butceHarita) {
    butceHarita = Harita.ciz($('#butceHarita'), await geo(), {
      ipucu: (p) => { const i = ilKarar[p.plaka]; return `<b>${p.ad}</b><div class="satir"><span>Satış payı</span><span>%${fmt(i.pazar_payi, 2)}</span></div><div class="satir"><span>Bütçe payı</span><span>%${fmt(i.butce_payi, 2)}</span></div><div class="satir"><span>Bütçe</span><span>${fmt(i.butce_milyon_tl, 1)} mn ₺</span></div><div class="satir"><span>Karar</span><span>${i.karar}</span></div>`; },
      tikla: (p) => ilKarti('#butceIl', p.plaka),
    });
  }
  butceHarita.boya((p) => KARAR_RENK[ilKarar[p.plaka].karar]);
  butceYukle.ilKarar = ilKarar;

  grafik('gButceBolge', {
    type: 'bar',
    data: { labels: d.bolgeler.map((b) => b.bolge), datasets: [
      { label: 'Satış payı', data: d.bolgeler.map((b) => b.pazar_payi), backgroundColor: R.gri, ...cubuk, maxBarThickness: 16 },
      { label: 'Önerilen bütçe payı', data: d.bolgeler.map((b) => b.butce_payi), backgroundColor: R.tur, ...cubuk, maxBarThickness: 16 },
    ] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 36 } },
      plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, yalnizca: 1, metin: (v) => '%' + fmt(v) },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: %${fmt(c.raw)}` + (c.datasetIndex === 1 ? ` (${fmt(d.bolgeler[c.dataIndex].butce_milyon_tl, 1)} mn ₺)` : '') } } },
      scales: { x: { ticks: { callback: (v) => '%' + v } }, y: { grid: { display: false } } },
    },
  });

  const artir = d.iller.filter((i) => i.karar === 'Artır').sort((x, y) => y.fark_milyon_tl - x.fark_milyon_tl).slice(0, 10);
  tabloCiz('#butceTablo', [
    { ad: 'İl', f: (i) => `<b>${kacis(i.ad)}</b>` },
    { ad: 'Büyüme', s: 1, f: (i) => '%' + fmt(i.buyume_orani) },
    { ad: 'Satış payı', s: 1, f: (i) => '%' + fmt(i.pazar_payi, 2) },
    { ad: 'Bütçe payı', s: 1, f: (i) => '%' + fmt(i.butce_payi, 2) },
    { ad: 'Bütçe (mn ₺)', s: 1, f: (i) => `<b>${fmt(i.butce_milyon_tl, 1)}</b>` },
    { ad: 'Ek bütçe', s: 1, f: (i) => `<span class="etiket-k artir">+${fmt(i.fark_milyon_tl, 1)}</span>` },
  ], artir);
}
let butceZaman;
['#butceToplam', '#butceOdak'].forEach((s) => $(s).addEventListener('input', () => {
  $('#butceOdakDeger').textContent = '%' + $('#butceOdak').value;
  clearTimeout(butceZaman); butceZaman = setTimeout(() => butceYukle().catch((e) => bildir(e.message)), 200);
}));

// =====================================================================
// S2 - KAMPANYA & ÖDEME
// =====================================================================
async function kampanyaYukle() {
  const d = await api('/kampanya');
  $('#kampanyaKarar').textContent = d.karar;
  const s = d.ozet.sonraki;
  kayitBilgisi.S2 = { detay: `${s.ad}: hazırlık ${tarih(s.hazirlik)}, ödeme: ${s.odeme_onerisi}`, parametreler: { donem: s.ad } };
  kpiCiz('#kampanyaKpi', [
    { etiket: 'Sıradaki kritik dönem', deger: s.ad, metin: true, not: `${tarih(s.baslangic)} · ${s.kalan_gun} gün kaldı`, vurgu: true },
    { etiket: 'Hazırlık başlangıcı', deger: tarih(s.hazirlik), metin: true, not: `Ödeme: ${s.odeme_onerisi}` },
    { etiket: 'Yılın en yoğun ayı', deger: d.ozet.zirve.ay, not: `Talep ortalama ayın ${fmt(d.ozet.zirve.katsayi, 2)} katı (Efsane Kasım)` },
  ]);
  const esik = 1.05;
  grafik('gMevsim', {
    type: 'bar',
    data: { labels: d.mevsim.map((m) => m.ay.slice(0, 3)), datasets: [{ data: d.mevsim.map((m) => m.katsayi), backgroundColor: d.mevsim.map((m) => m.katsayi >= esik ? R.tur : R.gri), ...cubuk, borderSkipped: false, base: 1 }] },
    options: {
      layout: { padding: { top: 18 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => (v >= esik ? fmt(v, 2) : null) },
        tooltip: { callbacks: { label: (c) => `Talep katsayısı: ${fmt(c.raw, 2)} (${c.raw >= 1 ? '+' : ''}${fmt((c.raw - 1) * 100, 0)}%)` } } },
      scales: { x: { grid: { display: false } }, y: { min: 0.8, max: 1.25, ticks: { callback: (v) => fmt(v, 2) } } },
    },
  });
  const odemeRenk = [R.tur, R.mavi, R.yesil, R.griKoyu];
  grafik('gOdeme', {
    type: 'doughnut',
    data: { labels: d.odeme.map((o) => o.ad), datasets: [{ data: d.odeme.map((o) => o.pay), backgroundColor: odemeRenk, borderColor: '#fff', borderWidth: 2 }] },
    options: { cutout: '62%', plugins: { legend: { position: 'bottom', labels: { generateLabels: (c) => c.data.labels.map((l, i) => ({ text: `${l}  %${fmt(c.data.datasets[0].data[i])}`, fillStyle: odemeRenk[i], strokeStyle: odemeRenk[i], pointStyle: 'rectRounded', index: i })) } },
      tooltip: { callbacks: { label: (c) => `${c.label}: %${fmt(c.raw)}` } } } },
  });
  const TUR = { kampanya: 'Kampanya', bayram: 'Bayram', ozel_gun: 'Özel gün', sezon: 'Sezon' };
  tabloCiz('#kampanyaTablo', [
    { ad: 'Dönem', f: (p) => `<b>${kacis(p.ad)}</b>` },
    { ad: 'Tür', f: (p) => TUR[p.tur] },
    { ad: 'Tarih', f: (p) => `<span style="white-space:nowrap">${tarihKisa(p.baslangic)} – ${tarihKisa(p.bitis)}</span>` },
    { ad: 'Kalan gün', s: 1, f: (p) => p.kalan_gun },
    { ad: 'Hazırlık başlangıcı', f: (p) => tarihKisa(p.hazirlik) },
    { ad: 'Öne çıkan kategori', f: (p) => kacis(p.kategori) },
    { ad: 'Ödeme önerisi', f: (p) => kacis(p.odeme_onerisi) },
  ], d.plan);
}

// =====================================================================
// S3 - LOJİSTİK & GEL-AL
// =====================================================================
async function lojistikYukle() {
  const d = await api('/lojistik');
  $('#lojistikKarar').textContent = d.karar;
  kayitBilgisi.S3 = { detay: 'Öncelikli iller: ' + d.iller.slice(0, 5).map((i) => i.ad).join(', '), parametreler: { iller: d.iller.slice(0, 10).map((i) => ({ il: i.ad, ek_nokta: i.ek_nokta })) } };
  const o = d.ozet;
  kpiCiz('#lojistikKpi', [
    { etiket: 'Türkiye ortalama teslim süresi', deger: fmt(o.tr_teslim), birim: 'saat', not: 'ETBİS 2025 (2 yıl önce 46 saat)' },
    { etiket: 'Teslimatı 55 saati aşan il', deger: o.darbogaz_il, birim: '/ 81', not: 'Ağırlıkla Doğu ve Güneydoğu Anadolu', vurgu: true },
    { etiket: 'İlk 10 ile önerilen yeni Gel-Al', deger: fmt(o.ek_nokta_ilk10, 0), birim: 'nokta', not: `Türkiye ortalaması: 100 bin kişiye ${fmt(o.tr_yogunluk)} nokta` },
  ]);
  const ilVeri = Object.fromEntries(d.iller.map((i) => [i.plaka, i]));
  const mn = Math.min(...d.iller.map((i) => i.ort_teslim_saat)), mx = Math.max(...d.iller.map((i) => i.ort_teslim_saat));
  const h = Harita.ciz($('#lojHarita'), await geo(), {
    renk: (p) => rampa((ilVeri[p.plaka].ort_teslim_saat - mn) / (mx - mn)),
    ipucu: (p) => { const i = ilVeri[p.plaka]; return `<b>${p.ad}</b><div class="satir"><span>Teslim süresi</span><span>${fmt(i.ort_teslim_saat)} sa</span></div><div class="satir"><span>Gel-Al / 100 bin kişi</span><span>${fmt(i.gelal_100bin)}</span></div><div class="satir"><span>Öncelik skoru</span><span>${i.skor}</span></div>`; },
    tikla: (p) => ilKarti('#lojIl', p.plaka),
  });
  $('#lojLejant').innerHTML = `<span>${fmt(mn, 0)} sa</span><span class="rampa" style="background:linear-gradient(90deg, ${rampa(0)}, ${rampa(0.5)}, ${rampa(1)})"></span><span>${fmt(mx, 0)} sa</span>`;

  const ilk10 = d.iller.slice(0, 10);
  const bl = d.bolgeler;
  grafik('gLojistik', {
    type: 'bar',
    data: { labels: bl.map((b) => b.bolge), datasets: [{ data: bl.map((b) => b.ort_teslim_saat), backgroundColor: bl.map((b) => (b.ort_teslim_saat > o.tr_teslim ? R.tur : R.gri)), ...cubuk, maxBarThickness: 22 }] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 110, top: 18 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v, k) => `${fmt(v)} sa${bl[k].ek_nokta ? ' · +' + fmt(bl[k].ek_nokta, 0) + ' Gel-Al' : ''}` },
        tooltip: { callbacks: { label: (c) => { const b = bl[c.dataIndex]; return [`Teslim: ${fmt(b.ort_teslim_saat)} sa (TR ${fmt(o.tr_teslim)})`, `Gel-Al: ${fmt(b.gelal_nokta, 0)} nokta`, `Önerilen ek nokta: +${fmt(b.ek_nokta, 0)}`]; } } } },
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
    { ad: 'Teslim (sa)', s: 1, f: (i) => fmt(i.ort_teslim_saat) },
    { ad: 'Gel-Al / 100 bin', s: 1, f: (i) => fmt(i.gelal_100bin) },
    { ad: 'Skor', s: 1, f: (i) => `<b>${i.skor}</b>` },
    { ad: 'Ek Gel-Al', s: 1, f: (i) => (i.ek_nokta ? `<span class="etiket-k artir">+${i.ek_nokta}</span>` : '–') },
  ], ilk10);
}

// =====================================================================
// S4 - SATICI & KOMİSYON
// =====================================================================
async function saticiYukle() {
  const d = await api('/satici');
  $('#saticiKarar').textContent = d.karar;
  const tesvik = d.iller.filter((i) => i.indirim_puan > 0);
  kayitBilgisi.S4 = { detay: tesvik.map((t) => `${t.ad} −${t.indirim_puan}`).join(', '), parametreler: { iller: tesvik.map((t) => ({ il: t.ad, puan: t.indirim_puan })) } };
  const ilk = d.ozet.ilk;
  kpiCiz('#saticiKpi', [
    { etiket: 'Komisyon indirimi önerilen il', deger: d.ozet.tesvik_il, birim: 'il', not: `${d.ozet.uc_puan} ilde 3 puan (en yüksek) indirim`, vurgu: true },
    { etiket: 'En güçlü aday', deger: ilk.ad, metin: true, not: `Üretim payı satıcı payının ${fmt(ilk.acik)} katı` },
    { etiket: 'Toplam Trendyol satıcısı', deger: fmt(d.ozet.toplam_satici / 1000, 0), birim: 'bin', not: 'Sosyoekonomik Etki Raporu 2025' },
  ]);
  const g = tesvik.slice(0, 10);
  grafik('gSatici', {
    type: 'bar',
    data: { labels: g.map((i) => i.ad), datasets: [
      { label: 'Üretim (ihracat) payı', data: g.map((i) => i.uretim_payi), backgroundColor: R.tur, ...cubuk, maxBarThickness: 14 },
      { label: 'Satıcı payı', data: g.map((i) => i.satici_payi), backgroundColor: R.gri, ...cubuk, maxBarThickness: 14 },
    ] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 40 } },
      plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, yalnizca: 0, metin: (v, k) => `${fmt(g[k].acik)}×` },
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
  tabloCiz('#saticiTablo', [
    { ad: 'İl', f: (i) => `<b>${kacis(i.ad)}</b>` },
    { ad: 'Bölge', f: (i) => kacis(i.bolge) },
    { ad: 'Satıcı sayısı', s: 1, f: (i) => fmt(i.satici_sayisi, 0) },
    { ad: 'Üretim payı', s: 1, f: (i) => '%' + fmt(i.uretim_payi, 2) },
    { ad: 'Satıcı payı', s: 1, f: (i) => '%' + fmt(i.satici_payi, 2) },
    { ad: 'Açık', s: 1, f: (i) => `<b>${fmt(i.acik)}×</b>` },
    { ad: 'İndirim', s: 1, f: (i) => `<span class="etiket-k artir">−${i.indirim_puan} puan</span>` },
    { ad: 'Teşvik paketi', f: (i) => kacis(i.paket) },
  ], tesvik);
}

// =====================================================================
// S5 - KATEGORİ & STOK
// =====================================================================
async function kategoriYukle() {
  const d = await api('/kategori');
  $('#kategoriKarar').textContent = d.karar;
  $('#stokAlt').textContent = `${d.donem} döneminde talep payındaki değişim (%) · ±3'ün dışı = stok kararı`;
  kayitBilgisi.S5 = { detay: d.kategoriler.filter((k) => k.stok !== 'Koru').map((k) => `${k.ad}: ${k.stok}`).join(', '), parametreler: { donem: d.donem } };
  const o = d.ozet;
  const ks = d.kategoriler;
  const kisa = (ad) => ad.split(/[,/&]/)[0].trim();
  kpiCiz('#kategoriKpi', [
    { etiket: '1. öncelikli kategori', deger: o.birinci.ad, metin: true, not: `Öncelik skoru ${o.birinci.skor} / 100 · büyüme %${fmt(o.birinci.buyume_orani)}`, vurgu: true },
    { etiket: 'Stoğu artırılacak kategori', deger: ks.filter((k) => k.stok === 'Artır').length, birim: `/ ${ks.length}`, not: ks.filter((k) => k.stok === 'Azalt').length ? 'Azaltılacak: ' + ks.filter((k) => k.stok === 'Azalt').map((k) => kisa(k.ad)).join(', ') : 'Azaltılacak kategori yok' },
    { etiket: 'En yüksek net katkı', deger: o.karli.ad, metin: true, not: `100 ₺ satıştan ${fmt(o.karli.net_katki)} ₺ platforma kalır (iade sonrası)` },
  ]);
  const maxH = Math.max(...ks.map((k) => k.hacim_milyar_tl));
  grafik('gMatris', {
    type: 'bubble',
    data: { datasets: [{ data: ks.map((k) => ({ x: k.buyume_orani, y: k.net_katki, r: 8 + 22 * Math.sqrt(k.hacim_milyar_tl / maxH) })),
      backgroundColor: ks.map((k) => CEYREK_RENK[k.ceyrek] + 'cc'), borderColor: '#fff', borderWidth: 2 }] },
    options: {
      layout: { padding: { top: 26, right: 20 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v, i) => kisa(ks[i].ad) },
        tooltip: { callbacks: { label: (c) => { const k = ks[c.dataIndex]; return [`${k.ad} (${k.ceyrek})`, `Büyüme: %${fmt(k.buyume_orani)}`, `Net katkı: %${fmt(k.net_katki)}`, `Hacim: ${fmt(k.hacim_milyar_tl, 0)} milyar ₺`]; } } } },
      scales: { x: { title: { display: true, text: 'Yıllık büyüme (%)' }, min: 36, max: 68 }, y: { title: { display: true, text: 'Net katkı (%)' }, min: 4, max: 20 } },
    },
    plugins: [{
      id: 'ceyrekler',
      beforeDatasetsDraw(c) {
        const { ctx, chartArea: a, scales: { x, y } } = c;
        const ex = x.getPixelForValue(d.esik.buyume), ey = y.getPixelForValue(d.esik.net_katki);
        ctx.save();
        ctx.fillStyle = 'rgba(242,122,26,.06)'; ctx.fillRect(ex, a.top, a.right - ex, ey - a.top);
        ctx.strokeStyle = '#c3c7d3'; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(ex, a.top); ctx.lineTo(ex, a.bottom); ctx.moveTo(a.left, ey); ctx.lineTo(a.right, ey); ctx.stroke();
        ctx.setLineDash([]); ctx.font = `700 11px ${Chart.defaults.font.family}`; ctx.fillStyle = '#8b90a3';
        ctx.textAlign = 'right'; ctx.fillText('YILDIZ: büyüt', a.right - 6, a.top + 14); ctx.fillText('BÜYÜYEN: yatırım yap', a.right - 6, a.bottom - 8);
        ctx.textAlign = 'left'; ctx.fillText('NAKİT: koru', a.left + 6, a.top + 14); ctx.fillText('İZLE', a.left + 6, a.bottom - 8);
        ctx.restore();
      },
    }],
  });
  const stok = [...ks].sort((a, b) => b.stok_degisim - a.stok_degisim);
  grafik('gStok', {
    type: 'bar',
    data: { labels: stok.map((k) => kisa(k.ad)), datasets: [{ data: stok.map((k) => k.stok_degisim), backgroundColor: stok.map((k) => KARAR_RENK[k.stok]), ...cubuk, borderSkipped: false, maxBarThickness: 20 }] },
    options: {
      indexAxis: 'y', layout: { padding: { right: 50, left: 10 } },
      plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v, i) => `${v > 0 ? '+' : ''}${fmt(v)} ${stok[i].stok}` },
        tooltip: { callbacks: { label: (c) => `Talep payı değişimi: ${fmt(c.raw)}% → ${stok[c.dataIndex].stok}` } } },
      scales: { x: { min: -10, max: 10, ticks: { stepSize: 5, callback: (v) => (v > 0 ? '+' : '') + v } }, y: { grid: { display: false } } },
    },
  });
  tabloCiz('#kategoriTablo', [
    { ad: '#', f: (k) => ks.indexOf(k) + 1 },
    { ad: 'Kategori', f: (k) => `<b>${kacis(k.ad)}</b>${k.veri_turu === 'tahmin' ? '<span class="t-rozet" title="Hacim tahmini">t</span>' : ''}` },
    { ad: 'Matris', f: (k) => `<span class="etiket-k" style="background:${CEYREK_RENK[k.ceyrek]}22;color:${R.metin}">${k.ceyrek}</span>` },
    { ad: 'Hacim (mlr ₺)', s: 1, f: (k) => fmt(k.hacim_milyar_tl, 0) },
    { ad: 'Büyüme', s: 1, f: (k) => '%' + fmt(k.buyume_orani) },
    { ad: 'İade', s: 1, f: (k) => '%' + fmt(k.iade_orani) },
    { ad: 'Net katkı', s: 1, f: (k) => '%' + fmt(k.net_katki) },
    { ad: 'Skor', s: 1, f: (k) => `<b>${k.skor}</b>` },
    { ad: 'Stok', f: (k) => kararEtiketi(k.stok) },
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
