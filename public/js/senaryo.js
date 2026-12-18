/* =====================================================================
 * Trendyol KDS - What-if (Ne olur?) analizi · 6 ay / 12 ay
 * Her karar ekranının ikinci yarısı: yönetici varsayımları değiştirir,
 * model önümüzdeki 12 ayı ay ay hesaplar. Ekranda:
 *   - 3 sonuç göstergesi (6 ay / 12 ay, varsayılana göre fark, piyasa aralığı)
 *   - "Ne değişti?" cümlesi (sunumda okunabilecek sade özet)
 *   - 12 aylık seyir, piyasa durumu (Kötümser/Baz/İyimser), duyarlılık ve
 *     ekrana özel ayrıntı grafiği
 *   - modelin varsayımları (şeffaflık)
 * Panel bir seçeneği önermez ve "en iyi" değeri işaretlemez; kararı yönetici verir.
 * app.js'teki yardımcıları ($, fmt, api, grafik, grafikler, R, cubuk, kacis, bildir) kullanır.
 * ===================================================================== */

let senaryoTanim = null;
const tanimAl = async () => senaryoTanim || (senaryoTanim = await api('/senaryo/tanim'));
const hesaplaApi = (soru, parametreler) => istek('/senaryo/hesapla', 'POST', { soru, parametreler });

// Değeri birimiyle yazar
function mFmt(m, v, isaret = false) {
  if (v == null) return '–';
  const s = fmt(v, m.ondalik), on = isaret && v > 0 ? '+' : '';
  if (m.birim === '%') return `${on}%${s}`;
  if (m.birim === '×') return `${on}${s}×`;
  return `${on}${s}${m.birim ? ' ' + m.birim : ''}`;
}
const pFmt = (d, v) => (d.birim === '%' ? `%${fmt(v, d.adim < 1 ? 1 : 0)}` : `${fmt(v, d.adim < 1 ? 1 : 0)}${d.birim ? ' ' + d.birim : ''}`);
const ISARETLI = ['net_etki', 'net_komisyon', 'pay_degisim'];
// Eksen etiketi: küçük değerlerde ondalık, büyüklerde tam sayı
const eksenFmt = (v) => fmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 1 ? 2 : Math.abs(v) < 100 ? 1 : 0);
const PIYASA_AD = { kotumser: 'Kötümser', baz: 'Baz', iyimser: 'İyimser' };
const PIYASA_RENK = { kotumser: '#8b90a3', baz: '#f27a1a', iyimser: '#257de0' };

// Her ekranda "Nasıl okunur?" adımları (sunumda okunabilecek sade cümleler)
const WI_ANLATIM = {
  S1: ['Aylık reklam bütçesini ve bunun ne kadarının Anadolu’ya gideceğini değiştirin.', 'Model, reklamın etkisinin Anadolu’da daha geç oturduğunu ve bütçe arttıkça getirinin azaldığını hesaba katar.', 'Ek satış, 1 ₺ reklamın getirdiği satış ve ek satışın Anadolu payı 6. ve 12. ayda nasıl değişiyor, karşılaştırın.'],
  S2: ['Kampanya indirimini, indirimin ne kadarını platformun üstleneceğini ve BNPL (alışveriş kredisi) payını değiştirin.', 'Model, takvimdeki Efsane Kasım, Ramazan, bayram ve özel günleri ay ay işler.', 'Ek satış, platformun indirim maliyeti ve ikisinin farkı olan net etki 6. ve 12. ayda nasıl değişiyor, karşılaştırın.'],
  S3: ['Açılacak Gel-Al noktası, akıllı dolap ve Express ağına eklenecek il sayısını değiştirin.', 'Model, yatırımların 12 ayda eşit hızla devreye girdiğini ve teslim süresi uzun illere öncelik verildiğini varsayar.', 'Teslim süresi, 55 saati aşan il sayısı ve kurulum yatırımı 6. ve 12. ayda nasıl değişiyor, karşılaştırın.'],
  S4: ['Hedef illerdeki komisyon indirimini, teşvik süresini ve hangi illerin hedef sayılacağını değiştirin.', 'Model, üretimine göre satıcısı eksik illerde bu açığın teşvikle her ay biraz kapandığını varsayar.', 'Gelen yeni satıcı, onların ek satışı ve komisyondan vazgeçilen gelir sonrası net etki 6. ve 12. ayda nasıl değişiyor, karşılaştırın.'],
  S5: ['İncelenecek kategoriyi seçin; büyümesinin ve iade oranının beklenenden farklı olması durumunu deneyin.', 'Model, kategorinin sezon katsayılarını ve pazar büyümesini ay ay işler.', 'Kategorinin satış hacmi, platforma net katkısı ve pazar payı 6. ve 12. ayda nasıl değişiyor, karşılaştırın.'],
};
// Hızlı denemeler: örnek değerler (öneri değildir). Diğer kaydırıcılar varsayılana döner.
const HIZLI = {
  S1: [['Anadolu payı %20', { anadolu_payi: 20 }], ['Anadolu payı %60', { anadolu_payi: 60 }], ['Bütçe 2 katı (1.600 mn ₺)', { aylik_butce: 1600 }], ['Bütçe yarıya (400 mn ₺)', { aylik_butce: 400 }]],
  S2: [['İndirim yok', { indirim_orani: 0 }], ['Derin indirim %30', { indirim_orani: 30 }], ['Platform yarısını üstlenir', { platform_katkisi: 50 }], ['BNPL payı %10', { bnpl_payi: 10 }]],
  S3: [['Yeni yatırım yok', { yeni_gelal: 0, yeni_dolap: 0, express_il: 0 }], ['3.000 Gel-Al noktası', { yeni_gelal: 3000 }], ['800 akıllı dolap', { yeni_dolap: 800 }], ['15 il Express’e', { express_il: 15 }]],
  S4: [['Teşvik yok', { komisyon_indirimi: 0 }], ['1 puan · 3 ay', { komisyon_indirimi: 1, tesvik_suresi: 3 }], ['5 puan · 12 ay', { komisyon_indirimi: 5, tesvik_suresi: 12 }], ['Yalnız oranı 2× üstü iller', { oran_esigi: 2 }]],
  S5: [['Büyüme +10 puan', { buyume_sapmasi: 10 }], ['Büyüme −10 puan', { buyume_sapmasi: -10 }], ['İade −3 puan', { iade_degisimi: -3 }], ['İade +3 puan', { iade_degisimi: 3 }]],
};
const DETAY_BASLIK = {
  S1: ['Ek satış nereden geliyor?', 'Ay ay reklam kaynaklı ek satış · mlr ₺ · gri: büyükşehirler, turuncu: Anadolu (78 il)'],
  S2: ['Ay ay ek satış, indirim maliyeti ve net etki', 'mlr ₺ · çubuklar: ek satış ve platformun indirim maliyeti · çizgi: net etki (komisyon − indirim)'],
  S3: ['Bölgelere göre teslim süresi', 'Saat · bugün, 6. ay sonu ve 12. ay sonu'],
  S4: ['Aylık yeni satıcı ve birikimli net etki', 'Çubuk: o ay teşvikle gelen satıcı · çizgi: ay ay biriken net komisyon etkisi (mn ₺)'],
  S5: ['Kategorilerin 12 aylık satış hacmi', 'mlr ₺ · turuncu: incelenen kategori · diğer kategoriler varsayılan değerleriyle'],
};

