/* =====================================================================
 * Trendyol KDS - What-if (Ne olur?) analizi · 6 ay / 12 ay
 * Her karar ekranının ikinci yarısı: yönetici varsayımları değiştirir,
 * model önümüzdeki 12 ayı ay ay hesaplar. Lojistik (S3) ve satıcı (S4)
 * kararları bölge ya da il bazında kurulur; Reklam (S1) ve Kampanya (S2)
 * Türkiye geneli içindir. Ekranda:
 *   - 3 sonuç göstergesi (6 ay / 12 ay, varsayılana göre fark, piyasa aralığı)
 *   - "Ne değişti?" özeti (bir kaydırıcı değiştiğinde)
 *   - S3 / S4: bölge planı ile Türkiye genel büyümesi aynı grafikte, bölge kırılımları
 *   - 12 aylık seyir, piyasa durumu (Kötümser/Baz/İyimser), duyarlılık ve
 *     ekrana özel ayrıntı grafiği
 *   - modelin varsayımları (şeffaflık)
 * Panel bir seçeneği önermez ve "en iyi" değeri işaretlemez; kararı yönetici verir.
 * app.js'teki yardımcıları ($, fmt, api, grafik, grafikler, R, cubuk, kacis, bildir) kullanır.
 * ===================================================================== */

let senaryoTanim = null;
const tanimAl = async () => senaryoTanim || (senaryoTanim = await api('/senaryo/tanim'));
const hesaplaApi = (soru, parametreler, kapsam = 'TR') => istek('/senaryo/hesapla', 'POST', { soru, parametreler, kapsam });

// Değeri birimiyle yazar
function mFmt(m, v, isaret = false) {
  if (v == null) return '–';
  const s = fmt(v, m.ondalik), on = isaret && v > 0 ? '+' : '';
  if (m.birim === '%') return `${on}%${s}`;
  if (m.birim === '×') return `${on}${s}×`;
  return `${on}${s}${m.birim ? ' ' + m.birim : ''}`;
}
const pFmt = (d, v) => (d.birim === '%' ? `%${fmt(v, d.adim < 1 ? 1 : 0)}` : `${fmt(v, d.adim < 1 ? 1 : 0)}${d.birim ? ' ' + d.birim : ''}`);
const ISARETLI = ['net_etki', 'net_komisyon'];
// Eksen etiketi: küçük değerlerde ondalık, büyüklerde tam sayı
const eksenFmt = (v) => fmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 1 ? 2 : Math.abs(v) < 100 ? 1 : 0);
const PIYASA_AD = { kotumser: 'Kötümser', baz: 'Baz', iyimser: 'İyimser' };
const PIYASA_RENK = { kotumser: '#8b90a3', baz: '#f27a1a', iyimser: '#257de0' };

// Hızlı denemeler: örnek değerler (öneri değildir). Diğer kaydırıcılar varsayılana döner.
const HIZLI = {
  S1: [['Anadolu payı %20', { anadolu_payi: 20 }], ['Anadolu payı %60', { anadolu_payi: 60 }], ['Bütçe 2 katı (1.600 mn ₺)', { aylik_butce: 1600 }], ['Bütçe yarıya (400 mn ₺)', { aylik_butce: 400 }]],
  S2: [['İndirim yok', { indirim_orani: 0 }], ['Derin indirim %30', { indirim_orani: 30 }], ['Platform yarısını üstlenir', { platform_katkisi: 50 }], ['BNPL payı %10', { bnpl_payi: 10 }]],
  S3: [['Yeni yatırım yok', { yeni_gelal: 0, yeni_dolap: 0, express_il: 0 }], ['3.000 Gel-Al noktası', { yeni_gelal: 3000 }], ['800 akıllı dolap', { yeni_dolap: 800 }], ['15 il Express’e', { express_il: 15 }]],
  S4: [['Teşvik yok', { komisyon_indirimi: 0 }], ['1 puan · 3 ay', { komisyon_indirimi: 1, tesvik_suresi: 3 }], ['5 puan · 12 ay', { komisyon_indirimi: 5, tesvik_suresi: 12 }], ['Yalnız oranı 2× üstü iller', { oran_esigi: 2 }]],
};
// Bölge / il seçiliyken adetler o yerin kaydırıcı aralığından gelir (en büyük değerin yarısı)
function hizliDenemeler(soru, kapsam, tanimlar) {
  if (kapsam.tur === 'TR') return HIZLI[soru];
  const d = Object.fromEntries(tanimlar.map((x) => [x.anahtar, x]));
  if (soru === 'S4') return HIZLI.S4.filter(([, p]) => Object.entries(p).every(([k, v]) => d[k] && v <= d[k].max_deger));
  const yari = (x) => Math.round(x.max_deger / 2 / x.adim) * x.adim, n = d.express_il.max_deger;
  return [HIZLI.S3[0], [`${fmt(yari(d.yeni_gelal), 0)} Gel-Al noktası`, { yeni_gelal: yari(d.yeni_gelal) }], [`${fmt(yari(d.yeni_dolap), 0)} akıllı dolap`, { yeni_dolap: yari(d.yeni_dolap) }],
    [kapsam.tur === 'il' ? 'Express ağına al' : `${n} ilin tümü Express’e`, { express_il: n }]];
}
const DETAY_BASLIK = {
  S1: ['Ek satış nereden geliyor?', 'Ay ay reklam kaynaklı ek satış · mlr ₺ · gri: büyükşehirler, turuncu: Anadolu (78 il)'],
  S2: ['Ay ay ek satış, indirim maliyeti ve net etki', 'mlr ₺ · çubuklar: ek satış ve platformun indirim maliyeti · çizgi: net etki (komisyon − indirim)'],
  S3: ['Teslim süresi: bugün, 6. ay, 12. ay', 'Saat · seçilen plan uygulanırsa · en fazla 12 bölge / il'],
  S4: ['Teşvik kendini karşılıyor mu?', 'Ay ay biriken net komisyon etkisi (mn ₺) · mavi: sıfırın altında, turuncu: üstünde'],
};

