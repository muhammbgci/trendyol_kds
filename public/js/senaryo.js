/* =====================================================================
 * Trendyol KDS - Senaryo barı (6 ay / 12 ay "ne olur?" analizi)
 * Her ekrana eklenen panel: yönetici varsayımları değiştirir, sonuçlar
 * Kötümser / Baz / İyimser piyasa senaryolarında 6. ve 12. ay sonu için
 * gösterilir. Panel bir seçeneği önermez veya "en iyi" değeri işaretlemez.
 * app.js'teki yardımcıları ($, fmt, api, grafik, R, cubuk, kacis) kullanır.
 * ===================================================================== */

const PIYASA_RENK = { kotumser: '#8b90a3', baz: '#f27a1a', iyimser: '#257de0' };
const alfa = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');
let senaryoTanim = null;
const tanimAl = async () => senaryoTanim || (senaryoTanim = await api('/senaryo/tanim'));
async function apiGonder(yol, govde, yontem = 'POST') {
  const r = await fetch('/api' + yol, { method: yontem, headers: { 'Content-Type': 'application/json' }, body: govde ? JSON.stringify(govde) : undefined });
  if (r.status === 401) { location.href = '/giris'; throw new Error('Oturum yok'); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.hata || 'Hata');
  return j;
}

// Göstergeyi birimine göre yazar
function mFmt(m, v, isaret = false) {
  if (v == null) return '–';
  const s = fmt(v, m.ondalik);
  const on = isaret && v > 0 ? '+' : '';
  if (m.birim === '%') return `${on}%${s}`;
  if (m.birim === '×') return `${on}${s}×`;
  return `${on}${s}${m.birim ? ' ' + m.birim : ''}`;
}
const pFmt = (d, v) => (d.birim === '%' ? `%${fmt(v, d.adim < 1 ? 1 : 0)}` : `${fmt(v, d.adim < 1 ? 1 : 0)}${d.birim ? ' ' + d.birim : ''}`);

// Aylık grafiklerde 6. ayın sonunu gösteren kesikli çizgi
const ufukCizgisi = {
  id: 'ufukCizgisi',
  afterDatasetsDraw(c, _, o) {
    if (!o || !o.goster) return;
    const { ctx, chartArea: a, scales: { x } } = c;
    const px = (x.getPixelForValue(5) + x.getPixelForValue(6)) / 2;
    ctx.save(); ctx.strokeStyle = '#141a33'; ctx.globalAlpha = 0.5; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke();
    ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.font = `600 11px ${Chart.defaults.font.family}`; ctx.fillStyle = '#5f6478';
    ctx.textAlign = 'right'; ctx.fillText('← 6 ay', px - 6, a.top + 12); ctx.textAlign = 'left'; ctx.fillText('12 ay →', px + 6, a.top + 12);
    ctx.restore();
  },
};
Chart.register(ufukCizgisi);

// Grafik yeniden çizilmeden güncellenir (kaydırıcı sürüklerken titremesin)
function grafikGuncelle(id, config) {
  const g = grafikler[id];
  if (g && g.config.type === config.type) {
    g.data.labels = config.data.labels;
    if (g.data.datasets.length === config.data.datasets.length) config.data.datasets.forEach((ds, i) => Object.assign(g.data.datasets[i], ds));
    else g.data.datasets = config.data.datasets;
    g.options = config.options; g.update('none');
    return g;
  }
  return grafik(id, config);
}

