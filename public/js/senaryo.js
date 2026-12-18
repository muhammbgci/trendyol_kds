/* =====================================================================
 * Trendyol KDS - Karar barı (6 ay / 12 ay tahmini)
 * Her karar ekranının altında ayrı, küçük bir bölüm: yönetici 2-3 kaydırıcıyı
 * oynatır, 3 karar metriğinin 6 ay ve 12 ay sonundaki tahmini değişir.
 * Kaydedilen senaryolar Senaryo Karşılaştırma ekranında yan yana gösterilir.
 * Panel bir seçeneği önermez; kararı yönetici verir.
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

/**
 * Karar barını bir ekrana yerleştirir.
 * Gösterilen piyasa senaryosu: Baz. Grafik, varsayılan değerlerle seçilen değerleri karşılaştırır.
 */
async function kararBari(hedef, soru) {
  const t = await tanimAl();
  const kutu = document.querySelector(hedef);
  const tanimlar = t.parametreler.filter((d) => d.soru === soru);
  const varsayilan = Object.fromEntries(t.parametreler.filter((d) => d.soru === soru || d.soru === 'ORTAK').map((d) => [d.anahtar, Number(d.varsayilan)]));
  const metrikler = t.metrikler[soru];
  const durum = { p: { ...varsayilan }, metrik: metrikler[0].anahtar, sonuc: null, ilk: null };
  const id = (x) => `kb${soru}_${x}`;

  const kontrol = (d) => d.tip === 'kategori'
    ? `<label class="kb-param"><span>${kacis(d.ad)}</span>
        <select data-p="${d.anahtar}">${t.kategoriler.map((k) => `<option value="${k.id}">${kacis(k.ad)}</option>`).join('')}</select></label>`
    : `<label class="kb-param" title="${kacis(d.aciklama || '')}"><span>${kacis(d.ad)}<b data-deger="${d.anahtar}"></b></span>
        <input type="range" data-p="${d.anahtar}" min="${d.min_deger}" max="${d.max_deger}" step="${d.adim}"></label>`;

  kutu.innerHTML = `
  <div class="kart karar-bari">
    <div class="kart-ust">
      <div><h3>Karar barı · 6 ay / 12 ay tahmini</h3><p class="kart-alt" id="${id('donem')}"></p></div>
      <div class="kb-butonlar">
        <form class="kb-kaydet" id="${id('form')}" hidden><input id="${id('ad')}" maxlength="80" placeholder="Senaryo adı" required><button class="btn kucuk" type="submit">Kaydet</button></form>
        <button class="btn ikincil kucuk" id="${id('kaydetAc')}">Senaryo olarak kaydet</button>
        <button class="btn ikincil kucuk" id="${id('sifirla')}">Sıfırla</button>
      </div>
    </div>
    <div class="kb-duzen">
      <div class="kb-kontrol">${tanimlar.map(kontrol).join('')}</div>
      <div class="kb-metrikler" id="${id('metrik')}"></div>
      <div class="kb-grafik"><div class="grafik-kutu"><canvas id="${id('bar')}"></canvas></div></div>
    </div>
    <p class="kb-not">Baz piyasa senaryosu: reel büyüme %10, enflasyon %24,1 (TCMB Aralık 2026 beklentisi). Tahminler model varsayımlarına dayanır; panel bir seçeneği önermez, kararı yönetici verir.</p>
  </div>`;

  const girdiler = kutu.querySelectorAll('[data-p]');
  const degerleriYaz = () => tanimlar.forEach((d) => { const b = kutu.querySelector(`[data-deger="${d.anahtar}"]`); if (b) b.textContent = pFmt(d, durum.p[d.anahtar]); });
  const girdileriYaz = () => { girdiler.forEach((g) => { g.value = durum.p[g.dataset.p]; }); degerleriYaz(); };

  function ciz() {
    const r = durum.sonuc, baz = r.sonuclar.baz.metrikler, ilk = durum.ilk.sonuclar.baz.metrikler;
    $('#' + id('donem')).textContent = `Kaydırıcıları oynatın · 6 ay = ${r.donem.alti} sonu, 12 ay = ${r.donem.son} sonu`;
    $('#' + id('metrik')).innerHTML = metrikler.map((m) => {
      const v = baz[m.anahtar], fark = v[1] - ilk[m.anahtar][1], isaret = ISARETLI.includes(m.anahtar);
      return `<button class="kb-metrik ${m.anahtar === durum.metrik ? 'secili' : ''}" data-m="${m.anahtar}">
        <span class="ad">${kacis(m.ad)}</span>
        <span class="iki"><span><small>6 ay</small><b>${mFmt(m, v[0], isaret)}</b></span><span><small>12 ay</small><b>${mFmt(m, v[1], isaret)}</b></span></span>
        <span class="fark">${Math.abs(fark) < 10 ** -m.ondalik / 2 ? 'Varsayılan değerlerle' : `Varsayılana göre (12 ay): ${mFmt(m, fark, true)}`}</span>
      </button>`;
    }).join('');
    kutu.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { durum.metrik = b.dataset.m; ciz(); }));
    const m = metrikler.find((x) => x.anahtar === durum.metrik);
    const sifirsiz = m.anahtar === 'tr_teslim';
    const config = {
      type: 'bar',
      data: { labels: ['6 ay', '12 ay'], datasets: [
        { label: 'Varsayılan', data: ilk[m.anahtar], backgroundColor: R.gri, ...cubuk, borderSkipped: false, maxBarThickness: 38 },
        { label: 'Seçiminiz', data: baz[m.anahtar], backgroundColor: R.tur, ...cubuk, borderSkipped: false, maxBarThickness: 38 },
      ] },
      options: { layout: { padding: { top: 20 } }, animation: { duration: 250 },
        plugins: { legend: { position: 'top', align: 'start' }, title: { display: true, text: m.ad, align: 'start', font: { weight: 600 } },
          degerEtiketi: { goster: true, metin: (v) => fmt(v, m.ondalik) }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${mFmt(m, c.raw)}` } } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: !sifirsiz, ticks: { callback: (v) => fmt(v, sifirsiz ? 1 : 0) } } } },
    };
    const g = grafikler[id('bar')];
    if (g) { g.data = config.data; g.options = config.options; g.update(); } else grafik(id('bar'), config);
  }

  let bekleyen = null, sira = 0;
  async function hesapla() {
    const benim = ++sira;
    const r = await hesaplaApi(soru, durum.p);
    if (benim !== sira) return; // daha yeni bir istek var
    durum.sonuc = r;
    if (!durum.ilk) durum.ilk = r;
    ciz();
  }
  const gecikmeli = () => { clearTimeout(bekleyen); bekleyen = setTimeout(() => hesapla().catch((e) => bildir(e.message)), 150); };
  girdiler.forEach((g) => g.addEventListener('input', async () => {
    durum.p[g.dataset.p] = Number(g.value); degerleriYaz();
    // S5: kategori değişince karşılaştırma o kategorinin varsayılan değerleriyle yapılır
    if (g.dataset.p === 'kategori_id') durum.ilk = await hesaplaApi(soru, { ...varsayilan, kategori_id: Number(g.value) });
    gecikmeli();
  }));
  $('#' + id('sifirla')).addEventListener('click', () => { durum.p = { ...varsayilan }; durum.ilk = null; girdileriYaz(); hesapla(); });

  // Senaryo olarak kaydet (Senaryo Karşılaştırma ekranında listelenir)
  const form = $('#' + id('form'));
  $('#' + id('kaydetAc')).addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) $('#' + id('ad')).focus(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await istek('/senaryolar', 'POST', { soru, ad: $('#' + id('ad')).value, piyasa_kodu: 'baz', parametreler: durum.p });
      form.hidden = true; $('#' + id('ad')).value = ''; bildir('Senaryo kaydedildi · Senaryo Karşılaştırma ekranında');
      karsilastirmaYenile();
    } catch (er) { bildir(er.message); }
  });

  // Karşılaştırma ekranından "Ekranda aç" ile gelen parametreler
  // Karşılaştırma her zaman varsayılan değerlerle yapılır (S5'te aynı kategorinin varsayılanıyla)
  const varsayilanSonuc = (p) => hesaplaApi(soru, { ...varsayilan, ...(p.kategori_id ? { kategori_id: p.kategori_id } : {}) });
  kararBarlari[soru] = { yukle: async (p) => { durum.p = { ...varsayilan, ...p }; durum.ilk = await varsayilanSonuc(durum.p); girdileriYaz(); hesapla(); } };
  const bekleyenP = bekleyenYukleme[soru];
  if (bekleyenP) { delete bekleyenYukleme[soru]; durum.p = { ...varsayilan, ...bekleyenP }; durum.ilk = await varsayilanSonuc(durum.p); }
  girdileriYaz();
  await hesapla();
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
    { etiket: 'Karşılaştırılan gösterge', deger: m.ad, metin: true, not: '6 ay ve 12 ay sonu tahmini · Baz piyasa senaryosu' },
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
  tabloCiz('#karsTablo', [
    { ad: 'Senaryo', f: (s) => `<b class="kb-ad">${kacis(s.ad)}</b><br><small>${kacis(s.olusturan)} · ${kacis(s.tarih)}</small>` },
    { ad: 'Kaydırıcılar', f: (s) => `<small class="kb-ozet">${parametreOzeti(soru, s.parametreler)}</small>` },
    ...metrikler.map((x) => ({ ad: x.ad, s: 1, f: (s) => `<span class="iki-deger"><small>6 ay</small> ${mFmt(x, s.sonuc[x.anahtar][0], ISARETLI.includes(x.anahtar))}<br><small>12 ay</small> <b>${mFmt(x, s.sonuc[x.anahtar][1], ISARETLI.includes(x.anahtar))}</b></span>` })),
    { ad: '', f: (s) => `<span class="kb-islem"><button class="btn ikincil kucuk" data-ac="${s.id}">Ekranda aç</button>${s.silinebilir ? `<button class="btn ikincil kucuk sil" data-sil="${s.id}" title="Sil">✕</button>` : ''}</span>` },
  ], liste);
  if (!liste.length) $('#karsTablo').innerHTML = `<tbody><tr><td class="bos-satir">Bu soru için kayıtlı senaryo yok. ${SORU_AD[soru]} ekranının altındaki karar barından “Senaryo olarak kaydet” ile ekleyebilirsiniz.</td></tr></tbody>`;
  document.querySelectorAll('#karsTablo [data-ac]').forEach((b) => b.addEventListener('click', () => {
    const s = liste.find((x) => x.id === Number(b.dataset.ac));
    if (kararBarlari[soru]) kararBarlari[soru].yukle(s.parametreler); else bekleyenYukleme[soru] = s.parametreler;
    bolumAc(SORU_SAYFA[soru]);
    setTimeout(() => document.getElementById('kb-' + soru)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 600);
    bildir(`“${s.ad}” karar barına yüklendi`);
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