/**
 * What-if bölümünü bir ekrana yerleştirir.
 */
async function kararBari(hedef, soru) {
  const t = await tanimAl();
  const kutu = document.querySelector(hedef);
  const bolgesel = t.bolgesel.includes(soru); // S3 ve S4: bölge / il seçilebilir
  let tanimlar = [], varsayilan = {}, metrikler = [], denemeler = []; // seçilen kapsama göre
  const durum = { p: {}, piyasa: 'baz', metrik: null, duyarParam: null, kapsam: 'TR', sonuc: null, ilk: null, duyar: null };
  const id = (x) => `wi${soru}_${x}`;
  const adKisa = (d) => kacis(d.ad.replace(/\s*\(.*\)/, ''));

  const kontrol = (d) => `<label class="kb-param"><span>${kacis(d.ad)}<b data-deger="${d.anahtar}"></b></span>
        <input type="range" data-p="${d.anahtar}" min="${d.min_deger}" max="${d.max_deger}" step="${d.adim}">
        <small class="aralik-uc"><i>${pFmt(d, d.min_deger)}</i><i>varsayılan ${pFmt(d, d.varsayilan)}</i><i>${pFmt(d, d.max_deger)}</i></small></label>`;

  const varsayimlar = t.varsayimlar.filter((v) => v.soru === soru || v.soru === 'ORTAK');
  kutu.innerHTML = `
  <div class="wi-duzen">
    <div class="kart wi-kontrol">
      <h3>Varsayımları değiştirin</h3>
      <p class="kart-alt" id="${id('donem')}"></p>
      ${bolgesel ? `<div class="wi-kapsam"><span>Plan nerede uygulanacak?</span>
        <div class="cipler">${[{ kod: 'TR', ad: 'Türkiye geneli' }, ...t.bolgeler].map((b) => `<button type="button" data-kapsam="${b.kod}">${kacis(b.ad)}</button>`).join('')}</div>
        <select id="${id('il')}" aria-label="İl seçin"><option value="">İl seçin…</option>${t.bolgeler.map((b) => `<optgroup label="${kacis(b.ad)}">${b.iller.map((i) => `<option value="${i.kod}">${kacis(i.ad)}</option>`).join('')}</optgroup>`).join('')}</select>
        <small id="${id('kapsamNot')}"></small></div>` : ''}
      <div id="${id('kontroller')}"></div>
      ${bolgesel ? `<small class="wi-hedef" id="${id('hedef')}"></small>` : ''}
      <div class="wi-grup"><span>Piyasa durumu</span>
        <div class="secici genis tam" id="${id('piyasa')}">${t.piyasalar.map((ps) => `<button data-piy="${ps.kod}" title="${kacis(ps.aciklama || '')}">${kacis(ps.ad)}</button>`).join('')}</div>
        <small id="${id('piyNot')}"></small></div>
      <div class="wi-grup"><span>Hızlı denemeler <i>(örnek değerler)</i></span>
        <div class="wi-hizli" id="${id('hizli')}"></div></div>
      <div class="wi-butonlar">
        <button class="btn ikincil kucuk" id="${id('sifirla')}">↺ Varsayılana dön</button>
        <button class="btn kucuk" id="${id('kaydetAc')}">Senaryo olarak kaydet</button>
      </div>
      <form class="kb-kaydet" id="${id('form')}" hidden><input id="${id('ad')}" maxlength="80" placeholder="Senaryo adı" required><button class="btn kucuk" type="submit">Kaydet</button></form>
    </div>
    <div class="wi-sag">
      <div class="izgara k3" id="${id('metrik')}"></div>
      <div class="kart wi-cumle" id="${id('cumle')}" hidden></div>
      <div class="kart">
        <div class="kart-ust"><div><h3 id="${id('seyirBaslik')}"></h3><p class="kart-alt" id="${id('seyirAlt')}">Önümüzdeki 12 ay, ay ay · gri kesikli: varsayılan değerler · turuncu: sizin seçiminiz</p></div></div>
        <div class="grafik-kutu"><canvas id="${id('seyir')}"></canvas></div>
      </div>
      ${bolgesel ? `<div class="kart"><h3 id="${id('buyumeBaslik')}"></h3><p class="kart-alt" id="${id('buyumeAlt')}"></p><div class="grafik-kutu"><canvas id="${id('buyume')}"></canvas></div></div>` : ''}
    </div>
  </div>
  ${bolgesel ? `<div class="wi-bolge">
    <div class="kart"><h3 id="${id('bolgeBaslik')}"></h3><p class="kart-alt" id="${id('bolgeAlt')}"></p><div class="grafik-kutu"><canvas id="${id('bolge')}"></canvas></div></div>
    <div class="kart" id="${id('dagilimKart')}"><h3 id="${id('dagilimBaslik')}"></h3><p class="kart-alt" id="${id('dagilimAlt')}"></p><div class="grafik-kutu"><canvas id="${id('dagilim')}"></canvas></div></div>
    <div class="kart" id="${id('kiyasKart')}"><h3 id="${id('kiyasBaslik')}"></h3><p class="kart-alt" id="${id('kiyasAlt')}"></p><div class="grafik-kutu"><canvas id="${id('kiyas')}"></canvas></div></div>
  </div>` : ''}
  <div class="izgara k3 wi-grafikler">
    <div class="kart"><h3>Piyasa iyi ya da kötü giderse?</h3><p class="kart-alt" id="${id('piyAlt')}"></p><div class="grafik-kutu"><canvas id="${id('piyGrafik')}"></canvas></div></div>
    <div class="kart"><h3>Duyarlılık: kaydırıcı değiştikçe sonuç</h3><p class="kart-alt" id="${id('duyarAlt')}"></p>
      <div class="secici genis kucuk-secici" id="${id('duyarSec')}"></div>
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

  const degerleriYaz = () => tanimlar.forEach((d) => { kutu.querySelector(`[data-deger="${d.anahtar}"]`).textContent = pFmt(d, durum.p[d.anahtar]); });
  const girdileriYaz = () => { kutu.querySelectorAll('[data-p]').forEach((g) => { g.value = durum.p[g.dataset.p]; }); degerleriYaz(); };
  // Kaydırıcılar, hızlı denemeler ve göstergeler seçilen kapsama (Türkiye / bölge / il) göre kurulur
  function kapsamKur(ilk) {
    durum.ilk = ilk; durum.kapsam = ilk.kapsam.kod;
    tanimlar = ilk.tanimlar; varsayilan = ilk.parametreler;
    metrikler = t.metrikler[soru].filter((m) => !m.kapsam || m.kapsam.includes(ilk.kapsam.tur));
    denemeler = hizliDenemeler(soru, ilk.kapsam, tanimlar);
    if (!metrikler.some((m) => m.anahtar === durum.metrik)) durum.metrik = metrikler[0].anahtar;
    if (!tanimlar.some((d) => d.anahtar === durum.duyarParam)) durum.duyarParam = tanimlar[0].anahtar;
    $('#' + id('kontroller')).innerHTML = tanimlar.map(kontrol).join('');
    $('#' + id('hizli')).innerHTML = denemeler.map(([ad], i) => `<button class="btn ikincil kucuk" data-hizli="${i}">${kacis(ad)}</button>`).join('');
    $('#' + id('duyarSec')).innerHTML = tanimlar.map((d) => `<button data-duyar="${d.anahtar}">${adKisa(d)}</button>`).join('');
    if (!bolgesel) return;
    const k = ilk.kapsam;
    kutu.querySelectorAll('[data-kapsam]').forEach((b) => {
      b.classList.toggle('aktif', b.dataset.kapsam === k.kod);
      b.classList.toggle('ilde', k.tur === 'il' && b.dataset.kapsam === k.bolge_kodu);
    });
    $('#' + id('il')).value = k.tur === 'il' ? k.kod : '';
    $('#' + id('kapsamNot')).textContent = `${k.ad}${k.tur === 'il' ? '' : ` · ${k.il_sayisi} il`} · satış payı %${fmt(k.pazar_payi)} · yıllık büyüme %${fmt(k.buyume_orani)} · `
      + (soru === 'S3' ? `teslim ${fmt(k.ort_teslim_saat)} sa` : `${fmt(k.satici_sayisi, 0)} satıcı`);
  }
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

    // "Ne değişti?": yalnızca bir kaydırıcı değiştiğinde görünür; sonuç yazılır, değerlendirme yapılmaz
    const degisen = tanimlar.filter((d) => Math.abs(durum.p[d.anahtar] - varsayilan[d.anahtar]) > 1e-9);
    const cumle = $('#' + id('cumle'));
    cumle.hidden = !degisen.length;
    cumle.innerHTML = degisen.length ? `<h4>Ne değişti?</h4>
      <p>${bolgesel ? `<b>${kacis(r.kapsam.ad)}</b> için ` : ''}${degisen.map((d) => `<b>${adKisa(d)}</b> ${pFmt(d, varsayilan[d.anahtar])} yerine <b>${pFmt(d, durum.p[d.anahtar])}</b>`).join(', ')} olursa (${PIYASA_AD[piy]} piyasa), 12 ay sonunda:</p>
        <ul>${metrikler.map((m) => { const a = il.metrikler[m.anahtar][1], b = sn.metrikler[m.anahtar][1], is = ISARETLI.includes(m.anahtar);
          return `<li>${kacis(m.ad)}: ${mFmt(m, a, is)} → <b>${mFmt(m, b, is)}</b> <span class="fark-rozet">${mFmt(m, b - a, true)}</span></li>`; }).join('')}</ul>` : '';
    if (bolgesel) hedefYaz(r, sn);

    const m = secMetrik(), isaret = ISARETLI.includes(m.anahtar), sifirsiz = m.anahtar === 'tr_teslim';
    $('#' + id('seyirBaslik')).textContent = `${m.ad} · 12 aylık seyir`;
    const g6 = r.donem.aylar[5], g12 = r.donem.aylar[11];
    const seyirConfig = {
      type: 'line',
      data: { labels: r.donem.aylar, datasets: [
        { label: 'Varsayılan değerler', data: il.seyir[m.anahtar], borderColor: R.griKoyu, borderDash: [5, 4], borderWidth: 2, pointRadius: 0, cubicInterpolationMode: 'monotone' },
        { label: 'Sizin seçiminiz', data: sn.seyir[m.anahtar], borderColor: R.tur, backgroundColor: R.tur + '22', fill: true, borderWidth: 2.5, pointRadius: 3, pointBackgroundColor: R.tur, cubicInterpolationMode: 'monotone' },
        // Bölge / il seçiliyken teslim süresi Türkiye ortalamasıyla (yeni yatırım olmadan) birlikte gösterilir
        ...(m.anahtar === 'tr_teslim' && r.kapsam.tur !== 'TR' ? [{ label: 'Türkiye ortalaması (yeni yatırım olmadan)', data: sn.ek.tr_teslim, borderColor: R.mavi, borderDash: [2, 3], borderWidth: 2, pointRadius: 0, cubicInterpolationMode: 'monotone' }] : []),
      ] },
      options: { layout: { padding: { top: 18 } }, animation: { duration: 250 }, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw, isaret)}` } },
          dikeyCizgi: { isaretler: [[5, `6 ay (${g6})`], [11, `12 ay (${g12})`]] } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: !sifirsiz, ticks: { callback: eksenFmt } } } },
    };
    grafikGuncelle(id('seyir'), soru === 'S4' ? tesvikSeyri(r, sn, il, m, degisen.length > 0) : seyirConfig);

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
    if (bolgesel) bolgeCiz(r, sn, m);
    detayCiz();
  }

  // ---- S4: 12 aylık seyir çubukları (satıcı ve satış: o aya kadarki toplam · net komisyon: ay ay) ----
  const TESVIK_SEYIR = {
    ek_satici: ['Teşvikle toplam kaç yeni satıcı geliyor?', 'O ay gelen satıcı', 'Önceki aylarda gelenler'],
    ek_satis: ['Yeni satıcılar toplam ne kadar satış yapıyor?', 'O ayki satış', 'Önceki ayların satışı'],
    net_komisyon: ['Net komisyon etkisi ay ay nasıl değişiyor?'],
  };
  function tesvikSeyri(r, sn, il, m, farkli) {
    const [baslik, buAy, onceki] = TESVIK_SEYIR[m.anahtar], birikimli = !!buAy;
    const topla = (d) => { let t = 0; return d.map((x) => (t += x)); };
    const ham = sn.seyir[m.anahtar], toplam = topla(ham), varsayilanSeri = birikimli ? topla(il.seyir[m.anahtar]) : il.seyir[m.anahtar];
    const sure = durum.p.tesvik_suresi, isaret = ISARETLI.includes(m.anahtar);
    $('#' + id('seyirBaslik')).textContent = baslik;
    $('#' + id('seyirAlt')).textContent = `${m.birim} · ` + (birikimli ? 'çubuğun tamamı: o aya kadarki toplam' : 'mavi: sıfırın altında, turuncu: üstünde') + (farkli ? ' · gri çizgi: varsayılan değerlerle' : '');
    const cubuklar = birikimli ? [
      { label: onceki, data: toplam.map((x, i) => x - ham[i]), backgroundColor: R.turAcik, ...cubuk, borderRadius: 2, borderSkipped: false, maxBarThickness: 40, stack: 's', order: 1 },
      { label: buAy, data: ham, backgroundColor: R.tur, ...cubuk, maxBarThickness: 40, stack: 's', order: 1 },
    ] : [{ label: 'Net komisyon etkisi', data: ham, backgroundColor: ham.map((x) => (x < 0 ? R.mavi : R.tur)), ...cubuk, maxBarThickness: 40, order: 1 }];
    return {
      type: 'bar',
      data: { labels: r.donem.aylar, datasets: [...cubuklar,
        ...(farkli ? [{ type: 'line', label: 'Varsayılan değerlerle', data: varsayilanSeri, borderColor: R.griKoyu, backgroundColor: R.griKoyu, borderDash: [5, 4], borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, order: 0 }] : [])] },
      options: { layout: { padding: { top: 24 } }, animation: { duration: 250 }, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: birikimli || farkli, position: 'bottom' },
          degerEtiketi: { goster: true, yalnizca: cubuklar.length - 1, metin: (_, i) => fmt(birikimli ? toplam[i] : ham[i], Math.abs(toplam[11]) < 10 ? 1 : 0).replace(/^-(?=[0,]+$)/, '') },
          dikeyCizgi: { isaretler: sure < 12 && durum.p.komisyon_indirimi > 0 ? [[sure - 0.5, 'Teşvik bitti', R.metin]] : [] },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw, isaret)}`, footer: (c) => (birikimli ? `Toplam: ${mFmt(m, toplam[c[0].dataIndex])}` : '') } } },
        scales: { x: { stacked: birikimli, grid: { display: false } }, y: { stacked: birikimli, beginAtZero: true, grace: '12%', ticks: { callback: eksenFmt } } } },
    };
  }

  // ---- S3 / S4: planın uygulandığı iller ----
  function hedefYaz(r, sn) {
    const il = r.kapsam.tur === 'il', h = sn.ek.hedef_iller, ex = sn.ek.express_iller;
    const liste = (a) => a.map(kacis).join(', ');
    $('#' + id('hedef')).innerHTML = soru === 'S3' ? (ex.length ? `<b>Express ağına alınan:</b> ${liste(ex)}` : '')
      : il ? (h[0].acik > 0 ? `<b>Üretimine göre eksik satıcı:</b> ${fmt(h[0].acik, 0)}` : `${kacis(r.kapsam.ad)} ilinde üretimine göre satıcı açığı yok`)
        : !varsayilan.oran_esigi ? `Bu bölgede üretim payı satıcı payını aşan il yok. <b>İndirim bölgenin tümüne uygulanır:</b> ${liste(h.map((x) => x.ad))}`
        : h.length ? `<b>İndirim uygulanan iller:</b> ${liste(h.map((x) => x.ad))}` : 'Bu bölgede oran eşiğinin üzerinde il yok';
  }

  // ---- S3 / S4: bölge planı + genel büyüme, bölge kırılımları ----
  //   Sıralama e-ticaret payına göredir; panel bir bölgeyi öne çıkarmaz, yalnızca seçileni renklendirir.
  function bolgeCiz(r, sn, m) {
    const k = r.kapsam, b = sn.buyume, isaret = ISARETLI.includes(m.anahtar), TR = k.tur === 'TR';
    const yuzde = (v) => (v < 0 ? '−%' : '%') + fmt(Math.abs(v));
    const planli = (x) => x.seri.map((g, i) => ((1 + g / 100) * (1 + x.ek[i] / x.satis[i]) - 1) * 100); // teşvikle gelen ek satış dahil büyüme
    const altDuzey = k.tur === 'il' ? 'il' : 'bölge';

    // 1) Bölge planı ve genel büyüme (12 ay)
    $('#' + id('buyumeBaslik')).textContent = TR ? 'Plan ve genel büyüme' : `${k.ad}: plan ve genel büyüme`;
    $('#' + id('buyumeAlt')).textContent = `Bugüne göre birikimli e-ticaret büyümesi (%), mevsim etkisi hariç · ` + (soru === 'S3' ? 'turuncu: planla teslim süresindeki değişim (%)' : 'turuncu: planla gelen ek satış dahil');
    const cizgi = (label, data, renk, ek = {}) => ({ type: 'line', label, data, borderColor: renk, backgroundColor: renk, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 4, cubicInterpolationMode: 'monotone', ...ek });
    grafikGuncelle(id('buyume'), {
      type: 'bar',
      data: { labels: r.donem.aylar, datasets: [
        cizgi('Türkiye geneli (genel büyüme)', b.turkiye, R.griKoyu, { borderDash: [6, 4] }),
        ...(TR ? [] : [cizgi(soru === 'S3' ? k.ad : `${k.ad} (plansız)`, b.kapsam.seri, R.mavi)]),
        ...(soru === 'S4' ? [cizgi(`${k.ad} (planla)`, planli(b.kapsam), R.tur)]
          : [cizgi('Teslim süresi (planla)', sn.seyir.tr_teslim.map((x) => (x / k.ort_teslim_saat - 1) * 100), R.tur)]),
      ] },
      options: { animation: { duration: 250 }, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${yuzde(c.raw)}` } } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid: { color: (c) => (c.tick.value === 0 ? R.griKoyu : '#eef0f5') }, ticks: { callback: (v) => yuzde(v).replace(',0', '') } } } },
    });

    // Bir bölgeye / ile tıklayınca plan oraya taşınır
    const secilebilir = (liste) => ({ onClick: (_, el) => { const x = el[0] && liste[el[0].index]; if (x && x.kod !== durum.kapsam) kapsamSec(x.kod); },
      onHover: (e, el) => { e.native.target.style.cursor = el.length ? 'pointer' : 'default'; } });
    const yatay = (cid, liste, veri, ek = {}) => grafikGuncelle(id(cid), {
      type: 'bar', data: { labels: liste.map((x) => x.ad.replace(' Anadolu', ' And.')), datasets: veri },
      options: { indexAxis: 'y', animation: { duration: 250 }, layout: { padding: { right: 60, top: ek.ust || 0 } }, ...secilebilir(liste),
        plugins: { legend: { display: veri.length > 1, position: 'top', align: 'start' }, ...ek.plugins },
        scales: { y: { stacked: !!ek.yigin, grid: { display: false }, ticks: { autoSkip: false, font: (c) => ({ size: liste.length > 12 ? 10 : 12, weight: liste[c.index]?.kod === k.kod ? 700 : 400 }) } }, x: { stacked: !!ek.yigin, beginAtZero: true, grace: ek.grace, ticks: { callback: ek.eksen || eksenFmt } } } },
    });
    const renk = (x) => (x.kod === k.kod ? R.mavi : R.gri);

    // 2) Bölgelerin büyümesi, Türkiye geneli çizgisiyle
    const bl = b.bolgeler, etki = bl.map((x) => (x.ek ? planli(x)[11] - x.seri[11] : 0));
    $('#' + id('bolgeBaslik')).textContent = `12 ayda büyüme: ${k.tur === 'il' ? 'bölgenin illeri' : 'bölgeler'} ve Türkiye geneli`;
    $('#' + id('bolgeAlt')).textContent = `% · kesikli çizgi: Türkiye geneli${soru === 'S4' ? ' · turuncu: planın eklediği büyüme' : ''} · ${altDuzey} seçmek için çubuğa tıklayın`;
    yatay('bolge', bl, [
      { label: 'E-ticaret büyümesi', data: bl.map((x) => x.seri[11]), backgroundColor: bl.map(renk), ...cubuk, maxBarThickness: 20 },
      ...(soru === 'S4' ? [{ label: 'Planın eklediği (puan)', data: etki, backgroundColor: R.tur, ...cubuk, maxBarThickness: 20 }] : []),
    ], { yigin: true, ust: 18, eksen: (v) => '%' + fmt(v, 0), plugins: {
      legend: { display: soru === 'S4', position: 'bottom' },
      degerEtiketi: { goster: true, yalnizca: soru === 'S4' ? 1 : 0, metin: (_, i) => yuzde(bl[i].seri[11] + etki[i]) },
      dikeyCizgi: { isaretler: [[b.turkiye[11], `Türkiye geneli %${fmt(b.turkiye[11])}`, R.metin]] },
      tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.datasetIndex ? '+' + fmt(c.raw, 2) : yuzde(c.raw)}` } } } });

    // 3) Planın bölgelere / illere dağılımı   4) Aynı plan diğer bölgelerde / illerde
    const kirilim = (cid, liste, baslik, alt) => {
      const kart = $('#' + id(cid + 'Kart'));
      kart.hidden = !liste.length;
      if (!liste.length) return;
      $('#' + id(cid + 'Baslik')).textContent = baslik; $('#' + id(cid + 'Alt')).textContent = alt;
      yatay(cid, liste, [
        { label: '6 ay', data: liste.map((x) => x.metrikler[m.anahtar][0]), backgroundColor: liste.map((x) => (x.kod === k.kod ? '#b9d6f6' : R.gri)), ...cubuk, borderSkipped: false, maxBarThickness: 10 },
        { label: '12 ay', data: liste.map((x) => x.metrikler[m.anahtar][1]), backgroundColor: liste.map((x) => (x.kod === k.kod ? R.mavi : R.tur)), ...cubuk, borderSkipped: false, maxBarThickness: 10 },
      ], { grace: '6%', plugins: { degerEtiketi: { goster: true, yalnizca: 1, metin: (v) => (v ? fmt(v, m.ondalik > 1 ? 1 : m.ondalik) : null) },
        legend: { position: 'top', align: 'start', labels: { generateLabels: () => [{ text: '6 ay', fillStyle: R.gri, strokeStyle: R.gri, pointStyle: 'rectRounded' }, { text: '12 ay', fillStyle: R.tur, strokeStyle: R.tur, pointStyle: 'rectRounded' },
          ...(liste.some((x) => x.kod === k.kod) ? [{ text: `Seçili: ${k.ad}`, fillStyle: R.mavi, strokeStyle: R.mavi, pointStyle: 'rectRounded' }] : [])] } },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw, isaret)}` } } } });
    };
    kirilim('dagilim', sn.dagilim, `Planın ${TR ? 'bölgelere' : 'illere'} dağılımı`, `${m.ad} · ${k.ad} planının ${TR ? 'bölge bölge' : 'il il'} sonucu`);
    kirilim('kiyas', sn.kiyas, `Aynı plan ${k.tur === 'il' ? 'bölgenin diğer illerinde' : 'diğer bölgelerde'} uygulansaydı`, `${m.ad} · oranlar aynı, adetler ${k.tur === 'il' ? 'ilin' : 'bölgenin'} büyüklüğüne göre ölçeklenir`);
    // Kartların tümü görünürse üçlü, biri gizliyse ikili düzen
    kutu.querySelector('.wi-bolge').classList.toggle('uc', sn.dagilim.length > 0 && sn.kiyas.length > 0);
    ['bolge', 'dagilim', 'kiyas'].forEach((x) => grafikler[id(x)]?.resize());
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
      const b = sn.ek.teslim;
      config = { type: 'bar', data: { labels: b.map((x) => x.ad.replace(' Anadolu', ' And.')), datasets: [
        { label: 'Bugün', data: b.map((x) => x.bugun), backgroundColor: R.gri, ...cubuk, maxBarThickness: 10 },
        { label: '6 ay', data: b.map((x) => x.ay6), backgroundColor: R.turAcik, ...cubuk, maxBarThickness: 10 },
        { label: '12 ay', data: b.map((x) => x.ay12), backgroundColor: R.tur, ...cubuk, maxBarThickness: 10 },
      ] }, options: { indexAxis: 'y', scales: { y: { grid: { display: false } }, x: { min: 0, ticks: { callback: (v) => v + ' sa' } } },
        plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw)} sa` } } } } };
    } else {
      config = { type: 'bar', data: { labels: ay, datasets: [
        { label: 'Birikimli net etki', data: a.map((x) => x.kumulatif), backgroundColor: a.map((x) => (x.kumulatif < 0 ? R.mavi : R.tur)), ...cubuk, borderSkipped: false },
      ] }, options: { layout: { padding: { top: 20 } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grace: '8%', ticks: { callback: eksenFmt } } },
        plugins: { legend: { display: false }, degerEtiketi: { goster: true, metin: (v, i) => (i === 5 || i === 11 ? fmt(v, 0) : null) }, tooltip: { callbacks: { label: (c) => `Birikimli net etki: ${fmt(c.raw, 0)} mn ₺` } } } } };
    }
    config.options = { layout: { padding: { top: 8 } }, animation: { duration: 250 }, ...config.options };
    grafikGuncelle(id('detay'), config);
  }

  // ---- Duyarlılık eğrisi ----
  let duyarSira = 0, duyarBekleyen = null;
  async function duyarHesapla() {
    const benim = ++duyarSira;
    const r = await istek('/senaryo/duyarlilik', 'POST', { soru, parametreler: durum.p, anahtar: durum.duyarParam, piyasa: durum.piyasa, kapsam: durum.kapsam });
    if (benim !== duyarSira) return;
    durum.duyar = r; duyarCiz();
  }
  const duyarGecikmeli = () => { clearTimeout(duyarBekleyen); duyarBekleyen = setTimeout(() => duyarHesapla().catch((e) => bildir(e.message)), 250); };
  function duyarCiz() {
    const r = durum.duyar; if (!r || !durum.sonuc || r.kapsam !== durum.kapsam) return;
    const m = secMetrik(), d = tanimlar.find((x) => x.anahtar === r.anahtar), isaret = ISARETLI.includes(m.anahtar);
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
    const r = await hesaplaApi(soru, durum.p, durum.kapsam);
    if (benim !== sira) return; // daha yeni bir istek var
    durum.sonuc = r;
    ciz(); duyarGecikmeli();
  }
  const hataYaz = (e) => bildir(e.message);
  const gecikmeli = () => { clearTimeout(bekleyen); bekleyen = setTimeout(() => hesapla().catch(hataYaz), 150); };
  // Parametreleri (ve istenirse kapsamı) uygular; verilmeyen kaydırıcılar o kapsamın varsayılanına döner
  async function uygula(p, piyasa, kapsam = durum.kapsam) {
    clearTimeout(bekleyen);
    if (!durum.ilk || kapsam !== durum.kapsam) {
      const benim = ++sira;
      const ilk = await hesaplaApi(soru, {}, kapsam);
      if (benim !== sira) return;
      kapsamKur(ilk);
    }
    durum.p = { ...varsayilan, ...p }; if (piyasa) durum.piyasa = piyasa;
    girdileriYaz(); await hesapla();
  }
  const kapsamSec = (kod) => uygula({}, null, kod).catch(hataYaz);

  kutu.addEventListener('input', (e) => {
    const g = e.target.closest('[data-p]'); if (!g) return;
    durum.p[g.dataset.p] = Number(g.value); degerleriYaz(); gecikmeli();
  });
  kutu.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.piy) { durum.piyasa = b.dataset.piy; ciz(); duyarGecikmeli(); }
    else if (b.dataset.duyar) { durum.duyarParam = b.dataset.duyar; ciz(); duyarHesapla().catch(hataYaz); }
    else if (b.dataset.kapsam) kapsamSec(b.dataset.kapsam);
    else if (b.dataset.hizli) { const [ad, p] = denemeler[Number(b.dataset.hizli)]; uygula(p).then(() => bildir(`Hızlı deneme: ${ad}`)).catch(hataYaz); }
  });
  $('#' + id('il'))?.addEventListener('change', (e) => { if (e.target.value) kapsamSec(e.target.value); });
  $('#' + id('sifirla')).addEventListener('click', () => uygula({}, 'baz').catch(hataYaz));

  // Senaryo olarak kaydet (Senaryo Karşılaştırma ekranında listelenir)
  const form = $('#' + id('form'));
  $('#' + id('kaydetAc')).addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) $('#' + id('ad')).focus(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await istek('/senaryolar', 'POST', { soru, ad: $('#' + id('ad')).value, piyasa_kodu: durum.piyasa, parametreler: durum.p, kapsam: durum.kapsam });
      form.hidden = true; $('#' + id('ad')).value = ''; bildir('Senaryo kaydedildi · Senaryo Karşılaştırma ekranında');
      karsilastirmaYenile();
    } catch (er) { bildir(er.message); }
  });

  // Karşılaştırma ekranından "Ekranda aç" ile gelen senaryo
  kararBarlari[soru] = { yukle: uygula };
  const bekleyenP = bekleyenYukleme[soru]; delete bekleyenYukleme[soru];
  await uygula(bekleyenP?.p || {}, bekleyenP?.piyasa, bekleyenP?.kapsam);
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
let karsilastirmaSoru = 'S1', karsilastirmaMetrik = {}, karsilastirmaKapsam = {}, seyirSecili = {};
const SORU_AD = { S1: 'Reklam Bütçesi', S2: 'Kampanya & Ödeme', S3: 'Lojistik & Gel-Al', S4: 'Satıcı & Komisyon' };
const SORU_SAYFA = { S1: 'butce', S2: 'kampanya', S3: 'lojistik', S4: 'satici' };
async function istek(yol, yontem, govde) {
  const r = await fetch('/api' + yol, { method: yontem, headers: { 'Content-Type': 'application/json' }, body: govde ? JSON.stringify(govde) : undefined });
  if (r.status === 401) { location.href = '/giris'; throw new Error('Oturum yok'); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.hata || 'Hata');
  return j;
}
const parametreOzeti = (x) => x.tanimlar.map((d) => `${kacis(d.ad.replace(/\s*\(.*\)/, ''))}: <b>${pFmt(d, x.parametreler[d.anahtar])}</b>`).join('<br>');
// Grafik etiketi: bölge / il senaryolarında yer adı da yazılır (adında zaten geçmiyorsa)
function senaryoEtiketi(s) {
  const ad = s.kapsam_kodu !== 'TR' && !s.ad.includes(s.kapsam_adi) ? `${s.kapsam_adi}: ${s.ad}` : s.ad;
  return ad.length > 30 ? ad.slice(0, 29) + '…' : ad;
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
  const tumu = await api('/senaryolar');
  const soruListe = tumu.filter((s) => s.soru === soru);
  // Bölge bazlı sorularda kapsam süzgeci: yalnızca kayıtlı senaryosu olan yerler
  const yerler = [...new Map(soruListe.map((s) => [s.kapsam_kodu, s.kapsam_adi]))];
  if (!yerler.some(([k]) => k === karsilastirmaKapsam[soru])) karsilastirmaKapsam[soru] = '';
  const kk = karsilastirmaKapsam[soru], liste = kk ? soruListe.filter((s) => s.kapsam_kodu === kk) : soruListe;
  $('#karsKapsam').hidden = yerler.length < 2;
  $('#karsKapsam').innerHTML = [['', 'Tümü'], ...yerler].map(([k, ad]) => `<button data-kk="${k}" class="${k === kk ? 'aktif' : ''}">${kacis(ad)}</button>`).join('');
  document.querySelectorAll('[data-kk]').forEach((b) => b.addEventListener('click', () => { karsilastirmaKapsam[soru] = b.dataset.kk; karsilastirmaYenile(); }));
  const metrikler = senaryoTanim.metrikler[soru].filter((m) => !m.kapsam || m.kapsam.includes('TR'));
  const mk = karsilastirmaMetrik[soru] || metrikler[0].anahtar;
  const m = metrikler.find((x) => x.anahtar === mk);
  kpiCiz('#karsKpi', [
    { etiket: 'Kayıtlı senaryo (tüm sorular)', deger: tumu.length, birim: 'senaryo', not: Object.keys(SORU_AD).map((s) => `${s}: ${tumu.filter((x) => x.soru === s).length}`).join(' · '), vurgu: true },
    { etiket: `${soru} için kayıtlı senaryo`, deger: liste.length, birim: 'senaryo', not: SORU_AD[soru] + (kk ? ` · ${kacis(liste[0].kapsam_adi)}` : '') },
    { etiket: 'Karşılaştırılan gösterge', deger: m.ad, metin: true, not: '6 ay ve 12 ay sonu tahmini · her senaryo kaydedildiği piyasa durumunda' },
  ]);
  $('#karsMetrik').innerHTML = metrikler.map((x) => `<button data-km="${x.anahtar}" class="${x.anahtar === mk ? 'aktif' : ''}">${kacis(x.ad)}</button>`).join('');
  document.querySelectorAll('[data-km]').forEach((b) => b.addEventListener('click', () => { karsilastirmaMetrik[soru] = b.dataset.km; karsilastirmaYenile(); }));
  $('#karsGrafikBaslik').textContent = `${m.ad} · 6 ay ve 12 ay`;
  grafik('gKars', {
    type: 'bar',
    data: { labels: liste.map(senaryoEtiketi), datasets: [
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
    { ad: 'Senaryo', f: (s) => `<b class="kb-ad">${kacis(s.ad)}</b><br>${senaryoTanim.bolgesel.includes(soru) ? `<span class="kapsam-rozet">${kacis(s.kapsam_adi)}</span> ` : ''}<small>${kacis(s.olusturan)} · ${kacis(s.tarih)} · ${kacis(PIYASA_AD[s.piyasa_kodu] || s.piyasa_kodu)} piyasa</small>` },
    { ad: 'Kaydırıcılar', f: (s) => `<small class="kb-ozet">${parametreOzeti(s)}</small>` },
    ...metrikler.map((x) => ({ ad: x.ad, s: 1, f: (s) => `<span class="iki-deger"><small>6 ay</small> ${mFmt(x, s.sonuc[x.anahtar][0], ISARETLI.includes(x.anahtar))}<br><small>12 ay</small> <b>${mFmt(x, s.sonuc[x.anahtar][1], ISARETLI.includes(x.anahtar))}</b></span>` })),
    { ad: '', f: (s) => `<span class="kb-islem"><button class="btn ikincil kucuk" data-ac="${s.id}">Ekranda aç</button>${s.silinebilir ? `<button class="btn ikincil kucuk sil" data-sil="${s.id}" title="Sil">✕</button>` : ''}</span>` },
  ], liste);
  if (!liste.length) $('#karsTablo').innerHTML = `<tbody><tr><td class="bos-satir">Bu soru için kayıtlı senaryo yok. ${SORU_AD[soru]} ekranının What-if bölümünden “Senaryo olarak kaydet” ile ekleyebilirsiniz.</td></tr></tbody>`;
  document.querySelectorAll('#karsTablo [data-ac]').forEach((b) => b.addEventListener('click', () => {
    const s = liste.find((x) => x.id === Number(b.dataset.ac));
    if (kararBarlari[soru]) kararBarlari[soru].yukle(s.parametreler, s.piyasa_kodu, s.kapsam_kodu).catch((e) => bildir(e.message)); else bekleyenYukleme[soru] = { p: s.parametreler, piyasa: s.piyasa_kodu, kapsam: s.kapsam_kodu };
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
const ORAN_METRIK = ['roas', 'anadolu_ek_payi'];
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
  $('#karsSeyirSec').innerHTML = liste.map((x) => `<button data-seyir="${x.id}" class="${x.id === s.id ? 'aktif' : ''}">${kacis(senaryoEtiketi(x))}</button>`).join('');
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
  $('#karsAralikAlt').textContent = `${m.ad} · 12 ay sonu · çubuk: Kötümser – İyimser piyasa aralığı · siyah çizgi: senaryonun kaydedildiği piyasa durumu`;
  grafik('gKarsAralik', {
    type: 'bar',
    data: { labels: liste.map(senaryoEtiketi), datasets: [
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