// ---------------------------------------------------------------------
// Ekrana özel aylık ve ek grafikler
// ---------------------------------------------------------------------
const etiketler = (r) => r.sonuclar.baz.aylik.map((x) => x.etiket);
const cizgi = (ad, veri, renk, ek = {}) => ({ type: 'line', label: ad, data: veri, borderColor: renk, backgroundColor: renk, pointRadius: 2, borderWidth: 2.5, tension: 0.3, ...ek });
const OZEL = {
  GENEL: {
    aylikBaslik: 'Aylık e-ticaret hacmi', aylikAlt: 'Milyar ₺ · üç piyasa senaryosu · sezon etkisi BKM ve ETBİS aylık verisinden',
    aylik: (r) => ({
      type: 'line',
      data: { labels: etiketler(r), datasets: (senaryoTanim.piyasalar).map((ps) => cizgi(ps.ad, r.sonuclar[ps.kod].aylik.map((x) => x.hacim), PIYASA_RENK[ps.kod])) },
      options: { plugins: { ufukCizgisi: { goster: true }, legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 0)} milyar ₺` } } },
        scales: { y: { ticks: { callback: (v) => fmt(v, 0) } }, x: { grid: { display: false } } } },
    }),
  },
  S1: {
    aylikBaslik: 'Aylık reklam kaynaklı ek satış', aylikAlt: 'Milyar ₺ · seçili piyasa senaryosu · Anadolu reklamının etkisi daha geç oturur',
    aylik: (r, pk) => ({
      type: 'bar',
      data: { labels: etiketler(r), datasets: [
        { label: 'Büyükşehirler', data: r.sonuclar[pk].aylik.map((x) => x.buyuksehir_ek), backgroundColor: R.mavi, ...cubuk, stack: 'a' },
        { label: 'Anadolu (78 il)', data: r.sonuclar[pk].aylik.map((x) => x.anadolu_ek), backgroundColor: R.tur, ...cubuk, stack: 'a' },
      ] },
      options: { plugins: { ufukCizgisi: { goster: true }, legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 2)} milyar ₺` } } },
        scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: (v) => fmt(v, 1) } } } },
    }),
    ekBaslik: "Bütçenin Anadolu payına göre ek satış", ekAlt: 'Aynı aylık bütçeyle, Anadolu payı %0-%100 · kesikli çizgi: seçtiğiniz pay',
    ek: (r, pk, p) => ({
      type: 'line',
      data: { labels: r.sonuclar[pk].ek.duyarlilik.map((x) => '%' + x.anadolu_payi), datasets: [
        cizgi('6 ay', r.sonuclar[pk].ek.duyarlilik.map((x) => x.ek6), R.griKoyu),
        cizgi('12 ay', r.sonuclar[pk].ek.duyarlilik.map((x) => x.ek12), R.tur),
      ] },
      options: { plugins: { legend: { position: 'top', align: 'start' }, secimCizgisi: { x: p.anadolu_payi / 10 },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 1)} milyar ₺ ek satış` } } },
        scales: { x: { title: { display: true, text: "Bütçenin Anadolu'ya ayrılan payı" }, grid: { display: false } }, y: { title: { display: true, text: 'Ek satış (milyar ₺)' }, ticks: { callback: (v) => fmt(v, 0) } } } },
    }),
  },
  S2: {
    aylikBaslik: 'Aylık etki', aylikAlt: 'Milyar ₺ · çubuklar: ek satış ve platformun indirim maliyeti · çizgi: platforma net etki',
    aylik: (r, pk) => {
      const a = r.sonuclar[pk].aylik;
      return {
        type: 'bar',
        data: { labels: a.map((x) => x.etiket), datasets: [
          cizgi('Net etki', a.map((x) => x.net), R.metin, { pointRadius: 3, order: 0 }),
          { label: 'Kampanya ek satışı', data: a.map((x) => x.kampanya_ek), backgroundColor: R.tur, ...cubuk, stack: 'a', order: 1 },
          { label: 'BNPL ek satışı', data: a.map((x) => x.bnpl_ek), backgroundColor: R.yesil, ...cubuk, stack: 'a', order: 1 },
          { label: 'İndirim maliyeti', data: a.map((x) => -x.maliyet), backgroundColor: R.mavi, ...cubuk, stack: 'a', order: 1 },
        ] },
        options: { plugins: { ufukCizgisi: { goster: true }, legend: { position: 'top', align: 'start' },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 2)} milyar ₺`, afterBody: (c) => { const x = a[c[0].dataIndex]; return x.donemler.length ? `Dönem: ${x.donemler.join(', ')} (ayın %${fmt(x.kapsama, 0)}'i)` : 'Kampanya dönemi yok'; } } } },
          scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: (v) => fmt(v, 1) } } } },
      };
    },
  },
  S3: {
    aylikBaslik: 'Aylık teslim süresi', aylikAlt: 'Saat · yatırımlı ve yatırımsız · yatırımlar 12 ayda eşit hızla devreye girer',
    aylik: (r, pk) => {
      const a = r.sonuclar[pk].aylik;
      return {
        type: 'line',
        data: { labels: a.map((x) => x.etiket), datasets: [
          cizgi('Türkiye · yatırımlı', a.map((x) => x.teslim), R.tur),
          cizgi('Türkiye · yatırımsız', a.map((x) => x.teslim_yatirimsiz), R.tur, { borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 }),
          cizgi('Yavaş iller · yatırımlı', a.map((x) => x.yavas), R.mavi),
          cizgi('Yavaş iller · yatırımsız', a.map((x) => x.yavas_yatirimsiz), R.mavi, { borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 }),
        ] },
        options: { plugins: { ufukCizgisi: { goster: true }, legend: { position: 'top', align: 'start', labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 1)} sa` } } },
          scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => v + ' sa' } } } },
      };
    },
    ekBaslik: 'Bölgelere göre teslim süresi: bugün, 6 ay, 12 ay', ekAlt: 'Saat · seçili piyasa senaryosu, yatırımlar dahil',
    ek: (r, pk) => {
      const b = r.sonuclar[pk].ek.bolgeler;
      return {
        type: 'bar',
        data: { labels: b.map((x) => x.bolge), datasets: [
          { label: 'Bugün', data: b.map((x) => x.bugun), backgroundColor: R.gri, ...cubuk, maxBarThickness: 12 },
          { label: '6 ay sonra', data: b.map((x) => x.ay6), backgroundColor: R.turAcik, ...cubuk, maxBarThickness: 12 },
          { label: '12 ay sonra', data: b.map((x) => x.ay12), backgroundColor: R.tur, ...cubuk, maxBarThickness: 12 },
        ] },
        options: { indexAxis: 'y', plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 1)} sa` } } },
          scales: { x: { min: 30, ticks: { callback: (v) => v + ' sa' } }, y: { grid: { display: false } } } },
      };
    },
  },
  S4: {
    aylikBaslik: 'Aylık net komisyon etkisi', aylikAlt: 'Milyon ₺ · çubuk: o ayın etkisi · çizgi: birikimli etki (sıfırın üstüne geçtiği ay geri dönüş ayıdır)',
    aylik: (r, pk) => {
      const a = r.sonuclar[pk].aylik;
      return {
        type: 'bar',
        data: { labels: a.map((x) => x.etiket), datasets: [
          cizgi('Birikimli', a.map((x) => x.kumulatif), R.metin, { pointRadius: 3, order: 0 }),
          { label: 'Aylık', data: a.map((x) => x.net), backgroundColor: a.map((x) => (x.net >= 0 ? R.tur : R.mavi)), ...cubuk, borderSkipped: false, order: 1 },
        ] },
        options: { plugins: { ufukCizgisi: { goster: true }, legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 0)} milyon ₺` } } },
          scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => fmt(v, 0) } } } },
      };
    },
    altBilgi: (r, pk) => {
      const e = r.sonuclar[pk].ek;
      return `Hedef iller (${e.hedef_iller.length}): ${e.hedef_iller.map((i) => `${kacis(i.ad)} <small>${fmt(i.oran)}×</small>`).join(', ') || 'yok, eşiği düşürün'} · hedef illerde bugün ${fmt(e.mevcut_satici, 0)} satıcı (%${fmt(e.bugun_pay)})`;
    },
  },
  S5: {
    aylikBaslik: 'Kategorinin aylık talebi', aylikAlt: 'Milyar ₺ · üç piyasa senaryosu · sezon katsayılarıyla',
    aylik: (r) => ({
      type: 'line',
      data: { labels: etiketler(r), datasets: senaryoTanim.piyasalar.map((ps) => cizgi(ps.ad, r.sonuclar[ps.kod].aylik.map((x) => x.hacim), PIYASA_RENK[ps.kod])) },
      options: { plugins: { ufukCizgisi: { goster: true }, legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 1)} milyar ₺` } } },
        scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => fmt(v, 0) } } } },
    }),
    ekBaslik: 'Kategorilerin platforma net katkısı: 6 ay ve 12 ay', ekAlt: 'Milyar ₺ · seçili piyasa senaryosu · koyu renk: incelenen kategori',
    ek: (r, pk) => {
      const k = [...r.sonuclar[pk].ek.kategoriler].sort((a, b) => b.katki12 - a.katki12);
      return {
        type: 'bar',
        data: { labels: k.map((x) => kisa(x.ad)), datasets: [
          { label: '6 ay', data: k.map((x) => x.katki6), backgroundColor: k.map((x) => (x.secili ? R.griKoyu : R.gri)), ...cubuk, maxBarThickness: 14 },
          { label: '12 ay', data: k.map((x) => x.katki12), backgroundColor: k.map((x) => (x.secili ? R.tur : R.turAcik)), ...cubuk, maxBarThickness: 14 },
        ] },
        options: { indexAxis: 'y', layout: { padding: { right: 40 } },
          plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, yalnizca: 1, metin: (v) => fmt(v, 1) },
            tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 2)} milyar ₺`, afterBody: (c) => { const x = k[c[0].dataIndex]; return `Zirve ay: ${x.zirve12.ay} (ortalamanın ${fmt(x.zirve12.katsayi, 2)} katı)`; } } } },
          scales: { x: { ticks: { callback: (v) => fmt(v, 0) } }, y: { grid: { display: false } } } },
      };
    },
  },
};

// Duyarlılık grafiğinde seçilen değeri gösteren dikey çizgi
Chart.register({
  id: 'secimCizgisi',
  afterDatasetsDraw(c, _, o) {
    if (!o || o.x == null) return;
    const { ctx, chartArea: a, scales: { x } } = c; const px = x.getPixelForValue(o.x);
    ctx.save(); ctx.strokeStyle = R.metin; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke(); ctx.restore();
  },
});

// ---------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------
const paneller = {};

async function senaryoPaneli(hedef, soru) {
  const t = await tanimAl();
  const kutu = document.querySelector(hedef);
  const tanimlar = t.parametreler.filter((d) => d.soru === soru);
  const ortak = t.parametreler.filter((d) => d.soru === 'ORTAK');
  const varsayilan = Object.fromEntries([...tanimlar, ...ortak].map((d) => [d.anahtar, Number(d.varsayilan)]));
  const metrikler = t.metrikler[soru];
  const durum = { soru, p: { ...varsayilan }, piyasa: 'baz', metrik: metrikler[0].anahtar, sonuc: null };
  const id = (x) => `snr${soru}_${x}`;
  const oz = OZEL[soru];
  const kayitli = soru !== 'GENEL';

  const kontrol = (d) => d.tip === 'kategori'
    ? `<label class="snr-param"><span>${kacis(d.ad)}</span>
        <select data-p="${d.anahtar}">${t.kategoriler.map((k) => `<option value="${k.id}">${kacis(k.ad)}</option>`).join('')}</select>
        <small>${kacis(d.aciklama || '')}</small></label>`
    : `<label class="snr-param"><span>${kacis(d.ad)}<b data-deger="${d.anahtar}"></b></span>
        <input type="range" data-p="${d.anahtar}" min="${d.min_deger}" max="${d.max_deger}" step="${d.adim}">
        <span class="uc"><i>${pFmt(d, Number(d.min_deger))}</i><i>${pFmt(d, Number(d.max_deger))}</i></span>
        <small>${kacis(d.aciklama || '')}</small></label>`;

  kutu.innerHTML = `
  <div class="kart senaryo-kart">
    <div class="snr-ust">
      <div>
        <div class="snr-baslik"><span class="snr-rozet">Senaryo barı</span><h3>6 ay / 12 ay senaryo analizi</h3></div>
        <p class="kart-alt" id="${id('donem')}"></p>
      </div>
      <div class="snr-piyasa">
        <span>Piyasa senaryosu</span>
        <div class="secici" id="${id('piyasa')}">${t.piyasalar.map((ps) => `<button data-pk="${ps.kod}" class="${ps.kod === 'baz' ? 'aktif' : ''}" title="${kacis(ps.aciklama)}"><i style="background:${PIYASA_RENK[ps.kod]}"></i>${kacis(ps.ad)}</button>`).join('')}</div>
      </div>
    </div>
    <div class="snr-govde">
      <div class="snr-kontrol">
        ${tanimlar.length ? `<div class="snr-grup">Yönetici varsayımları</div>${tanimlar.map(kontrol).join('')}` : ''}
        <div class="snr-grup">Piyasa varsayımı</div>
        ${ortak.map(kontrol).join('')}
        <div class="snr-piyasa-not" id="${id('psNot')}"></div>
        <div class="snr-butonlar">
          <button class="btn ikincil kucuk" id="${id('sifirla')}">Varsayılan değerler</button>
          ${kayitli ? `<button class="btn kucuk" id="${id('kaydetAc')}">Senaryoyu kaydet</button>` : ''}
        </div>
        ${kayitli ? `<form class="snr-kaydet" id="${id('kaydetForm')}" hidden>
          <input id="${id('ad')}" maxlength="80" placeholder="Senaryo adı (ör. Anadolu %60)" required>
          <div><button class="btn kucuk" type="submit">Kaydet</button><button class="btn ikincil kucuk" type="button" id="${id('vazgec')}">Vazgeç</button></div>
        </form>` : ''}
      </div>
      <div class="snr-sonuc">
        <div class="snr-metrikler" id="${id('metrik')}"></div>
        <div class="izgara k2">
          <div><h4 id="${id('barBaslik')}"></h4><p class="kart-alt">6. ve 12. ay sonunda üç piyasa senaryosu · bir göstergeye tıklayarak değiştirin</p><div class="grafik-kutu"><canvas id="${id('bar')}"></canvas></div></div>
          <div><h4>${oz.aylikBaslik}</h4><p class="kart-alt">${oz.aylikAlt}</p><div class="grafik-kutu"><canvas id="${id('aylik')}"></canvas></div></div>
        </div>
        ${oz.ek ? `<div class="snr-ek"><h4>${oz.ekBaslik}</h4><p class="kart-alt">${oz.ekAlt}</p><div class="grafik-kutu"><canvas id="${id('ek')}"></canvas></div></div>` : ''}
        ${oz.altBilgi ? `<div class="snr-alt-bilgi" id="${id('altBilgi')}"></div>` : ''}
        <p class="snr-uyari">Sonuçlar, model varsayımlarına (<a href="#" data-varsayim="${soru}">varsayımları gör</a>) dayanan tahminlerdir. Panel bir seçeneği önermez; kararı yönetici verir.</p>
      </div>
    </div>
    ${kayitli ? `<div class="snr-kayitli"><div class="kart-ust"><h4>Kayıtlı senaryolar</h4><button class="btn ikincil kucuk" data-git-senaryo="${soru}">Tümünü karşılaştır →</button></div><div class="tablo-kap"><table id="${id('tablo')}"></table></div></div>` : ''}
  </div>`;

  const girdiler = kutu.querySelectorAll('[data-p]');
  function girdileriYaz() {
    girdiler.forEach((g) => { g.value = durum.p[g.dataset.p]; });
    degerleriYaz();
  }
  function degerleriYaz() {
    [...tanimlar, ...ortak].forEach((d) => { const b = kutu.querySelector(`[data-deger="${d.anahtar}"]`); if (b) b.textContent = pFmt(d, durum.p[d.anahtar]); });
  }

  function ciz() {
    const r = durum.sonuc, pk = durum.piyasa;
    if (!r) return;
    $('#' + id('donem')).textContent = `Dönem: ${r.donem.bas} – ${r.donem.son} · 6 ay = ${r.donem.alti} sonu, 12 ay = ${r.donem.son} sonu`;
    const ps = t.piyasalar.find((x) => x.kod === pk);
    $('#' + id('psNot')).innerHTML = `<b>${kacis(ps.ad)}:</b> ${kacis(ps.aciklama)}`;
    // Gösterge kartları: seçili piyasa senaryosunda 6 ay ve 12 ay + kötümser-iyimser aralığı
    $('#' + id('metrik')).innerHTML = metrikler.map((m) => {
      const v = r.sonuclar[pk].metrikler[m.anahtar], k = r.sonuclar.kotumser.metrikler[m.anahtar], i = r.sonuclar.iyimser.metrikler[m.anahtar];
      const isaretli = ['net_etki', 'net_komisyon', 'teslim_kazanci', 'pay_degisim'].includes(m.anahtar);
      const [alt, ust] = [Math.min(k[1], i[1]), Math.max(k[1], i[1])];
      return `<button class="snr-metrik ${m.anahtar === durum.metrik ? 'secili' : ''}" data-m="${m.anahtar}">
        <span class="ad">${kacis(m.ad)}</span>
        <span class="iki"><span><small>6 ay</small><b>${mFmt(m, v[0], isaretli)}</b></span><span><small>12 ay</small><b>${mFmt(m, v[1], isaretli)}</b></span></span>
        <span class="aralik">12 ay aralığı: ${mFmt(m, alt, isaretli)} … ${mFmt(m, ust, isaretli)}</span>
      </button>`;
    }).join('');
    kutu.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { durum.metrik = b.dataset.m; ciz(); }));

    // 6 ay / 12 ay çubuk grafiği
    const m = metrikler.find((x) => x.anahtar === durum.metrik);
    $('#' + id('barBaslik')).textContent = m.ad;
    const sifirsiz = ['tr_teslim', 'yavas_teslim', 'kargo_endeksi', 'anadolu_payi_son', 'hedef_satici_payi'].includes(m.anahtar);
    grafikGuncelle(id('bar'), {
      type: 'bar',
      data: { labels: [`6 ay · ${r.donem.alti}`, `12 ay · ${r.donem.son}`], datasets: t.piyasalar.map((p) => ({
        label: p.ad, data: r.sonuclar[p.kod].metrikler[m.anahtar], ...cubuk, borderSkipped: false, maxBarThickness: 46,
        backgroundColor: p.kod === pk ? PIYASA_RENK[p.kod] : alfa(PIYASA_RENK[p.kod], 0.35) })) },
      options: { layout: { padding: { top: 22 } },
        plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, metin: (v) => mFmt(m, v).replace(' ' + m.birim, '') },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw)}` } } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: !sifirsiz,
          ticks: { callback: (v) => fmt(v, sifirsiz || (Math.abs(v) < 10 && m.ondalik) ? Math.min(m.ondalik, 1) : 0) } } } },
    });
    grafikGuncelle(id('aylik'), oz.aylik(r, pk, durum.p));
    if (oz.ek) grafikGuncelle(id('ek'), oz.ek(r, pk, durum.p));
    if (oz.altBilgi) $('#' + id('altBilgi')).innerHTML = oz.altBilgi(r, pk);
  }

  let bekleyen = null, sira = 0;
  async function hesapla() {
    const benim = ++sira;
    const r = await apiGonder('/senaryo/hesapla', { soru, parametreler: durum.p });
    if (benim !== sira) return; // daha yeni bir istek var
    durum.sonuc = r; durum.p = { ...r.parametreler };
    ciz();
  }
  const gecikmeli = () => { clearTimeout(bekleyen); bekleyen = setTimeout(() => hesapla().catch((e) => bildir(e.message)), 180); };

  girdiler.forEach((g) => g.addEventListener('input', () => { durum.p[g.dataset.p] = Number(g.value); degerleriYaz(); gecikmeli(); }));
  kutu.querySelectorAll('[data-pk]').forEach((b) => b.addEventListener('click', () => {
    durum.piyasa = b.dataset.pk;
    kutu.querySelectorAll('[data-pk]').forEach((x) => x.classList.toggle('aktif', x === b));
    ciz();
  }));
  $('#' + id('sifirla')).addEventListener('click', () => { durum.p = { ...varsayilan }; girdileriYaz(); hesapla(); });
  kutu.querySelector('[data-varsayim]').addEventListener('click', (e) => { e.preventDefault(); varsayimlariGoster(soru); });

  // ---- Kayıtlı senaryolar ----
  async function listele() {
    if (!kayitli) return;
    const liste = await api('/senaryolar?soru=' + soru);
    const ana = metrikler.slice(0, 2);
    tabloCiz('#' + id('tablo'), [
      { ad: 'Senaryo', f: (s) => `<b class="snr-ad">${kacis(s.ad)}</b>${s.aciklama ? `<br><small>${kacis(s.aciklama)}</small>` : ''}` },
      { ad: 'Piyasa', f: (s) => `<span class="snr-nokta" style="background:${PIYASA_RENK[s.piyasa_kodu]}"></span>${kacis(s.piyasa_adi)}` },
      { ad: 'Varsayımlar', f: (s) => `<small class="snr-ozet">${parametreOzeti(soru, s.parametreler)}</small>` },
      ...ana.map((m) => ({ ad: m.ad.replace(/\s*\(.*\)/, ''), s: 1, f: (s) => `<span class="iki-deger"><small>6 ay</small> ${mFmt(m, s.sonuc[m.anahtar][0])}<br><small>12 ay</small> <b>${mFmt(m, s.sonuc[m.anahtar][1])}</b></span>` })),
      { ad: 'Kaydeden', f: (s) => `<small class="snr-kim">${kacis(s.olusturan)}<br>${kacis(s.tarih)}</small>` },
      { ad: '', f: (s) => `<span class="snr-islem"><button class="btn ikincil kucuk" data-yukle="${s.id}">Yükle</button>${s.silinebilir ? `<button class="btn ikincil kucuk sil" data-sil="${s.id}" title="Sil">✕</button>` : ''}</span>` },
    ], liste);
    if (!liste.length) $('#' + id('tablo')).innerHTML = '<tbody><tr><td class="bos-satir">Henüz kayıtlı senaryo yok. Varsayımları değiştirip “Senaryoyu kaydet” ile ekleyin.</td></tr></tbody>';
    kutu.querySelectorAll('[data-yukle]').forEach((b) => b.addEventListener('click', () => {
      const s = liste.find((x) => x.id === Number(b.dataset.yukle));
      durum.p = { ...varsayilan, ...s.parametreler }; durum.piyasa = s.piyasa_kodu;
      kutu.querySelectorAll('[data-pk]').forEach((x) => x.classList.toggle('aktif', x.dataset.pk === s.piyasa_kodu));
      girdileriYaz(); hesapla(); kutu.scrollIntoView({ behavior: 'smooth', block: 'start' });
      bildir(`“${s.ad}” yüklendi`);
    }));
    kutu.querySelectorAll('[data-sil]').forEach((b) => b.addEventListener('click', async () => {
      const s = liste.find((x) => x.id === Number(b.dataset.sil));
      if (b.dataset.onay !== '1') { b.dataset.onay = '1'; b.textContent = 'Sil?'; setTimeout(() => { b.dataset.onay = ''; b.textContent = '✕'; }, 3000); return; }
      await apiGonder('/senaryolar/' + s.id, null, 'DELETE'); bildir('Senaryo silindi'); listele(); karsilastirmaYenile();
    }));
  }
  if (kayitli) {
    const form = $('#' + id('kaydetForm'));
    $('#' + id('kaydetAc')).addEventListener('click', () => { form.hidden = false; $('#' + id('ad')).focus(); });
    $('#' + id('vazgec')).addEventListener('click', () => { form.hidden = true; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiGonder('/senaryolar', { soru, ad: $('#' + id('ad')).value, piyasa_kodu: durum.piyasa, parametreler: durum.p });
        form.hidden = true; $('#' + id('ad')).value = ''; bildir('Senaryo kaydedildi'); listele(); karsilastirmaYenile();
      } catch (er) { bildir(er.message); }
    });
    kutu.querySelector('[data-git-senaryo]').addEventListener('click', () => { karsilastirmaSoru = soru; bolumAc('senaryolar'); karsilastirmaYenile(); });
  }

  girdileriYaz();
  await hesapla();
  await listele();
  paneller[soru] = { listele };
}