// Dikey kesikli çizgi: options.plugins.dikeyCizgi.isaretler = [[değer, metin, renk], ...] (x ekseni değeri)
Chart.register({ id: 'dikeyCizgi', afterDatasetsDraw(c, _, ayar) {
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

/**
 * What-if bölümünü bir ekrana yerleştirir.
 */
async function kararBari(hedef, soru) {
  const t = await tanimAl();
  const kutu = document.querySelector(hedef);
  const tanimlar = t.parametreler.filter((d) => d.soru === soru);
  const araliklar = tanimlar.filter((d) => d.tip === 'aralik');
  const varsayilan = Object.fromEntries(t.parametreler.filter((d) => d.soru === soru || d.soru === 'ORTAK').map((d) => [d.anahtar, Number(d.varsayilan)]));
  const metrikler = t.metrikler[soru];
  const durum = { p: { ...varsayilan }, piyasa: 'baz', metrik: metrikler[0].anahtar, duyarParam: araliklar[0].anahtar, sonuc: null, ilk: null, duyar: null };
  const id = (x) => `wi${soru}_${x}`;

  const kontrol = (d) => d.tip === 'kategori'
    ? `<label class="kb-param"><span>${kacis(d.ad)}</span>
        <select data-p="${d.anahtar}">${t.kategoriler.map((k) => `<option value="${k.id}">${kacis(k.ad)}</option>`).join('')}</select></label>`
    : `<label class="kb-param"><span>${kacis(d.ad)}<b data-deger="${d.anahtar}"></b></span>
        <input type="range" data-p="${d.anahtar}" min="${d.min_deger}" max="${d.max_deger}" step="${d.adim}">
        <small class="aralik-uc"><i>${pFmt(d, d.min_deger)}</i><i>varsayılan ${pFmt(d, d.varsayilan)}</i><i>${pFmt(d, d.max_deger)}</i></small></label>`;

  const varsayimlar = t.varsayimlar.filter((v) => v.soru === soru || v.soru === 'ORTAK');
  kutu.innerHTML = `
  <div class="wi-nasil">${WI_ANLATIM[soru].map((c, i) => `<div><span>${i + 1}</span><p>${c}</p></div>`).join('')}
    <div class="karar"><span>✓</span><p><b>Kararı yönetici verir.</b> Panel bir seçeneği önermez, sonuçları yan yana gösterir.</p></div></div>
  <div class="wi-duzen">
    <div class="kart wi-kontrol">
      <h3>Varsayımları değiştirin</h3>
      <p class="kart-alt" id="${id('donem')}"></p>
      ${tanimlar.map(kontrol).join('')}
      <div class="wi-grup"><span>Piyasa durumu</span>
        <div class="secici genis tam" id="${id('piyasa')}">${t.piyasalar.map((ps) => `<button data-piy="${ps.kod}" title="${kacis(ps.aciklama || '')}">${kacis(ps.ad)}</button>`).join('')}</div>
        <small id="${id('piyNot')}"></small></div>
      <div class="wi-grup"><span>Hızlı denemeler <i>(örnek değerler)</i></span>
        <div class="wi-hizli">${HIZLI[soru].map(([ad], i) => `<button class="btn ikincil kucuk" data-hizli="${i}">${kacis(ad)}</button>`).join('')}</div></div>
      <div class="wi-butonlar">
        <button class="btn ikincil kucuk" id="${id('sifirla')}">↺ Varsayılana dön</button>
        <button class="btn kucuk" id="${id('kaydetAc')}">Senaryo olarak kaydet</button>
      </div>
      <form class="kb-kaydet" id="${id('form')}" hidden><input id="${id('ad')}" maxlength="80" placeholder="Senaryo adı" required><button class="btn kucuk" type="submit">Kaydet</button></form>
    </div>
    <div class="wi-sag">
      <div class="izgara k3" id="${id('metrik')}"></div>
      <div class="kart wi-cumle" id="${id('cumle')}"></div>
      <div class="kart">
        <div class="kart-ust"><div><h3 id="${id('seyirBaslik')}"></h3><p class="kart-alt">Önümüzdeki 12 ay, ay ay · gri kesikli: varsayılan değerler · turuncu: sizin seçiminiz</p></div></div>
        <div class="grafik-kutu"><canvas id="${id('seyir')}"></canvas></div>
      </div>
    </div>
  </div>
  <div class="izgara k3 wi-grafikler">
    <div class="kart"><h3>Piyasa iyi ya da kötü giderse?</h3><p class="kart-alt" id="${id('piyAlt')}"></p><div class="grafik-kutu"><canvas id="${id('piyGrafik')}"></canvas></div></div>
    <div class="kart"><h3>Duyarlılık: kaydırıcı değiştikçe sonuç</h3><p class="kart-alt" id="${id('duyarAlt')}"></p>
      <div class="secici genis kucuk-secici" id="${id('duyarSec')}">${araliklar.map((d) => `<button data-duyar="${d.anahtar}">${kacis(d.ad.replace(/\s*\(.*\)/, ''))}</button>`).join('')}</div>
      <div class="grafik-kutu orta"><canvas id="${id('duyar')}"></canvas></div></div>
    <div class="kart"><h3>${DETAY_BASLIK[soru][0]}</h3><p class="kart-alt">${DETAY_BASLIK[soru][1]}</p><div class="grafik-kutu"><canvas id="${id('detay')}"></canvas></div></div>
  </div>
  <details class="kart wi-varsayim"><summary>Modelin varsayımları <small>(şeffaflık: hesapta kullanılan sabitler · tümü tahmin)</small></summary>
    <div class="tablo-kap"><table>
      <thead><tr><th>Varsayım</th><th class="s">Değer</th><th>Açıklama</th></tr></thead>
      <tbody>${t.piyasalar.map((ps) => `<tr><td><b>${kacis(ps.ad)} piyasa</b></td><td class="s">reel %${fmt(ps.reel_buyume, 0)}</td><td><small>${kacis(ps.aciklama || '')}</small></td></tr>`).join('')}
      ${varsayimlar.map((v) => `<tr><td><code>${kacis(v.anahtar)}</code></td><td class="s">${fmt(v.deger, Number(v.deger) % 1 ? 1 : 0)} ${kacis(v.birim || '')}</td><td><small>${kacis(v.aciklama || '')}</small></td></tr>`).join('')}</tbody>
    </table></div>
  </details>`;

  const girdiler = kutu.querySelectorAll('[data-p]');
  const degerleriYaz = () => tanimlar.forEach((d) => { const b = kutu.querySelector(`[data-deger="${d.anahtar}"]`); if (b) b.textContent = pFmt(d, durum.p[d.anahtar]); });
  const girdileriYaz = () => { girdiler.forEach((g) => { g.value = durum.p[g.dataset.p]; }); degerleriYaz(); };
  const secMetrik = () => metrikler.find((x) => x.anahtar === durum.metrik);

  // ---- Sonuç kartları + "Ne değişti?" + 12 aylık seyir ----
  function ciz() {
    const r = durum.sonuc, piy = durum.piyasa, sn = r.sonuclar[piy], il = durum.ilk.sonuclar[piy];
    $('#' + id('donem')).textContent = `Sonuçlar anında güncellenir · 6 ay = ${r.donem.alti} sonu, 12 ay = ${r.donem.son} sonu`;
    const ps = t.piyasalar.find((x) => x.kod === piy);
    $('#' + id('piyNot')).textContent = ps?.aciklama || '';
    kutu.querySelectorAll('[data-piy]').forEach((b) => b.classList.toggle('aktif', b.dataset.piy === piy));
    kutu.querySelectorAll('[data-duyar]').forEach((b) => b.classList.toggle('aktif', b.dataset.duyar === durum.duyarParam));

    $('#' + id('metrik')).innerHTML = metrikler.map((m) => {
      const v = sn.metrikler[m.anahtar], fark = v[1] - il.metrikler[m.anahtar][1], isaret = ISARETLI.includes(m.anahtar);
      const lo = r.sonuclar.kotumser?.metrikler[m.anahtar][1], hi = r.sonuclar.iyimser?.metrikler[m.anahtar][1];
      const sifir = Math.abs(fark) < 10 ** -m.ondalik / 2;
      return `<button class="kart wi-metrik ${m.anahtar === durum.metrik ? 'secili' : ''}" data-m="${m.anahtar}">
        <span class="ad">${kacis(m.ad)}</span>
        <span class="iki"><span><small>6 ay</small><b>${mFmt(m, v[0], isaret)}</b></span><span><small>12 ay</small><b>${mFmt(m, v[1], isaret)}</b></span></span>
        <span class="fark ${sifir ? '' : 'var'}">${sifir ? 'Varsayılan değerlerle aynı' : `Varsayılana göre (12 ay): <b>${mFmt(m, fark, true)}</b>`}</span>
        <span class="aralik">Piyasa aralığı (12 ay): ${mFmt(m, Math.min(lo, hi), isaret)} – ${mFmt(m, Math.max(lo, hi), isaret)}</span>
      </button>`;
    }).join('');
    kutu.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { durum.metrik = b.dataset.m; ciz(); duyarCiz(); }));

    // "Ne değişti?" cümlesi: yalnızca durum anlatılır, değerlendirme yapılmaz
    const degisen = araliklar.filter((d) => Math.abs(durum.p[d.anahtar] - varsayilan[d.anahtar]) > 1e-9);
    const kat = tanimlar.find((d) => d.tip === 'kategori');
    const katAd = kat ? kacis(t.kategoriler.find((k) => k.id === durum.p[kat.anahtar])?.ad || '') : '';
    $('#' + id('cumle')).innerHTML = `<h4>Ne değişti?</h4>` + (degisen.length
      ? `<p>${katAd ? `<b>${katAd}</b> kategorisinde ` : ''}${degisen.map((d) => `<b>${kacis(d.ad.replace(/\s*\(.*\)/, ''))}</b> ${pFmt(d, varsayilan[d.anahtar])} yerine <b>${pFmt(d, durum.p[d.anahtar])}</b>`).join(', ')} olursa (${PIYASA_AD[piy]} piyasa), 12 ay sonunda:</p>
        <ul>${metrikler.map((m) => { const a = il.metrikler[m.anahtar][1], b = sn.metrikler[m.anahtar][1], is = ISARETLI.includes(m.anahtar);
          return `<li>${kacis(m.ad)}: ${mFmt(m, a, is)} → <b>${mFmt(m, b, is)}</b> <span class="fark-rozet">${mFmt(m, b - a, true)}</span></li>`; }).join('')}</ul>`
      : `<p>Tüm kaydırıcılar varsayılan değerlerde${katAd ? ` (<b>${katAd}</b>)` : ''}. ${PIYASA_AD[piy]} piyasada 12 ay sonunda ${metrikler.map((m) => `${kacis(m.ad)}: <b>${mFmt(m, sn.metrikler[m.anahtar][1], ISARETLI.includes(m.anahtar))}</b>`).join(', ')}. Bir kaydırıcıyı oynatın ya da hızlı denemelerden birini seçin.</p>`);

    const m = secMetrik(), isaret = ISARETLI.includes(m.anahtar), sifirsiz = m.anahtar === 'tr_teslim';
    $('#' + id('seyirBaslik')).textContent = `${m.ad} · 12 aylık seyir`;
    const g6 = r.donem.aylar[5], g12 = r.donem.aylar[11];
    const seyirConfig = {
      type: 'line',
      data: { labels: r.donem.aylar, datasets: [
        { label: 'Varsayılan değerler', data: il.seyir[m.anahtar], borderColor: R.griKoyu, borderDash: [5, 4], borderWidth: 2, pointRadius: 0, cubicInterpolationMode: 'monotone' },
        { label: 'Sizin seçiminiz', data: sn.seyir[m.anahtar], borderColor: R.tur, backgroundColor: R.tur + '22', fill: true, borderWidth: 2.5, pointRadius: 3, pointBackgroundColor: R.tur, cubicInterpolationMode: 'monotone' },
      ] },
      options: { layout: { padding: { top: 18 } }, animation: { duration: 250 }, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw, isaret)}` } },
          dikeyCizgi: { isaretler: [[5, `6 ay (${g6})`], [11, `12 ay (${g12})`]] } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: !sifirsiz, ticks: { callback: eksenFmt } } } },
    };
    grafikGuncelle(id('seyir'), seyirConfig);

    // Piyasa durumu: Kötümser / Baz / İyimser, 6 ay ve 12 ay
    const kodlar = t.piyasalar.map((x) => x.kod);
    $('#' + id('piyAlt')).textContent = `${m.ad} · aynı kaydırıcı değerleriyle, üç piyasa durumunda`;
    grafikGuncelle(id('piyGrafik'), {
      type: 'bar',
      data: { labels: kodlar.map((k) => PIYASA_AD[k] || k), datasets: [
        { label: '6 ay', data: kodlar.map((k) => r.sonuclar[k].metrikler[m.anahtar][0]), backgroundColor: R.turAcik, ...cubuk, borderSkipped: false, maxBarThickness: 30 },
        { label: '12 ay', data: kodlar.map((k) => r.sonuclar[k].metrikler[m.anahtar][1]), backgroundColor: kodlar.map((k) => PIYASA_RENK[k] || R.tur), ...cubuk, borderSkipped: false, maxBarThickness: 30 },
      ] },
      options: { layout: { padding: { top: 22 } }, animation: { duration: 250 },
        plugins: { legend: { position: 'top', align: 'start', labels: { generateLabels: () => [
          { text: '6 ay', fillStyle: R.turAcik, strokeStyle: R.turAcik, pointStyle: 'rectRounded' },
          { text: '12 ay (renk: piyasa)', fillStyle: R.tur, strokeStyle: R.tur, pointStyle: 'rectRounded' }] } },
          degerEtiketi: { goster: true, yalnizca: 1, metin: (v) => fmt(v, m.ondalik > 1 ? 1 : m.ondalik) },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw, isaret)}` } } },
        scales: { x: { grid: { display: false }, ticks: { font: (c) => ({ weight: kodlar[c.index] === durum.piyasa ? 700 : 400 }) } },
          y: { beginAtZero: !sifirsiz, ticks: { callback: eksenFmt } } } },
    });
    detayCiz();
  }

  // ---- Ekrana özel ayrıntı grafiği ----
  function detayCiz() {
    const r = durum.sonuc, sn = r.sonuclar[durum.piyasa], a = sn.aylik || [];
    const ay = a.map((x) => x.etiket);
    let config;
    if (soru === 'S1') {
      config = { type: 'bar', data: { labels: ay, datasets: [
        { label: 'Büyükşehirler', data: a.map((x) => x.buyuksehir_ek), backgroundColor: R.gri, ...cubuk, borderSkipped: false, stack: 's' },
        { label: 'Anadolu (78 il)', data: a.map((x) => x.anadolu_ek), backgroundColor: R.tur, ...cubuk, borderSkipped: false, stack: 's' },
      ] }, options: { scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: eksenFmt } } },
        plugins: { legend: { position: 'top', align: 'start' }, tooltip: { mode: 'index', callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 2)} mlr ₺` } } } } };
    } else if (soru === 'S2') {
      config = { type: 'bar', data: { labels: ay, datasets: [
        { type: 'line', label: 'Net etki', data: a.map((x) => x.net), borderColor: R.metin, backgroundColor: R.metin, borderWidth: 2, pointRadius: 2.5, tension: 0.3, order: 0 },
        { type: 'bar', label: 'Ek satış (kampanya + BNPL)', data: a.map((x) => x.kampanya_ek + x.bnpl_ek), backgroundColor: R.tur, ...cubuk, borderSkipped: false, order: 1 },
        { type: 'bar', label: 'İndirim maliyeti', data: a.map((x) => -x.maliyet), backgroundColor: R.mavi, ...cubuk, borderSkipped: false, order: 1 },
      ] }, options: { scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: eksenFmt } } },
        plugins: { legend: { position: 'top', align: 'start' }, tooltip: { mode: 'index', callbacks: {
          label: (c) => `${c.dataset.label}: ${fmt(Math.abs(c.raw), 2)} mlr ₺`,
          afterBody: (c) => { const x = a[c[0].dataIndex]; return x.donemler?.length ? `Özel dönem: ${x.donemler.join(', ')} (ayın %${fmt(x.kapsama, 0)}'i)` : 'Bu ay özel dönem yok'; } } } } } };
    } else if (soru === 'S3') {
      const b = sn.ek.bolgeler;
      config = { type: 'bar', data: { labels: b.map((x) => x.bolge.replace(' Anadolu', ' And.')), datasets: [
        { label: 'Bugün', data: b.map((x) => x.bugun), backgroundColor: R.gri, ...cubuk, maxBarThickness: 10 },
        { label: '6 ay', data: b.map((x) => x.ay6), backgroundColor: R.turAcik, ...cubuk, maxBarThickness: 10 },
        { label: '12 ay', data: b.map((x) => x.ay12), backgroundColor: R.tur, ...cubuk, maxBarThickness: 10 },
      ] }, options: { indexAxis: 'y', scales: { y: { grid: { display: false } }, x: { min: 0, ticks: { callback: (v) => v + ' sa' } } },
        plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw)} sa` } } } } };
    } else if (soru === 'S4') {
      config = { type: 'bar', data: { labels: ay, datasets: [
        { type: 'line', label: 'Birikimli net etki (mn ₺)', data: a.map((x) => x.kumulatif), borderColor: R.mavi, backgroundColor: R.mavi, borderWidth: 2, pointRadius: 2.5, tension: 0.3, yAxisID: 'y2', order: 0 },
        { type: 'bar', label: 'Yeni satıcı (teşvikle)', data: a.map((x) => x.tesvik_satici), backgroundColor: R.tur, ...cubuk, borderSkipped: false, order: 1 },
      ] }, options: { scales: { x: { grid: { display: false } }, y: { beginAtZero: true, title: { display: true, text: 'satıcı' }, ticks: { callback: (v) => fmt(v, 0) } },
        y2: { position: 'right', grid: { display: false }, title: { display: true, text: 'mn ₺' }, ticks: { callback: (v) => fmt(v, 0) } } },
        plugins: { legend: { position: 'top', align: 'start' }, tooltip: { mode: 'index', callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 0)}` } } } } };
    } else {
      const ks = [...sn.ek.kategoriler].sort((x, y) => y.hacim12 - x.hacim12);
      config = { type: 'bar', data: { labels: ks.map((k) => kisa(k.ad)), datasets: [
        { data: ks.map((k) => k.hacim12), backgroundColor: ks.map((k) => (k.secili ? R.tur : R.gri)), ...cubuk, maxBarThickness: 18 },
      ] }, options: { indexAxis: 'y', layout: { padding: { right: 44 } }, scales: { y: { grid: { display: false } }, x: { ticks: { callback: (v) => fmt(v, 0) } } },
        plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v) => fmt(v, 0) },
          tooltip: { callbacks: { label: (c) => { const k = ks[c.dataIndex]; return [`12 ay: ${fmt(k.hacim12, 0)} mlr ₺`, `6 ay: ${fmt(k.hacim6, 0)} mlr ₺`, `Net katkı: ${fmt(k.katki12, 1)} mlr ₺`]; } } } } } };
    }
    config.options = { layout: { padding: { top: 8 } }, animation: { duration: 250 }, ...config.options };
    grafikGuncelle(id('detay'), config);
  }

  // ---- Duyarlılık eğrisi ----
  let duyarSira = 0, duyarBekleyen = null;
  async function duyarHesapla() {
    const benim = ++duyarSira;
    const r = await istek('/senaryo/duyarlilik', 'POST', { soru, parametreler: durum.p, anahtar: durum.duyarParam, piyasa: durum.piyasa });
    if (benim !== duyarSira) return;
    durum.duyar = r; duyarCiz();
  }
  const duyarGecikmeli = () => { clearTimeout(duyarBekleyen); duyarBekleyen = setTimeout(() => duyarHesapla().catch((e) => bildir(e.message)), 250); };
  function duyarCiz() {
    const r = durum.duyar; if (!r || !durum.sonuc) return;
    const m = secMetrik(), d = araliklar.find((x) => x.anahtar === r.anahtar), isaret = ISARETLI.includes(m.anahtar);
    const simdi = durum.sonuc.sonuclar[durum.piyasa].metrikler[m.anahtar];
    $('#' + id('duyarAlt')).textContent = `Yatay: ${d.ad} · dikey: ${m.ad} · diğer kaydırıcılar sabit · nokta: şu anki değer`;
    grafikGuncelle(id('duyar'), {
      type: 'line',
      data: { datasets: [
        { label: '6 ay', data: r.noktalar.map((n) => ({ x: n.x, y: n.metrikler[m.anahtar][0] })), borderColor: R.turAcik, backgroundColor: R.turAcik, borderWidth: 2, pointRadius: 0, cubicInterpolationMode: 'monotone' },
        { label: '12 ay', data: r.noktalar.map((n) => ({ x: n.x, y: n.metrikler[m.anahtar][1] })), borderColor: R.tur, backgroundColor: R.tur, borderWidth: 2.5, pointRadius: 0, cubicInterpolationMode: 'monotone' },
        { type: 'scatter', label: 'Şu anki değer', data: [{ x: r.secili, y: simdi[0] }, { x: r.secili, y: simdi[1] }], backgroundColor: R.metin, pointRadius: 5, pointHoverRadius: 6 },
      ] },
      options: { animation: { duration: 250 }, layout: { padding: { top: 16 } }, interaction: { mode: 'nearest', intersect: false },
        plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { title: (c) => `${d.ad.replace(/\s*\(.*\)/, '')}: ${pFmt(d, c[0].raw.x)}`, label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw.y, isaret)}` } },
          dikeyCizgi: { isaretler: [[r.secili, pFmt(d, r.secili), R.metin]] } },
        scales: { x: { type: 'linear', min: Number(d.min_deger), max: Number(d.max_deger), grid: { display: false }, ticks: { maxTicksLimit: 6, callback: (v) => pFmt(d, v) } },
          y: { ticks: { callback: eksenFmt } } } },
    });
  }

  // ---- Hesaplama ----
  let bekleyen = null, sira = 0;
  async function hesapla() {
    const benim = ++sira;
    const r = await hesaplaApi(soru, durum.p);
    if (benim !== sira) return; // daha yeni bir istek var
    durum.sonuc = r;
    if (!durum.ilk) durum.ilk = r;
    ciz(); duyarGecikmeli();
  }
  const gecikmeli = () => { clearTimeout(bekleyen); bekleyen = setTimeout(() => hesapla().catch((e) => bildir(e.message)), 150); };
  // S5: karşılaştırma her zaman aynı kategorinin varsayılan değerleriyle yapılır
  const varsayilanSonuc = (p) => hesaplaApi(soru, { ...varsayilan, ...(p.kategori_id ? { kategori_id: p.kategori_id } : {}) });
  async function uygula(p, piyasa) {
    durum.p = { ...varsayilan, ...p }; if (piyasa) durum.piyasa = piyasa;
    durum.ilk = await varsayilanSonuc(durum.p); girdileriYaz(); await hesapla();
  }

  girdiler.forEach((g) => g.addEventListener('input', async () => {
    durum.p[g.dataset.p] = Number(g.value); degerleriYaz();
    if (g.dataset.p === 'kategori_id') durum.ilk = await varsayilanSonuc(durum.p);
    gecikmeli();
  }));
  kutu.querySelectorAll('[data-piy]').forEach((b) => b.addEventListener('click', () => { durum.piyasa = b.dataset.piy; ciz(); duyarGecikmeli(); }));
  kutu.querySelectorAll('[data-duyar]').forEach((b) => b.addEventListener('click', () => { durum.duyarParam = b.dataset.duyar; ciz(); duyarHesapla().catch((e) => bildir(e.message)); }));
  kutu.querySelectorAll('[data-hizli]').forEach((b) => b.addEventListener('click', () => {
    const [ad, p] = HIZLI[soru][Number(b.dataset.hizli)];
    const kat = durum.p.kategori_id ? { kategori_id: durum.p.kategori_id } : {};
    uygula({ ...kat, ...p }).then(() => bildir(`Hızlı deneme: ${ad}`)).catch((e) => bildir(e.message));
  }));
  $('#' + id('sifirla')).addEventListener('click', () => uygula({}, 'baz').catch((e) => bildir(e.message)));

  // Senaryo olarak kaydet (Senaryo Karşılaştırma ekranında listelenir)
  const form = $('#' + id('form'));
  $('#' + id('kaydetAc')).addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) $('#' + id('ad')).focus(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await istek('/senaryolar', 'POST', { soru, ad: $('#' + id('ad')).value, piyasa_kodu: durum.piyasa, parametreler: durum.p });
      form.hidden = true; $('#' + id('ad')).value = ''; bildir('Senaryo kaydedildi · Senaryo Karşılaştırma ekranında');
      karsilastirmaYenile();
    } catch (er) { bildir(er.message); }
  });

  // Karşılaştırma ekranından "Ekranda aç" ile gelen senaryo
  kararBarlari[soru] = { yukle: (p, piyasa) => uygula(p, piyasa) };
  const bekleyenP = bekleyenYukleme[soru];
  if (bekleyenP) { delete bekleyenYukleme[soru]; await uygula(bekleyenP.p, bekleyenP.piyasa); return; }
  girdileriYaz();
  await hesapla();
}

// Var olan grafiği yeniden oluşturmadan günceller (kaydırıcı sürüklenirken akıcı olsun)
function grafikGuncelle(cid, config) {
  const g = grafikler[cid];
  if (g && g.config.type === config.type) { g.data = config.data; g.options = config.options; g.update(); return g; }
  return grafik(cid, config);
}


// =====================================================================
// SENARYO KARŞILAŞTIRMA EKRANI
// =====================================================================
const kararBarlari = {}, bekleyenYukleme = {};
let karsilastirmaSoru = 'S1', karsilastirmaMetrik = {}, seyirSecili = {};
const SORU_AD = { S1: 'Reklam Bütçesi', S2: 'Kampanya & Ödeme', S3: 'Lojistik & Gel-Al', S4: 'Satıcı & Komisyon', S5: 'Kategori & Stok' };
const SORU_SAYFA = { S1: 'butce', S2: 'kampanya', S3: 'lojistik', S4: 'satici', S5: 'kategori' };
async function istek(yol, yontem, govde) {
  const r = await fetch('/api' + yol, { method: yontem, headers: { 'Content-Type': 'application/json' }, body: govde ? JSON.stringify(govde) : undefined });
  if (r.status === 401) { location.href = '/giris'; throw new Error('Oturum yok'); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.hata || 'Hata');
  return j;
}
function parametreOzeti(soru, p) {
  return senaryoTanim.parametreler.filter((d) => d.soru === soru).map((d) => d.tip === 'kategori'
    ? `<b>${kacis(kisa(senaryoTanim.kategoriler.find((k) => k.id === p[d.anahtar])?.ad || '–'))}</b>`
    : `${kacis(d.ad.replace(/\s*\(.*\)/, ''))}: <b>${pFmt(d, p[d.anahtar])}</b>`).join('<br>');
}

async function karsilastirmaYukle() {
  await tanimAl();
  $('#karsSoru').innerHTML = Object.entries(SORU_AD).map(([s, ad]) => `<button data-ks="${s}">${s} · ${ad}</button>`).join('');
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
    { etiket: 'Karşılaştırılan gösterge', deger: m.ad, metin: true, not: '6 ay ve 12 ay sonu tahmini · her senaryo kaydedildiği piyasa durumunda' },
  ]);
  $('#karsMetrik').innerHTML = metrikler.map((x) => `<button data-km="${x.anahtar}" class="${x.anahtar === mk ? 'aktif' : ''}">${kacis(x.ad)}</button>`).join('');
  document.querySelectorAll('[data-km]').forEach((b) => b.addEventListener('click', () => { karsilastirmaMetrik[soru] = b.dataset.km; karsilastirmaYenile(); }));
  $('#karsGrafikBaslik').textContent = `${m.ad} · 6 ay ve 12 ay`;
  grafik('gKars', {
    type: 'bar',
    data: { labels: liste.map((s) => (s.ad.length > 28 ? s.ad.slice(0, 27) + '…' : s.ad)), datasets: [
      { label: '6 ay', data: liste.map((s) => s.sonuc[mk][0]), backgroundColor: R.gri, ...cubuk, maxBarThickness: 16 },
      { label: '12 ay', data: liste.map((s) => s.sonuc[mk][1]), backgroundColor: R.tur, ...cubuk, maxBarThickness: 16 },
    ] },
    options: { indexAxis: 'y', layout: { padding: { right: 70 } },
      plugins: { legend: { position: 'top', align: 'start' }, degerEtiketi: { goster: true, metin: (v) => mFmt(m, v) },
        tooltip: { callbacks: { title: (c) => liste[c[0].dataIndex].ad, label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw)}` } } },
      scales: { y: { grid: { display: false } }, x: { ticks: { callback: (v) => fmt(v, 0) } } } },
  });
  seyirCiz(soru, liste, m);
  belirsizlikCiz(liste, m);
  tabloCiz('#karsTablo', [
    { ad: 'Senaryo', f: (s) => `<b class="kb-ad">${kacis(s.ad)}</b><br><small>${kacis(s.olusturan)} · ${kacis(s.tarih)} · ${kacis(PIYASA_AD[s.piyasa_kodu] || s.piyasa_kodu)} piyasa</small>` },
    { ad: 'Kaydırıcılar', f: (s) => `<small class="kb-ozet">${parametreOzeti(soru, s.parametreler)}</small>` },
    ...metrikler.map((x) => ({ ad: x.ad, s: 1, f: (s) => `<span class="iki-deger"><small>6 ay</small> ${mFmt(x, s.sonuc[x.anahtar][0], ISARETLI.includes(x.anahtar))}<br><small>12 ay</small> <b>${mFmt(x, s.sonuc[x.anahtar][1], ISARETLI.includes(x.anahtar))}</b></span>` })),
    { ad: '', f: (s) => `<span class="kb-islem"><button class="btn ikincil kucuk" data-ac="${s.id}">Ekranda aç</button>${s.silinebilir ? `<button class="btn ikincil kucuk sil" data-sil="${s.id}" title="Sil">✕</button>` : ''}</span>` },
  ], liste);
  if (!liste.length) $('#karsTablo').innerHTML = `<tbody><tr><td class="bos-satir">Bu soru için kayıtlı senaryo yok. ${SORU_AD[soru]} ekranının What-if bölümünden “Senaryo olarak kaydet” ile ekleyebilirsiniz.</td></tr></tbody>`;
  document.querySelectorAll('#karsTablo [data-ac]').forEach((b) => b.addEventListener('click', () => {
    const s = liste.find((x) => x.id === Number(b.dataset.ac));
    if (kararBarlari[soru]) kararBarlari[soru].yukle(s.parametreler, s.piyasa_kodu); else bekleyenYukleme[soru] = { p: s.parametreler, piyasa: s.piyasa_kodu };
    bolumAc(SORU_SAYFA[soru]);
    setTimeout(() => document.getElementById('kb-' + soru)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 600);
    bildir(`“${s.ad}” what-if bölümüne yüklendi`);
  }));
  document.querySelectorAll('#karsTablo [data-sil]').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.onay !== '1') { b.dataset.onay = '1'; b.textContent = 'Sil?'; setTimeout(() => { b.dataset.onay = ''; b.textContent = '✕'; }, 3000); return; }
    try { await istek('/senaryolar/' + b.dataset.sil, 'DELETE'); bildir('Senaryo silindi'); karsilastirmaYenile(); } catch (er) { bildir(er.message); }
  }));
  $('#karsGit').onclick = () => bolumAc(SORU_SAYFA[soru]);
  $('#karsGit').textContent = `${SORU_AD[soru]} ekranına git →`;
}