// Parametre değerlerinin kısa özeti (tablolar için)
function parametreOzeti(soru, p) {
  const t = senaryoTanim;
  return t.parametreler.filter((d) => d.soru === soru || d.soru === 'ORTAK').map((d) => {
    if (d.tip === 'kategori') return `<b>${kacis(kisa(t.kategoriler.find((k) => k.id === p[d.anahtar])?.ad || '–'))}</b>`;
    if (d.soru === 'ORTAK') return `TÜFE <b>${pFmt(d, p[d.anahtar])}</b>`;
    return `${kacis(d.ad.replace(/\s*\(.*\)/, ''))}: <b>${pFmt(d, p[d.anahtar])}</b>`;
  }).join('<br>');
}

// Model varsayımları penceresi
function varsayimlariGoster(soru) {
  const t = senaryoTanim;
  const v = t.varsayimlar.filter((x) => x.soru === soru || x.soru === 'ORTAK');
  $('#varsayimBaslik').textContent = soru === 'GENEL' ? 'Model varsayımları · Pazar projeksiyonu' : `Model varsayımları · ${soru}`;
  $('#varsayimIcerik').innerHTML = `
    <h4>Piyasa senaryoları</h4>
    <div class="tablo-kap"><table><thead><tr><th>Senaryo</th><th class="s">Reel büyüme</th><th class="s">Talep tepkisi</th><th class="s">Lojistik iyileşme</th><th class="s">Satıcı katılımı</th><th class="s">Teşvike tepki</th></tr></thead>
    <tbody>${t.piyasalar.map((p) => `<tr><td><span class="snr-nokta" style="background:${PIYASA_RENK[p.kod]}"></span><b>${kacis(p.ad)}</b><br><small>${kacis(p.aciklama)}</small></td><td class="s">%${fmt(p.reel_buyume)}</td><td class="s">×${fmt(p.talep_carpani, 2)}</td><td class="s">%${fmt(p.lojistik_iyilesme)}/yıl</td><td class="s">%${fmt(p.satici_buyume)}/yıl</td><td class="s">×${fmt(p.satici_esneklik, 2)}</td></tr>`).join('')}</tbody></table></div>
    <h4>Model sabitleri <small>(tablo: model_varsayimlari · tümü tahmin)</small></h4>
    <div class="tablo-kap"><table><thead><tr><th>Varsayım</th><th class="s">Değer</th></tr></thead>
    <tbody>${v.map((x) => `<tr><td>${kacis(x.aciklama)}</td><td class="s"><b>${fmt(x.deger, Number(x.deger) % 1 ? 1 : 0)}</b> ${kacis(x.birim)}</td></tr>`).join('')}</tbody></table></div>`;
  $('#varsayimModal').classList.add('acik');
}

// =====================================================================
// SENARYO KARŞILAŞTIRMA EKRANI
// =====================================================================
let karsilastirmaSoru = 'S1', karsilastirmaMetrik = {};
const SORU_AD = { S1: 'Reklam Bütçesi', S2: 'Kampanya & Ödeme', S3: 'Lojistik & Gel-Al', S4: 'Satıcı & Komisyon', S5: 'Kategori & Stok' };
const SORU_SAYFA = { S1: 'butce', S2: 'kampanya', S3: 'lojistik', S4: 'satici', S5: 'kategori' };

async function karsilastirmaYukle() {
  await tanimAl();
  $('#karsSoru').innerHTML = Object.entries(SORU_AD).map(([s, ad]) => `<button data-ks="${s}" class="${s === karsilastirmaSoru ? 'aktif' : ''}">${s} · ${ad}</button>`).join('');
  document.querySelectorAll('[data-ks]').forEach((b) => b.addEventListener('click', () => { karsilastirmaSoru = b.dataset.ks; karsilastirmaYenile(); }));
  await karsilastirmaYenile();
}
async function karsilastirmaYenile() {
  if (!yuklendi.senaryolar || !senaryoTanim) return;
  const soru = karsilastirmaSoru;
  document.querySelectorAll('[data-ks]').forEach((b) => b.classList.toggle('aktif', b.dataset.ks === soru));
  const [liste, tumu] = await Promise.all([api('/senaryolar?soru=' + soru), api('/senaryolar')]);
  const metrikler = senaryoTanim.metrikler[soru];
  const mk = karsilastirmaMetrik[soru] || metrikler[0].anahtar;
  const m = metrikler.find((x) => x.anahtar === mk);
  kpiCiz('#karsKpi', [
    { etiket: 'Kayıtlı senaryo (tüm sorular)', deger: tumu.length, birim: 'senaryo', not: Object.keys(SORU_AD).map((s) => `${s}: ${tumu.filter((x) => x.soru === s).length}`).join(' · '), vurgu: true },
    { etiket: `${soru} için kayıtlı senaryo`, deger: liste.length, birim: 'senaryo', not: SORU_AD[soru] },
    { etiket: 'Karşılaştırılan gösterge', deger: m.ad, metin: true, not: 'Her senaryo kendi piyasa senaryosuyla hesaplanır' },
  ]);
  $('#karsMetrik').innerHTML = metrikler.map((x) => `<button data-km="${x.anahtar}" class="${x.anahtar === mk ? 'aktif' : ''}">${kacis(x.ad)}</button>`).join('');
  document.querySelectorAll('[data-km]').forEach((b) => b.addEventListener('click', () => { karsilastirmaMetrik[soru] = b.dataset.km; karsilastirmaYenile(); }));
  $('#karsGrafikBaslik').textContent = `${m.ad} · 6 ay ve 12 ay`;
  grafik('gKars', {
    type: 'bar',
    data: { labels: liste.map((s) => s.ad.length > 28 ? s.ad.slice(0, 27) + '…' : s.ad), datasets: [
      { label: '6 ay', data: liste.map((s) => s.sonuc[mk][0]), backgroundColor: R.gri, ...cubuk, maxBarThickness: 16 },
      { label: '12 ay', data: liste.map((s) => s.sonuc[mk][1]), backgroundColor: R.tur, ...cubuk, maxBarThickness: 16 },
    ] },
    options: { indexAxis: 'y', layout: { padding: { right: 70 } },
      plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, metin: (v) => mFmt(m, v) },
        tooltip: { callbacks: { title: (c) => liste[c[0].dataIndex].ad, label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw)}`,
          afterBody: (c) => { const s = liste[c[0].dataIndex]; return `Piyasa: ${s.piyasa_adi} · 12 ay aralığı ${mFmt(m, s.aralik.kotumser[mk][1])} … ${mFmt(m, s.aralik.iyimser[mk][1])}`; } } } },
      scales: { y: { grid: { display: false } }, x: { ticks: { callback: (v) => fmt(v, 0) } } } },
  });
  tabloCiz('#karsTablo', [
    { ad: 'Senaryo', f: (s) => `<b class="snr-ad">${kacis(s.ad)}</b><br><small>${kacis(s.olusturan)} · ${kacis(s.tarih)}</small>` },
    { ad: 'Piyasa', f: (s) => `<span class="snr-nokta" style="background:${PIYASA_RENK[s.piyasa_kodu]}"></span>${kacis(s.piyasa_adi)}` },
    { ad: 'Varsayımlar', f: (s) => `<small class="snr-ozet">${parametreOzeti(soru, s.parametreler)}</small>` },
    ...metrikler.map((x) => ({ ad: x.ad, s: 1, f: (s) => `<span class="iki-deger"><small>6 ay</small> ${mFmt(x, s.sonuc[x.anahtar][0])}<br><small>12 ay</small> <b>${mFmt(x, s.sonuc[x.anahtar][1])}</b></span>` })),
  ], liste);
  if (!liste.length) $('#karsTablo').innerHTML = `<tbody><tr><td class="bos-satir">Bu soru için kayıtlı senaryo yok. <a href="#${SORU_SAYFA[soru]}" data-git="${SORU_SAYFA[soru]}">${SORU_AD[soru]}</a> ekranındaki senaryo barından ekleyebilirsiniz.</td></tr></tbody>`;
  $('#karsTablo [data-git]')?.addEventListener('click', (e) => { e.preventDefault(); bolumAc(e.target.dataset.git); });
  $('#karsGit').onclick = () => bolumAc(SORU_SAYFA[soru]);
  $('#karsGit').textContent = `${SORU_AD[soru]} ekranına git →`;
}