// ---------------------------------------------------------------------
// Seçili senaryonun 12 aylık seyri (ay ay çubuk grafik)
//   Gri: varsayılan değerler · turuncu: senaryo. Panel bir senaryoyu önermez.
// ---------------------------------------------------------------------
const DURUM_METRIK = ['tr_teslim', 'uzun_teslim_il', 'yatirim'];
const ORAN_METRIK = ['roas', 'anadolu_ek_payi', 'pay_degisim'];
function seyirCiz(soru, liste, m) {
  const kart = $('#karsSeyirKart');
  kart.hidden = !liste.length;
  if (!liste.length) { grafikler.gKarsSeyir?.destroy(); delete grafikler.gKarsSeyir; return; }
  if (!liste.some((s) => s.id === seyirSecili[soru])) seyirSecili[soru] = liste[0].id;
  const s = liste.find((x) => x.id === seyirSecili[soru]);
  const durumMu = DURUM_METRIK.includes(m.anahtar);
  const isaret = ISARETLI.includes(m.anahtar);
  const sen = s.seyir?.[m.anahtar] || [], vars = s.varsayilan_seyir?.[m.anahtar] || [];

  $('#karsSeyirBaslik').textContent = `“${s.ad}” · 12 aylık seyir`;
  $('#karsSeyirAlt').textContent = `${m.ad} · ${durumMu ? 'her ayın sonundaki durum' : 'her ayın kendi değeri'} · ${s.aylar[0]} – ${s.aylar[11]} · gri: varsayılan değerler, turuncu: senaryo`;
  $('#karsSeyirSec').innerHTML = liste.map((x) => `<button data-seyir="${x.id}" class="${x.id === s.id ? 'aktif' : ''}">${kacis(x.ad.length > 28 ? x.ad.slice(0, 27) + '…' : x.ad)}</button>`).join('');
  document.querySelectorAll('[data-seyir]').forEach((b) => b.addEventListener('click', () => { seyirSecili[soru] = Number(b.dataset.seyir); seyirCiz(soru, liste, m); }));

  const sifirsiz = m.anahtar === 'tr_teslim';
  grafik('gKarsSeyir', {
    type: 'bar',
    data: { labels: s.aylar, datasets: [
      { label: 'Varsayılan değerler', data: vars, backgroundColor: R.gri, ...cubuk, maxBarThickness: 22 },
      { label: s.ad, data: sen, backgroundColor: R.tur, ...cubuk, maxBarThickness: 22 },
    ] },
    options: { layout: { padding: { top: 18 } },
      plugins: { legend: { position: 'top', align: 'start' },
        degerEtiketi: { goster: true, yalnizca: 1, metin: (v) => fmt(v, m.ondalik > 1 ? 1 : m.ondalik) },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw, isaret)}` } } },
      scales: { x: { grid: { display: false } }, y: { beginAtZero: !sifirsiz, ticks: { callback: (v) => fmt(v, sifirsiz || m.ondalik > 1 ? 1 : 0) } } } },
  });

  // Grafiğin altındaki üç kısa bilgi (yalnızca okuma; değerlendirme yönetici tarafından yapılır)
  const enYuksek = sen.reduce((e, v, i) => (v > sen[e] ? i : e), 0), enDusuk = sen.reduce((e, v, i) => (v < sen[e] ? i : e), 0);
  kpiCiz('#karsSeyirOzet', [
    { etiket: durumMu ? '12. ay sonu' : ORAN_METRIK.includes(m.anahtar) ? '12 ay geneli' : '12 ay toplamı', deger: mFmt(m, s.sonuc[m.anahtar][1], isaret), metin: true,
      not: 'Senaryo tablosundaki 12 ay değeri', vurgu: true },
    { etiket: 'En yüksek ay', deger: s.aylar[enYuksek], metin: true, not: mFmt(m, sen[enYuksek], isaret) },
    { etiket: 'En düşük ay', deger: s.aylar[enDusuk], metin: true, not: mFmt(m, sen[enDusuk], isaret) },
  ]);
}

// ---------------------------------------------------------------------
// Belirsizlik: her senaryonun 12 ay sonucu Kötümser – İyimser aralığında
//   Çubuk: aralık · nokta: kaydedildiği piyasa durumundaki değer
// ---------------------------------------------------------------------
function belirsizlikCiz(liste, m) {
  const kart = $('#karsAralikKart');
  kart.hidden = !liste.length;
  if (!liste.length) { grafikler.gKarsAralik?.destroy(); delete grafikler.gKarsAralik; return; }
  const isaret = ISARETLI.includes(m.anahtar);
  const ad = (s) => (s.ad.length > 28 ? s.ad.slice(0, 27) + '…' : s.ad);
  $('#karsAralikAlt').textContent = `${m.ad} · 12 ay sonu · çubuk: Kötümser – İyimser piyasa aralığı · siyah çizgi: senaryonun kaydedildiği piyasa durumu`;
  grafik('gKarsAralik', {
    type: 'bar',
    data: { labels: liste.map(ad), datasets: [
      { label: 'Senaryo değeri', data: liste.map((s) => { const v = s.sonuc[m.anahtar][1], e = Math.max(Math.abs(v) * 0.006, 1e-3); return [v - e, v + e]; }),
        backgroundColor: R.metin, borderRadius: 2, borderSkipped: false, maxBarThickness: 30, grouped: false, order: 0 },
      { label: 'Kötümser – İyimser aralığı', data: liste.map((s) => { const a = s.aralik.kotumser[m.anahtar][1], b = s.aralik.iyimser[m.anahtar][1]; return [Math.min(a, b), Math.max(a, b)]; }),
        backgroundColor: R.tur + '55', borderColor: R.tur, borderWidth: 1.5, borderRadius: 6, borderSkipped: false, maxBarThickness: 22, grouped: false, order: 1 },
    ] },
    options: { indexAxis: 'y', layout: { padding: { right: 20 } },
      plugins: { legend: { position: 'top', align: 'start' },
        tooltip: { callbacks: { title: (c) => liste[c[0].dataIndex]?.ad || '', label: (c) => (c.datasetIndex === 1 ? `Aralık: ${mFmt(m, c.raw[0], isaret)} – ${mFmt(m, c.raw[1], isaret)}` : `Senaryo (${PIYASA_AD[liste[c.dataIndex].piyasa_kodu] || ''}): ${mFmt(m, liste[c.dataIndex].sonuc[m.anahtar][1], isaret)}`) } } },
      scales: { y: { grid: { display: false } },
        x: { ticks: { callback: (v) => fmt(v, m.ondalik > 1 ? 1 : 0) } } } },
  });
}
