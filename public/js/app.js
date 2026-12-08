/* ==========================================================
   Trendyol KDS - Taktik karar paneli istemcisi (v2)
   Tek bir seçim durumu (Türkiye / bölge / il) tüm ekranları yönetir:
   haritaya, tabloya, grafiğe veya bölge çipine tıklamak her şeyi günceller.
   ========================================================== */
(() => {
  // ---------------- Yardımcılar ----------------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const nf = (v, b = 0) => (v == null || Number.isNaN(v) ? '-' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: b, maximumFractionDigits: b }));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const AYLAR_UZUN = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const css = getComputedStyle(document.documentElement);
  const R = (n) => css.getPropertyValue(n).trim();
  const RENK = { s1: R('--s1') || '#257de0', s2: R('--s2') || '#f47230', s3: R('--s3') || '#00b894', s4: R('--s4') || '#f2a600', s7: '#6a4ce2', turuncu: R('--turuncu') || '#f27a1a', koyu: '#d4620a', acik: '#f9b880', gri: '#c3c7d4', metin2: R('--metin-2') };
  const RAMPA = ['#fde3cc', '#f9b880', '#f48c3e', '#d4620a', '#8f3e05'];
  const SEG_RENK = { 'Yıldız Pazar': RENK.s1, 'Yükselen Pazar': RENK.s2, 'Kale Pazar': RENK.s7, 'Niş Pazar': RENK.s3 };
  const SEG_SIRA = ['Yıldız Pazar', 'Kale Pazar', 'Yükselen Pazar', 'Niş Pazar'];
  const BUYUKSEHIR = [34, 6, 35];
  const TR_BUYUME = 52.2, TR_TESLIM = 42.2;
  const alfa = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  async function api(url, ayar = {}) {
    const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...ayar });
    if (r.status === 401) { location.href = '/giris'; throw new Error('Oturum kapalı'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.hata || 'İstek başarısız');
    return d;
  }
  function toast(m) {
    const t = $('#toast'); t.textContent = m; t.classList.add('goster');
    clearTimeout(t._z); t._z = setTimeout(() => t.classList.remove('goster'), 2600);
  }
  const gecikmeli = (fn, ms = 160) => { let z; return (...a) => { clearTimeout(z); z = setTimeout(() => fn(...a), ms); }; };
  // Çeyreklik sınıflandırma: çarpık dağılımda (İstanbul) haritanın okunabilir kalması için
  function sinifla(degerler, n = 5) {
    const s = [...degerler].sort((a, b) => a - b);
    const esikler = Array.from({ length: n - 1 }, (_, k) => s[Math.floor(((k + 1) * s.length) / n)]);
    return { esikler, sinif: (v) => esikler.filter((e) => v >= e).length };
  }
  function lejantCiz(el, esikler, bicim, birim = '') {
    const sinirlar = [null, ...esikler, null];
    el.innerHTML = RAMPA.map((r, k) => {
      const alt = sinirlar[k], ust = sinirlar[k + 1];
      const t = alt == null ? `< ${bicim(ust)}` : ust == null ? `≥ ${bicim(alt)}` : `${bicim(alt)}–${bicim(ust)}`;
      return `<span style="display:inline-flex;align-items:center;gap:5px"><i class="renk-nokta" style="background:${r};margin:0"></i>${t}${birim}</span>`;
    }).join('');
  }
  const segRozet = (s) => `<span class="rozet" style="background:${alfa(SEG_RENK[s], 0.13)};color:#191c2b"><i class="renk-nokta" style="background:${SEG_RENK[s]}"></i>${esc(s)}</span>`;
  const oncelikRozet = (o) => `<span class="oncelik ${o === 'Yüksek' ? 'yuksek' : o === 'Orta' ? 'orta' : 'dusuk'}">${o} öncelik</span>`;
  const veriRozet = (tur) => (tur === 'resmi' ? '<span class="rozet yesil">resmi veri</span>' : '<span class="rozet gri">tahmini veri</span>');

  // ---------------- Chart.js varsayılanları ve eklentiler ----------------
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 12;
  Chart.defaults.color = RENK.metin2;
  Chart.defaults.borderColor = '#eef0f5';
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 8;
  Chart.defaults.plugins.legend.labels.boxHeight = 8;
  Chart.defaults.plugins.tooltip.backgroundColor = '#141a33';
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 8;
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.elements.bar.borderRadius = 4;
  Chart.defaults.elements.line.borderWidth = 2;
  Chart.defaults.elements.point.hoverRadius = 7;
  Chart.defaults.animation.duration = 350;
  // Lejant rengi dataset.renk'ten gelir (soluk noktalar lejantı soldurmasın)
  const orjLejant = Chart.defaults.plugins.legend.labels.generateLabels;
  Chart.defaults.plugins.legend.labels.generateLabels = (chart) => orjLejant(chart).map((l) => {
    const ds = chart.data.datasets[l.datasetIndex];
    if (ds && ds.renk) { l.fillStyle = ds.renk; l.strokeStyle = ds.renk; }
    return l;
  });

  // dataset.etiketler: noktanın yanına seçici doğrudan etiket
  const etiketEklentisi = {
    id: 'dogrudanEtiket',
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      chart.data.datasets.forEach((ds, di) => {
        if (!ds.etiketler || !chart.isDatasetVisible(di)) return;
        chart.getDatasetMeta(di).data.forEach((el, i) => {
          const t = ds.etiketler[i];
          if (!t) return;
          ctx.save();
          ctx.font = '600 11px ' + Chart.defaults.font.family;
          ctx.fillStyle = '#191c2b';
          ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
          const r = (el.options && el.options.radius) || 4;
          let x = el.x + r + 4, y = el.y;
          ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          if (ds.etiketUst) { ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; x = el.x; y = el.y - r - 3; }
          ctx.strokeText(t, x, y); ctx.fillText(t, x, y);
          ctx.restore();
        });
      });
    },
  };
  // Dörtlü matris çizgileri ve çeyrek adları: { x, y, etiketler: [sağ üst, sol üst, sağ alt, sol alt] }
  const ceyrekEklentisi = {
    id: 'ceyrek',
    beforeDatasetsDraw(chart, _, o) {
      if (!o || o.x == null) return;
      const { ctx, chartArea: a, scales } = chart;
      const x = scales.x.getPixelForValue(o.x), y = scales.y.getPixelForValue(o.y);
      const et = o.etiketler || ['YILDIZ', 'NAKİT ÜRETİCİ', 'HIZLI BÜYÜYEN', 'İZLENECEK'];
      ctx.save();
      ctx.fillStyle = 'rgba(242,122,26,.06)';
      ctx.fillRect(x, a.top, a.right - x, y - a.top);
      ctx.strokeStyle = '#c3c7d4'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '700 10.5px ' + Chart.defaults.font.family; ctx.fillStyle = '#8b90a3';
      ctx.textAlign = 'right'; ctx.fillText(et[0], a.right - 8, a.top + 14);
      ctx.textAlign = 'left'; ctx.fillText(et[1], a.left + 8, a.top + 14);
      ctx.textAlign = 'right'; ctx.fillText(et[2], a.right - 8, a.bottom - 8);
      ctx.textAlign = 'left'; ctx.fillText(et[3], a.left + 8, a.bottom - 8);
      ctx.restore();
    },
  };
  // y = x köşegeni (satıcı grafiği)
  const kosegenEklentisi = {
    id: 'kosegen',
    beforeDatasetsDraw(chart, _, o) {
      if (!o || !o.aktif) return;
      const { ctx, scales } = chart;
      const mn = Math.max(scales.x.min, scales.y.min), mx = Math.min(scales.x.max, scales.y.max);
      ctx.save(); ctx.strokeStyle = '#c3c7d4'; ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(scales.x.getPixelForValue(mn), scales.y.getPixelForValue(mn));
      ctx.lineTo(scales.x.getPixelForValue(mx), scales.y.getPixelForValue(mx));
      ctx.stroke();
      ctx.fillStyle = '#8b90a3'; ctx.font = '11px ' + Chart.defaults.font.family;
      ctx.fillText('satıcı payı = üretim payı', scales.x.getPixelForValue(mx) - 140, scales.y.getPixelForValue(mx) + 16);
      ctx.restore();
    },
  };
  // Yatay çubuk grafikte referans çizgisi: { deger, etiket }
  const referansEklentisi = {
    id: 'referans',
    afterDatasetsDraw(chart, _, o) {
      if (!o || o.deger == null) return;
      const { ctx, chartArea: a, scales } = chart;
      const x = scales.x.getPixelForValue(o.deger);
      ctx.save(); ctx.strokeStyle = '#141a33'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.stroke();
      if (o.etiket) { ctx.setLineDash([]); ctx.fillStyle = '#141a33'; ctx.font = '600 10.5px ' + Chart.defaults.font.family; ctx.textAlign = 'center'; ctx.fillText(o.etiket, x, a.top - 4); }
      ctx.restore();
    },
  };
  Chart.register(etiketEklentisi, ceyrekEklentisi, kosegenEklentisi, referansEklentisi);

  // Aynı türdeki grafik yerinde güncellenir (seçim değiştikçe akıcı geçiş)
  const grafikler = {};
  function grafik(id, ayar) {
    const g = grafikler[id];
    if (g && g.config.type === ayar.type) {
      g.data = ayar.data; g.options = ayar.options || {}; g.update();
      return g;
    }
    if (g) g.destroy();
    grafikler[id] = new Chart(document.getElementById(id), ayar);
    return grafikler[id];
  }

  // ---------------- Global durum ----------------
  let GEO = null, ILLER = [], ILMAP = {}, ESIK = null, SEGMENTLER = {}, BOLGELER = [];
  let BUTCE_VARSAYILAN = null; // 500 mn ₺, varsayılan ağırlıklar
  const S = { plaka: null, bolge: null };
  let AKTIF = 'merkez';

  const aktifBolge = () => (S.plaka ? ILMAP[S.plaka].bolge : S.bolge);
  const kapsamda = (bolge, plaka) => (S.plaka ? (plaka != null ? plaka === S.plaka : bolge === ILMAP[S.plaka].bolge) : !S.bolge || bolge === S.bolge);
  const bolgeKapsami = (bolge) => !aktifBolge() || bolge === aktifBolge();
  const secimSorgu = () => (S.plaka ? `plaka=${S.plaka}` : S.bolge ? `bolge=${encodeURIComponent(S.bolge)}` : '');
  const kapsamAdi = () => (S.plaka ? ILMAP[S.plaka].ad : S.bolge ? S.bolge + ' bölgesi' : 'Türkiye');

  function secimYap(yeni) {
    S.plaka = yeni.plaka || null;
    S.bolge = S.plaka ? null : yeni.bolge || null;
    hashYaz();
    secimCubugu();
    ciz();
  }
  function ilTikla(plaka) {
    plaka = Number(plaka);
    if (S.plaka === plaka) secimYap({ bolge: ILMAP[plaka].bolge }); // seçili ile tekrar tıklayınca bölgeye çık
    else secimYap({ plaka });
  }
  function hashYaz() {
    const q = secimSorgu();
    history.replaceState(null, '', '#' + AKTIF + (q ? '?' + q : ''));
  }
  function secimCubugu() {
    const b = aktifBolge();
    const parca = [`<button data-git="tr" class="${!b ? 'son' : ''}">Türkiye</button>`];
    if (b) parca.push('<span class="ok">›</span>', `<button data-git="bolge" class="${S.plaka ? '' : 'son'}">${esc(b)}</button>`);
    if (S.plaka) parca.push('<span class="ok">›</span>', `<button class="son" data-git="il">${esc(ILMAP[S.plaka].ad)}</button>`);
    $('#kirinti').innerHTML = parca.join('');
    $$('#kirinti button').forEach((x) => x.addEventListener('click', () => {
      if (x.dataset.git === 'tr') secimYap({});
      else if (x.dataset.git === 'bolge') secimYap({ bolge: b });
    }));
    $('#bolgeCipler').innerHTML = [`<button class="cip ${!b ? 'aktif' : ''}" data-b="">Tüm Türkiye</button>`]
      .concat(BOLGELER.map((x) => `<button class="cip ${b === x ? 'aktif' : ''}" data-b="${esc(x)}">${esc(x)}</button>`)).join('');
    $$('#bolgeCipler .cip').forEach((x) => x.addEventListener('click', () => secimYap(x.dataset.b ? { bolge: x.dataset.b } : {})));
    $('#ilSec').value = S.plaka ? String(S.plaka) : '';
  }

  // Harita yardımcıları
  function yeniHarita(svgId, ipucu) {
    return Harita.ciz($('#' + svgId), GEO, { ipucu, tikla: (p) => ilTikla(p.plaka) });
  }
  function haritaSecim(h) {
    h.sec(S.plaka);
    const b = aktifBolge();
    h.soluklastir(b ? (p) => ILMAP[p.plaka].bolge !== b : null);
  }
  // Etiket: Türkiye görünümünde büyük iller, bölge görünümünde bölgedeki iller
  function haritaEtiket(h, ekKosul = () => false) {
    const b = aktifBolge();
    h.etiketle((p) => {
      const i = ILMAP[p.plaka];
      if (i.plaka === S.plaka) return i.ad;
      if (b) return i.bolge === b && (i.alici_payi >= 0.55 || ekKosul(i)) ? i.ad : '';
      return i.alici_payi >= 1.6 || ekKosul(i) ? i.ad : '';
    });
  }
  const ipucuSatir = (et, v) => `<div class="satir"><span>${et}</span><span>${v}</span></div>`;
  const tikIpucu = '<div style="margin-top:6px;opacity:.7;font-size:11px">Tıklayın: bu ile göre karar önerileri</div>';

  // Tablo satırlarını tıklanabilir yapar
  function satirTiklama(tbody) {
    $$('tr[data-plaka]', tbody).forEach((tr) => tr.addEventListener('click', () => ilTikla(tr.dataset.plaka)));
    const sec = $('tr.secili-satir', tbody);
    const kutu = tbody.closest('.tablo-kutu');
    // Yalnızca tablo kutusunu kaydır (sayfa yerinde kalsın)
    if (sec && kutu) kutu.scrollTop += sec.getBoundingClientRect().top - kutu.getBoundingClientRect().top - kutu.clientHeight / 2;
  }
  const satirAc = (plaka) => `<tr class="tikla ${plaka === S.plaka ? 'secili-satir' : ''}" data-plaka="${plaka}">`;
  // Saçılım grafiğinde noktaya tıklama -> il seçimi
  const noktaTikla = (_, el, chart) => { if (el.length) { const d = chart.data.datasets[el[0].datasetIndex].data[el[0].index]; if (d && d.plaka) ilTikla(d.plaka); } };
  const imlec = (e, el) => { e.native.target.style.cursor = el.length ? 'pointer' : 'default'; };

  // ---------------- Gezinme ----------------
  function bolumAc(ad) {
    if (!CIZ[ad]) ad = 'merkez';
    AKTIF = ad;
    $$('.menu-ogesi[data-bolum]').forEach((b) => b.classList.toggle('aktif', b.dataset.bolum === ad));
    $$('.bolum').forEach((b) => b.classList.toggle('aktif', b.id === 'bolum-' + ad));
    hashYaz();
    window.scrollTo(0, 0);
    ciz();
  }
  function ciz() { CIZ[AKTIF]().catch((e) => { console.error(e); toast(e.message); }); }
  $$('.menu-ogesi[data-bolum]').forEach((b) => b.addEventListener('click', () => bolumAc(b.dataset.bolum)));
  $('#cikisBtn').addEventListener('click', async () => { await api('/auth/cikis', { method: 'POST' }); location.href = '/giris'; });
  $('#yazdirBtn').addEventListener('click', () => window.print());
  $('#ilSec').addEventListener('change', (e) => secimYap(e.target.value ? { plaka: Number(e.target.value) } : aktifBolge() ? { bolge: aktifBolge() } : {}));

  // Kaynaklar penceresi
  let kaynakYuklendi = false;
  $('#kaynakAc').addEventListener('click', async () => {
    $('#kaynakModal').classList.add('acik');
    if (kaynakYuklendi) return;
    const k = await api('/api/kaynaklar');
    kaynakYuklendi = true;
    $('#kaynakListe').innerHTML = k.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.ad)}</a><br><small style="color:var(--metin-3)">${esc(x.kullanim)}</small></li>`).join('');
  });
  $('#kaynakKapat').addEventListener('click', () => $('#kaynakModal').classList.remove('acik'));
  $('#kaynakModal').addEventListener('click', (e) => { if (e.target.id === 'kaynakModal') $('#kaynakModal').classList.remove('acik'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#kaynakModal').classList.remove('acik'); });

  const IKON = {
    para: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
    kamyon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
    magaza: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l1-5h16l1 5M3 9h18v11H3zM9 20v-6h6v6"/></svg>',
    takvim: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    hedef: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
    kutu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 12l9-5M12 12v10M12 12L3 7"/></svg>',
    saat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    konum: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    grafik: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18M7 14l4-4 4 4 5-6"/></svg>',
    kisi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 12 0v2"/></svg>',
  };
  // KPI kartı; fark: TR'ye göre karşılaştırma (iyi/kötü yönü)
  function kpiKart({ ikon, etiket, deger, birim = '', alt = '', kucuk = true }) {
    return `<div class="kart kpi ${kucuk ? 'kucuk' : ''}"><div class="etiket"><span class="ikon">${IKON[ikon]}</span>${etiket}</div>
      <div class="deger">${deger}<small>${birim}</small></div><div class="kiyas">${alt}</div></div>`;
  }
  function fark(deger, tr, { ters = false, birim = '', b = 1, etiket = 'TR', trBicim = null } = {}) {
    const d = deger - tr;
    if (Math.abs(d) < 10 ** -b / 2) return 'Türkiye ortalamasında';
    const iyi = ters ? d < 0 : d > 0;
    return `<b class="${iyi ? 'iyi' : 'kotu'}">${d > 0 ? '▲' : '▼'} ${nf(Math.abs(d), b)}${birim}</b> · ${etiket} ${trBicim ? trBicim(tr) : nf(tr, b) + birim}`;
  }

  // ======================================================================
  // KARAR MERKEZİ
  // ======================================================================
  const M_METRIK = {
    segment: { ad: 'Pazar segmenti: büyüklük × büyüme (medyan eşikleri)' },
    alici_payi: { ad: 'Pazar payı (%) · ilk 9 il ETBİS, diğerleri tahmin', bicim: (v) => nf(v, v < 1 ? 2 : 1), birim: '%' },
    buyume_orani: { ad: 'Yıllık büyüme (%) · tahmin, Türkiye ortalaması %52,2', bicim: (v) => nf(v, 0), birim: '%' },
    kisi_basi_tl: { ad: 'Kişi başı e-ticaret harcaması (₺) · 2025', bicim: (v) => nf(v / 1000, 0) + ' bin', birim: ' ₺' },
    ort_teslim_saat: { ad: 'Ortalama teslim süresi (saat) · Türkiye ortalaması 42,2', bicim: (v) => nf(v, 0), birim: ' sa' },
    butce: { ad: 'Önerilen reklam bütçesi (mn ₺) · 500 mn ₺ varsayılan senaryo', bicim: (v) => nf(v, 1), birim: ' mn' },
  };
  let mHarita = null, mMetrik = 'segment', mSayac = 0;
  const butceDegeri = (plaka) => BUTCE_VARSAYILAN?.map[plaka]?.butce_milyon_tl ?? 0;

  function merkezHaritaBoya() {
    const m = mMetrik;
    if (m === 'segment') {
      mHarita.boya((p) => SEG_RENK[ILMAP[p.plaka].segment]);
      $('#mLejant').innerHTML = SEG_SIRA.map((s) => `<span style="display:inline-flex;align-items:center;gap:5px"><i class="renk-nokta" style="background:${SEG_RENK[s]};margin:0"></i>${s} <small style="color:var(--metin-3)">(${ILLER.filter((i) => i.segment === s).length})</small></span>`).join('');
    } else {
      const deger = (i) => (m === 'butce' ? butceDegeri(i.plaka) : i[m]);
      const { esikler, sinif } = sinifla(ILLER.map(deger));
      mHarita.boya((p) => RAMPA[sinif(deger(ILMAP[p.plaka]))]);
      lejantCiz($('#mLejant'), esikler, M_METRIK[m].bicim, M_METRIK[m].birim);
    }
    $('#mHaritaAlt').textContent = M_METRIK[m].ad + ' · ile tıklayın, tüm öneriler değişir';
    haritaEtiket(mHarita);
    haritaSecim(mHarita);
  }

  async function merkezIlk() {
    if (mHarita) return;
    mHarita = yeniHarita('mHarita', (p) => {
      const i = ILMAP[p.plaka];
      return `<b>${esc(i.ad)}</b> <small style="opacity:.7">${esc(i.bolge)}</small>${ipucuSatir('Segment', esc(i.segment))}${ipucuSatir('Pazar payı', '%' + nf(i.alici_payi, 2))}${ipucuSatir('Büyüme', '%' + nf(i.buyume_orani, 1))}${ipucuSatir('Teslim', nf(i.ort_teslim_saat, 1) + ' sa')}${ipucuSatir('Önerilen bütçe', nf(butceDegeri(i.plaka), 1) + ' mn ₺')}${tikIpucu}`;
    });
    $$('#mMetrik button').forEach((b) => b.addEventListener('click', () => {
      $$('#mMetrik button').forEach((x) => x.classList.toggle('aktif', x === b));
      mMetrik = b.dataset.m; merkezHaritaBoya();
    }));
  }

  async function merkezCiz() {
    await merkezIlk();
    merkezHaritaBoya();
    const sayac = ++mSayac;
    const [p, tablo] = await Promise.all([
      api('/api/karar?' + secimSorgu()),
      S.plaka ? api('/api/karar?bolge=' + encodeURIComponent(ILMAP[S.plaka].bolge)) : null,
    ]);
    if (sayac !== mSayac) return; // daha yeni bir seçim yapıldı
    const k = p.kpi, tr = p.tr;

    // Başlık
    $('#mBaslikTur').textContent = p.tur === 'il' ? `İl görünümü · ${p.bolge} bölgesi` : p.tur === 'bolge' ? `Bölge görünümü · ${k.il_sayisi} il` : 'Ulusal görünüm · 81 il';
    $('#mBaslik').textContent = p.ad;
    const roz = [];
    if (p.segment) roz.push(segRozet(p.segment.ad));
    if (p.veri_turu) roz.push(veriRozet(p.veri_turu));
    if (p.favori) roz.push(`<span class="rozet mavi">Bölgenin favorisi: ${esc(p.favori.urun)}</span>`);
    if (p.segment?.lojistik_darbogaz) roz.push('<span class="rozet kirmizi">Lojistik darboğaz (>55 sa)</span>');
    if (p.tur !== 'il') roz.push(...SEG_SIRA.filter((s) => p.segment_dagilimi[s]).map((s) => `<span class="rozet gri"><i class="renk-nokta" style="background:${SEG_RENK[s]}"></i>${p.segment_dagilimi[s]} ${s.split(' ')[0]}</span>`));
    $('#mRozetler').innerHTML = roz.join('');
    $('#mStrateji').innerHTML = p.segment
      ? `<div class="kart-alt" style="margin:0">Önerilen strateji</div><b style="font-size:17px">${esc(p.segment.strateji)}</b><div style="font-size:12.5px;color:var(--metin-2);margin-top:2px">${esc(p.segment.aciklama)}</div>`
      : `<div class="kart-alt" style="margin:0">Karar özeti</div><b style="font-size:17px">${p.aksiyonlar.filter((a) => a.oncelik === 'Yüksek').length} yüksek öncelikli aksiyon</b><div style="font-size:12.5px;color:var(--metin-2);margin-top:2px">Haritadan veya tablodan bir il seçerek il bazında taktik önerileri görün.</div>`;

    // KPI'lar
    $('#mKpi').innerHTML = [
      kpiKart({ ikon: 'grafik', etiket: 'E-ticaret hacmi', deger: nf(k.hacim_milyar_tl, k.hacim_milyar_tl < 100 ? 1 : 0), birim: ' mlr ₺', alt: p.tur === 'turkiye' ? 'ETBİS 2025 · 81 il toplamı' : `Pazar payı <b>%${nf(k.pazar_payi, 2)}</b> · nüfus payı %${nf(k.nufus_payi, 2)}` }),
      kpiKart({ ikon: 'hedef', etiket: 'Yıllık büyüme', deger: '%' + nf(k.buyume_orani, 1), alt: p.tur === 'turkiye' ? 'ETBİS 2025, nominal' : fark(k.buyume_orani, TR_BUYUME, { birim: ' puan', trBicim: (v) => '%' + nf(v, 1) }) }),
      kpiKart({ ikon: 'kisi', etiket: 'Kişi başı harcama', deger: nf(k.kisi_basi_tl), birim: ' ₺', alt: p.tur === 'turkiye' ? 'Hacim / nüfus' : fark(k.kisi_basi_tl, tr.kisi_basi_tl, { birim: ' ₺', b: 0 }) }),
      kpiKart({ ikon: 'saat', etiket: 'Ort. teslim süresi', deger: nf(k.ort_teslim_saat, 1), birim: ' sa', alt: p.tur === 'turkiye' ? 'ETBİS 2025' : fark(k.ort_teslim_saat, TR_TESLIM, { ters: true, birim: ' sa' }) }),
      kpiKart({ ikon: 'konum', etiket: 'Gel-Al / akıllı dolap', deger: nf(k.gelal_nokta), birim: ' / ' + nf(k.akilli_dolap), alt: `100 bin kişiye ${nf((k.gelal_nokta / k.nufus) * 1e5, 1)} nokta (TR ${nf(tr.gelal_100bin, 1)})` }),
      kpiKart({ ikon: 'para', etiket: 'Önerilen reklam bütçesi', deger: nf(k.onerilen_butce_milyon_tl, 1), birim: ' mn ₺', alt: p.tur === 'turkiye' ? `Büyükşehir %${nf(BUTCE_VARSAYILAN.ozet.buyuksehir_payi, 1)} · diğer iller %${nf(BUTCE_VARSAYILAN.ozet.anadolu_payi, 1)}` : `Bütçenin %${nf(k.butce_payi, 2)}'i · ${nf(k.butce_payi / k.pazar_payi, 2)}× hacim payı` }),
    ].join('');

    // Aksiyonlar
    $('#mAksiyonAlt').textContent = `${p.ad} için önceliğe göre sıralı taktik aksiyonlar (6-12 ay)`;
    $('#mAksiyonlar').innerHTML = p.aksiyonlar.map((a) => `<div class="aksiyon ${a.oncelik === 'Yüksek' ? 'yuksek' : a.oncelik === 'Orta' ? 'orta' : 'dusuk'}">
      <div class="ust"><span class="alan">${IKON[a.ikon] || ''}${esc(a.alan)}</span>${oncelikRozet(a.oncelik)}</div>
      <h4>${esc(a.baslik)}</h4><p>${esc(a.aciklama)}</p><div class="hedef"><b>Hedef:</b> ${esc(a.hedef)}</div></div>`).join('');

    // Segment matrisi
    const b = aktifBolge();
    grafik('gSegment', {
      type: 'scatter',
      data: { datasets: SEG_SIRA.map((s) => {
        const l = ILLER.filter((i) => i.segment === s);
        return {
          label: s, renk: SEG_RENK[s],
          data: l.map((i) => ({ x: i.hacim_milyar_tl, y: i.buyume_orani, plaka: i.plaka, ad: i.ad })),
          backgroundColor: l.map((i) => (bolgeKapsami(i.bolge) ? SEG_RENK[s] : alfa(SEG_RENK[s], 0.15))),
          borderColor: l.map((i) => (i.plaka === S.plaka ? '#141a33' : '#fff')),
          borderWidth: l.map((i) => (i.plaka === S.plaka ? 2.5 : 1)),
          pointRadius: l.map((i) => (i.plaka === S.plaka ? 9 : bolgeKapsami(i.bolge) && b ? 6 : 4.5)),
          etiketler: l.map((i) => (i.plaka === S.plaka || (!b && [34, 6].includes(i.plaka)) || (b && !S.plaka && i.bolge === b && i.alici_payi >= 0.8) ? i.ad : '')),
        };
      }) },
      options: {
        onClick: noktaTikla, onHover: imlec,
        plugins: { legend: { position: 'top', align: 'start' }, ceyrek: { x: ESIK.hacim, y: ESIK.buyume, etiketler: ['YILDIZ', 'YÜKSELEN', 'KALE', 'NİŞ'] },
          tooltip: { callbacks: { label: (c) => `${c.raw.ad}: ${nf(c.raw.x, 1)} mlr ₺ · büyüme %${nf(c.raw.y, 1)}` } } },
        scales: { x: { type: 'logarithmic', max: 6000, title: { display: true, text: 'E-ticaret hacmi (mlr ₺, log)' }, ticks: { callback: (v) => ([1, 3, 10, 30, 100, 300, 1000].includes(v) ? v : '') } },
          y: { title: { display: true, text: 'Yıllık büyüme (%)' } } },
      },
    });

    // 12 aylık projeksiyon
    $('#gProjAlt').textContent = `${p.ad} · milyar ₺ · koyu turuncu = kampanya / özel dönem başlayan ay`;
    grafik('gProj', {
      type: 'bar',
      data: { labels: p.projeksiyon.map((x) => x.ay), datasets: [{ label: 'Talep', data: p.projeksiyon.map((x) => x.deger), backgroundColor: p.projeksiyon.map((x) => (x.kampanya.length ? RENK.koyu : RENK.acik)), maxBarThickness: 26 }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${nf(c.raw, 2)} milyar ₺`, afterLabel: (c) => p.projeksiyon[c.dataIndex].kampanya.join('\n') } } },
        scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => nf(v, v < 10 ? 1 : 0) } } } },
    });

    // Türkiye ile kıyas
    $('#gKiyasAlt').textContent = p.tur === 'turkiye' ? 'Endeks · 100 = Türkiye ortalaması · kıyas için bir bölge veya il seçin' : `${p.ad} · endeks, 100 = Türkiye ortalaması (yüksek = iyi)`;
    grafik('gKiyas', {
      type: 'bar',
      data: { labels: p.kiyas.map((x) => x.ad), datasets: [{ label: 'Endeks', data: p.kiyas.map((x) => x.deger), backgroundColor: p.kiyas.map((x) => (x.deger >= 100 ? RENK.s1 : RENK.gri)), maxBarThickness: 16 }] },
      options: { indexAxis: 'y', layout: { padding: { top: 14 } }, plugins: { legend: { display: false }, referans: { deger: 100, etiket: 'TR = 100' },
        tooltip: { callbacks: { label: (c) => `Endeks ${nf(c.raw)} (${c.raw >= 100 ? 'Türkiye üstü' : 'Türkiye altı'})` } } },
        scales: { x: { min: 0, suggestedMax: 150 }, y: { grid: { display: false } } } },
    });

    // Segment stratejileri
    const aktifSeg = p.segment?.ad;
    $('#mSegmentler').innerHTML = SEG_SIRA.map((s) => {
      const sg = SEGMENTLER[s];
      return `<div class="s ${aktifSeg === s ? 'aktif' : ''}"><b><i class="renk-nokta" style="background:${SEG_RENK[s]}"></i>${s} · ${esc(sg.strateji)}</b>
        ${esc(sg.aciklama)}<div style="margin-top:4px;color:var(--metin-3)">${p.tur === 'il' ? '' : (p.segment_dagilimi[s] || 0) + ' il · '}${esc(sg.taktikler[0])}</div></div>`;
    }).join('');

    // İl karar tablosu
    const sira = (tablo || p).siralama;
    $('#mTabloBaslik').textContent = p.tur === 'turkiye' ? 'İl karar tablosu · 81 il' : `${aktifBolge()} bölgesi il karar tablosu`;
    $('#mTablo').innerHTML = sira.map((i) => `${satirAc(i.plaka)}<td><b>${esc(i.ad)}</b>${i.lojistik_darbogaz ? ' <span class="rozet kirmizi" title="Teslim > 55 saat">!</span>' : ''}</td>
      <td>${segRozet(i.segment)}</td><td class="sayi">${nf(i.hacim_milyar_tl, 1)}</td><td class="sayi">${nf(i.buyume_orani, 1)}</td><td class="sayi">${nf(i.ort_teslim_saat, 1)}</td>
      <td class="sayi">${nf(i.butce_milyon_tl, 1)}</td><td class="sayi"><span class="rozet ${i.yatirim_carpani > 1 ? 'yesil' : 'gri'}">${nf(i.yatirim_carpani, 2)}×</span></td>
      <td class="sayi">${nf(i.lojistik_skoru, 0)}</td><td class="sayi">${i.komisyon_indirimi ? '−' + i.komisyon_indirimi + ' puan' : '-'}</td></tr>`).join('');
    satirTiklama($('#mTablo'));
  }

  // ======================================================================
  // S1 - BÜTÇE SİMÜLATÖRÜ
  // ======================================================================
  const KRITERLER = [
    ['hacim', 'Mevcut pazar hacmi', 50, 'İlin pazar yeri hacim payı'],
    ['buyume', 'Büyüme hızı', 20, 'Büyüme oranı × pazar ölçeği'],
    ['potansiyel', 'Kullanılmamış potansiyel', 20, 'Nüfus payı ile hacim payı arasındaki açık'],
    ['lojistik', 'Lojistik uygunluk', 10, 'Hızlı teslimat yapılabilen iller'],
  ];
  let bHarita = null, BUTCE = null, bSayac = 0;
  const agirliklar = () => Object.fromEntries(KRITERLER.map(([k]) => [k, Number($('#w_' + k).value)]));
  const roas = () => Number($('#roas').value) || 8;

  async function butceHesapla() {
    const sayac = ++bSayac;
    const toplamButce = Number($('#toplamButce').value) || 500;
    const s = await api('/api/butce/hesapla', { method: 'POST', body: JSON.stringify({ toplamButce, agirliklar: agirliklar() }) });
    if (sayac !== bSayac) return;
    s.map = Object.fromEntries(s.iller.map((i) => [i.plaka, i]));
    BUTCE = s;
    butceGoster();
  }
  async function butceIlk() {
    if (bHarita) return;
    $('#kaydiricilar').innerHTML = KRITERLER.map(([k, ad, v, ac]) => `<div class="kaydirici"><div class="ust"><span>${ad}</span><b id="v_${k}">${v}</b></div><input type="range" id="w_${k}" min="0" max="100" value="${v}"><div class="aciklama">${ac}</div></div>`).join('');
    const tetikle = gecikmeli(() => butceHesapla().catch((e) => toast(e.message)));
    KRITERLER.forEach(([k]) => $('#w_' + k).addEventListener('input', (e) => { $('#v_' + k).textContent = e.target.value; tetikle(); }));
    $('#toplamButce').addEventListener('input', tetikle);
    $('#roas').addEventListener('input', (e) => { $('#v_roas').textContent = e.target.value; if (BUTCE) butceGoster(); });
    $('#senaryoKaydet').addEventListener('click', async () => {
      const ad = $('#senaryoAd').value.trim();
      if (!ad) return toast('Senaryo adı girin');
      try {
        await api('/api/senaryolar', { method: 'POST', body: JSON.stringify({ ad, toplamButce: Number($('#toplamButce').value), agirliklar: agirliklar() }) });
        $('#senaryoAd').value = ''; toast('Senaryo kaydedildi'); senaryolariYukle();
      } catch (e) { toast(e.message); }
    });
    bHarita = yeniHarita('butceHarita', (p) => {
      const i = BUTCE?.map[p.plaka];
      if (!i) return esc(p.ad);
      return `<b>${esc(i.ad)}</b>${ipucuSatir('Önerilen bütçe', nf(i.butce_milyon_tl, 2) + ' mn ₺')}${ipucuSatir('Bütçe payı / hacim payı', `%${nf(i.butce_payi, 2)} / %${nf(i.alici_payi, 2)}`)}${ipucuSatir('Yatırım çarpanı', nf(i.yatirim_carpani, 2) + '×')}${ipucuSatir('Sıra', i.sira + '/81')}${tikIpucu}`;
    });
    await Promise.all([butceHesapla(), senaryolariYukle()]);
  }
  async function butceCiz() {
    if (!bHarita) await butceIlk(); else butceGoster();
  }
  function butceGoster() {
    const s = BUTCE, r = roas();
    if (!s) return;
    // Harita
    const { esikler, sinif } = sinifla(s.iller.map((i) => i.butce_milyon_tl));
    bHarita.boya((p) => RAMPA[sinif(s.map[p.plaka].butce_milyon_tl)]);
    bHarita.etiketle((p) => { const i = s.map[p.plaka]; return i.plaka === S.plaka || (aktifBolge() ? i.bolge === aktifBolge() && i.butce_payi >= 0.6 : i.sira <= 10) ? i.ad : ''; });
    lejantCiz($('#butceLejant'), esikler, (v) => nf(v, 1), ' mn ₺');
    haritaSecim(bHarita);
    $('#butceRozetler').innerHTML = `<span class="rozet mavi">Büyükşehir: %${nf(s.ozet.buyuksehir_payi, 1)} (hacim %${nf(s.ozet.buyuksehir_hacim_payi, 0)})</span><span class="rozet">Diğer 78 il: %${nf(s.ozet.anadolu_payi, 1)}</span>`;

    // Seçime göre özet
    const kapsam = s.iller.filter((i) => kapsamda(i.bolge, i.plaka));
    const bt = kapsam.reduce((a, i) => a + i.butce_milyon_tl, 0), hp = kapsam.reduce((a, i) => a + i.alici_payi, 0);
    const orantili = (hp / 100) * s.toplamButce;
    $('#butceSecimOzet').innerHTML = `
      <div class="hucre"><span>${esc(kapsamAdi())} için önerilen</span><b>${nf(bt, 1)} mn ₺</b> <small>%${nf((bt / s.toplamButce) * 100, 1)}</small></div>
      <div class="hucre"><span>Hacme orantılı olsaydı</span><b>${nf(orantili, 1)} mn ₺</b> <small>${bt >= orantili ? '+' : ''}${nf(bt - orantili, 1)}</small></div>
      <div class="hucre"><span>Tahmini reklam cirosu (ROAS ${r})</span><b>${nf((bt * r) / 1000, 2)} mlr ₺</b></div>`;

    // Bölge grafiği
    const bolgeRenk = (b, renk) => (bolgeKapsami(b) ? renk : alfa(renk, 0.25));
    grafik('gButceBolge', {
      type: 'bar',
      data: { labels: s.bolgeler.map((b) => b.bolge), datasets: [
        { label: 'Önerilen bütçe payı %', renk: RENK.s1, data: s.bolgeler.map((b) => b.butce_payi), backgroundColor: s.bolgeler.map((b) => bolgeRenk(b.bolge, RENK.s1)), maxBarThickness: 14 },
        { label: 'Mevcut hacim payı %', renk: RENK.s2, data: s.bolgeler.map((b) => b.alici_payi), backgroundColor: s.bolgeler.map((b) => bolgeRenk(b.bolge, RENK.s2)), maxBarThickness: 14 },
      ] },
      options: { indexAxis: 'y', onClick: (_, el) => { if (el.length) secimYap({ bolge: s.bolgeler[el[0].index].bolge }); }, onHover: imlec,
        plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: %${nf(c.raw, 1)}` + (c.datasetIndex === 0 ? ` · ${nf(s.bolgeler[c.dataIndex].butce_milyon_tl, 1)} mn ₺` : '') } } },
        scales: { y: { grid: { display: false } } } },
    });

    // Yükselen Anadolu illeri (seçime göre)
    const yukselen = s.iller.filter((i) => !BUYUKSEHIR.includes(i.plaka) && i.yatirim_carpani > 1 && i.buyume_orani > TR_BUYUME && bolgeKapsami(i.bolge)).slice(0, 12);
    $('#yukselenAlt').textContent = `${aktifBolge() ? aktifBolge() + ' bölgesinde ' : ''}ortalamanın (%52,2) üzerinde büyüyen ve hacim payından fazla bütçe önerilen iller · tıklayarak seçin`;
    $('#yukselenListe').innerHTML = yukselen.map((i, k) => `<div class="oneri tikla" data-plaka="${i.plaka}" style="cursor:pointer;${i.plaka === S.plaka ? 'outline:2px solid var(--turuncu)' : ''}"><span class="no">${k + 1}</span><div><b>${esc(i.ad)} <span class="rozet gri">${esc(i.bolge)}</span></b><p>Büyüme %${nf(i.buyume_orani, 1)} · ${nf(i.butce_milyon_tl, 2)} mn ₺ · hacim payının ${nf(i.yatirim_carpani, 1)} katı · tahmini ciro ${nf(i.butce_milyon_tl * r, 0)} mn ₺</p></div></div>`).join('') || '<div class="bos">Bu seçim ve ağırlıklarla hacim payından fazla bütçe alan yükselen il yok.</div>';
    $$('#yukselenListe [data-plaka]').forEach((x) => x.addEventListener('click', () => ilTikla(x.dataset.plaka)));

    // Tablo
    $('#butceTabloBaslik').textContent = `İl bazında bütçe tablosu · ${aktifBolge() ? aktifBolge() + ' bölgesi' : '81 il'}`;
    const maks = s.iller[0].butce_milyon_tl;
    $('#butceTablo').innerHTML = s.iller.filter((i) => bolgeKapsami(i.bolge)).map((i) => {
      const or = (i.alici_payi / 100) * s.toplamButce, f = i.butce_milyon_tl - or;
      return `${satirAc(i.plaka)}<td>${i.sira}</td><td><b>${esc(i.ad)}</b></td><td>${esc(i.bolge)}</td><td class="sayi">${nf(i.alici_payi, 2)}</td><td class="sayi">${nf(i.buyume_orani, 1)}</td>
      <td><span class="cubuk" style="width:${Math.max(2, (i.butce_milyon_tl / maks) * 110)}px"></span>${nf(i.butce_milyon_tl, 2)}</td>
      <td class="sayi">${nf(or, 2)}</td><td class="sayi" style="color:${f >= 0 ? 'var(--yesil)' : '#c92a2a'}">${f >= 0 ? '+' : ''}${nf(f, 2)}</td>
      <td class="sayi"><span class="rozet ${i.yatirim_carpani > 1 ? 'yesil' : 'gri'}">${nf(i.yatirim_carpani, 2)}×</span></td><td class="sayi">${nf(i.butce_milyon_tl * r, 1)} mn ₺</td></tr>`;
    }).join('');
    satirTiklama($('#butceTablo'));
  }
  async function senaryolariYukle() {
    const liste = await api('/api/senaryolar');
    $('#senaryoTablo').innerHTML = liste.map((s) => `<tr>
      <td><b>${esc(s.ad)}</b></td><td>${esc(s.ad_soyad)}</td><td>${new Date(s.olusturma_tarihi).toLocaleString('tr-TR')}</td>
      <td class="sayi">${nf(s.toplam_butce_milyon_tl, 0)} mn ₺</td>
      <td>${['hacim', 'buyume', 'potansiyel', 'lojistik'].map((k) => s.agirliklar[k]).join(' / ')}</td>
      <td class="sayi">%${nf(s.sonuc.buyuksehir_payi, 1)}</td>
      <td style="white-space:nowrap"><button class="btn ikincil kucuk" data-yukle="${s.id}">Uygula</button> <button class="btn ikincil kucuk" data-sil="${s.id}">Sil</button></td></tr>`).join('') || '<tr><td colspan="7" class="bos">Henüz kayıtlı senaryo yok.</td></tr>';
    $$('[data-sil]').forEach((b) => b.addEventListener('click', async () => {
      await api('/api/senaryolar/' + b.dataset.sil, { method: 'DELETE' }); toast('Senaryo silindi'); senaryolariYukle();
    }));
    $$('[data-yukle]').forEach((b) => b.addEventListener('click', () => {
      const s = liste.find((x) => x.id === +b.dataset.yukle);
      $('#toplamButce').value = s.toplam_butce_milyon_tl;
      KRITERLER.forEach(([k]) => { $('#w_' + k).value = s.agirliklar[k]; $('#v_' + k).textContent = s.agirliklar[k]; });
      butceHesapla(); toast(`"${s.ad}" uygulandı`);
    }));
  }

  // ======================================================================
  // S2 - KAMPANYA & ÖDEME
  // ======================================================================
  const TUR_AD = { kampanya: ['Kampanya', ''], bayram: ['Bayram', 'mavi'], ozel_gun: ['Özel dönem', 'yesil'], sezon: ['Sezon', 'gri'] };
  let KAMP = null;
  async function kampanyaIlk() {
    if (KAMP) return;
    const d = await api('/api/kampanya');
    KAMP = d;
    const yil = (y) => d.endeks.filter((e) => e.yil === y).map((e) => e.bkm_nominal_endeks);
    grafik('gEndeks', {
      type: 'line',
      data: { labels: AYLAR, datasets: [
        { label: '2024', data: yil(2024), borderColor: RENK.s1, backgroundColor: RENK.s1, tension: .3, pointRadius: 3 },
        { label: '2025', data: yil(2025), borderColor: RENK.s2, backgroundColor: RENK.s2, tension: .3, pointRadius: 3 },
      ] },
      options: { interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${nf(c.raw, 1)}` } } }, scales: { x: { grid: { display: false } } } },
    });
    grafik('gMevsim', {
      type: 'bar',
      data: { labels: AYLAR, datasets: [{ label: 'Katsayı', data: d.mevsimsellik.map((m) => [1, m.faktor]), backgroundColor: d.mevsimsellik.map((m) => (m.faktor >= 1.02 ? RENK.turuncu : m.faktor <= 0.98 ? RENK.gri : RENK.acik)), maxBarThickness: 22 }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => { const v = c.raw[1]; return `Katsayı ${nf(v, 3)} · trendin %${nf(Math.abs(v - 1) * 100, 1)} ${v >= 1 ? 'üstünde' : 'altında'}`; } } } }, scales: { y: { min: 0.92, max: 1.08, ticks: { callback: (v) => nf(v, 2) } }, x: { grid: { display: false } } } },
    });
    grafik('gOdeme', {
      type: 'doughnut',
      data: { labels: d.odeme.map((o) => o.ad), datasets: [{ data: d.odeme.map((o) => o.pay), backgroundColor: [RENK.s1, RENK.s2, RENK.s3, RENK.s4], borderColor: '#fff', borderWidth: 2 }] },
      options: { cutout: '62%', plugins: { legend: { position: 'right' }, tooltip: { callbacks: { label: (c) => `${c.label}: %${nf(c.raw, 1)}` } } } },
    });
    grafik('gKart', {
      type: 'bar',
      data: { labels: d.kart.map((k) => k.ad), datasets: [{ data: d.kart.map((k) => k.tutar_milyar_tl), backgroundColor: RENK.turuncu, maxBarThickness: 20 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${nf(c.raw, 1)} milyar ₺ · yıllık %${nf(d.kart[c.dataIndex].buyume, 0)}` } } }, scales: { x: { ticks: { maxRotation: 0, callback: (v) => nf(v / 1000) + ' tr' } }, y: { grid: { display: false } } } },
    });
  }
  async function kampanyaCiz() {
    await kampanyaIlk();
    const d = KAMP;
    const kapsam = ILLER.filter((i) => kapsamda(i.bolge, i.plaka));
    // Projeksiyon: BKM mevsimselliği × il büyüme oranı (sunucudaki karar paketiyle aynı formül)
    const bugun = new Date(), bas = bugun.getMonth() + 1;
    const proj = Array.from({ length: 12 }, (_, t) => {
      const ay = (bas + t) % 12, yil = bugun.getFullYear() + Math.floor((bas + t) / 12);
      const f = d.mevsimsellik[ay]?.faktor ?? 1;
      const deger = kapsam.reduce((a, i) => a + (i.hacim_milyar_tl / 12) * f * (1 + i.buyume_orani / 100) ** ((t + 1) / 12), 0);
      const kamp = d.plan.filter((p) => { const x = new Date(p.baslangic); return x.getMonth() === ay && x.getFullYear() === yil; });
      const ozel = kamp.filter((p) => p.tur !== 'sezon');
      return { ay: `${AYLAR[ay]} ${String(yil).slice(2)}`, deger, kamp, ozel };
    });
    const ort = proj.reduce((a, x) => a + x.deger, 0) / 12;
    $('#kProjBaslik').textContent = `Talep projeksiyonu ve kampanya dönemleri · ${kapsamAdi()}`;
    grafik('gKProj', {
      type: 'bar',
      data: { labels: proj.map((x) => x.ay), datasets: [{ label: 'Talep', data: proj.map((x) => x.deger), backgroundColor: proj.map((x) => (x.ozel.length ? RENK.koyu : RENK.acik)), maxBarThickness: 30, etiketUst: true, etiketler: proj.map((x) => (x.ozel.length ? x.ozel[0].ad.replace(/\s\d{4}$/, '') : '')) }] },
      options: { layout: { padding: { top: 18 } }, plugins: { legend: { display: false },
        tooltip: { callbacks: { label: (c) => `${nf(c.raw, 2)} milyar ₺ (${c.raw >= ort ? '+' : ''}${nf(((c.raw / ort) - 1) * 100, 1)}% ortalamaya göre)`, afterLabel: (c) => proj[c.dataIndex].kamp.map((k) => '• ' + k.ad).join('\n') } } },
        scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => nf(v, v < 10 ? 1 : 0) } } } },
    });

    const fav = aktifBolge() ? ILLER.find((i) => i.bolge === aktifBolge()) : null;
    const secIl = S.plaka ? ILMAP[S.plaka] : null;
    $('#kampanyaAlt').textContent = `Hazırlık dönem başlangıcından 45 gün önce başlar${fav ? ` · ${kapsamAdi()} için favori ürün: ${fav.favori_urun}` : ''}`;
    $('#kampanyaPlan').innerHTML = d.plan.map((p) => {
      const b = new Date(p.baslangic), t = TUR_AD[p.tur] || ['Dönem', 'gri'];
      const ayDeger = proj.find((x) => x.kamp.includes(p));
      const etki = ayDeger ? ` · ${esc(kapsamAdi())} talebi ${nf(ayDeger.deger, ayDeger.deger < 10 ? 2 : 1)} mlr ₺ (${ayDeger.deger >= ort ? '+' : ''}${nf((ayDeger.deger / ort - 1) * 100, 0)}%)` : '';
      const yerel = fav ? `<li><b>${esc(secIl ? secIl.ad : fav.bolge)} için:</b> "${esc(fav.favori_urun)}" (${esc(fav.favori_kategori)}) ürünlerini öne çıkar${secIl && secIl.ort_teslim_saat > 50 ? '; teslim süresi uzun, Gel-Al ile teslimat vaadi ver' : ''}</li>` : '';
      return `<div class="zaman-ogesi"><div class="tarih"><b>${b.getDate()}</b><span>${AYLAR[b.getMonth()]} ${b.getFullYear()}</span></div>
        <div><h4>${esc(p.ad)} <span class="rozet ${t[1]}">${t[0]}</span> <span class="rozet ${p.kalan_gun <= 60 ? 'kirmizi' : 'gri'}">${p.kalan_gun} gün kaldı</span></h4>
        <div style="font-size:12.5px;color:var(--metin-2)">${b.toLocaleDateString('tr-TR')} – ${new Date(p.bitis).toLocaleDateString('tr-TR')} · hazırlık: <b>${new Date(p.hazirlik_baslangic).toLocaleDateString('tr-TR')}</b>${etki}</div>
        <ul>${yerel}${p.one_cikan_kategoriler?.length ? `<li><b>Öne çıkan kategoriler:</b> ${p.one_cikan_kategoriler.map((k) => `${esc(k.ad)} (${nf(k.katsayi, 2)})`).join(', ')}</li>` : ''}${p.odeme.secenekler.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
        <div class="gerekce">${esc(p.odeme.gerekce)}${p.aciklama ? ' · ' + esc(p.aciklama) : ''}</div></div></div>`;
    }).join('');
  }

  // ======================================================================
  // S3 - LOJİSTİK & GEL-AL
  // ======================================================================
  const LOJ_METRIK = {
    ort_teslim_saat: { ad: 'Ortalama teslim süresi (saat) · tahmin, ülke ortalaması 42,2 sa', bicim: (v) => nf(v, 0), birim: ' sa' },
    kargo_maliyet_endeksi: { ad: 'Kargo maliyet endeksi (İstanbul = 100) · tahmin', bicim: (v) => nf(v, 0), birim: '' },
    gelal_yogunluk: { ad: '100 bin kişi başına Gel-Al noktası', bicim: (v) => nf(v, 1), birim: '' },
    oncelik_skoru: { ad: 'Express / Gel-Al yatırım öncelik skoru (0-100)', bicim: (v) => nf(v, 0), birim: '' },
  };
  let lHarita = null, LOJ = null, LMAP = {}, lMetrik = 'ort_teslim_saat', lSayac = 0;
  async function lojistikVeri() {
    const sayac = ++lSayac;
    const d = await api('/api/lojistik?yeniNokta=' + $('#yeniNokta').value);
    if (sayac !== lSayac) return;
    LOJ = d; LMAP = Object.fromEntries(d.iller.map((i) => [i.plaka, i]));
  }
  async function lojistikIlk() {
    if (lHarita) return;
    await lojistikVeri();
    lHarita = yeniHarita('lojHarita', (p) => {
      const i = LMAP[p.plaka];
      return `<b>${esc(i.ad)}</b>${ipucuSatir('Teslim süresi', nf(i.ort_teslim_saat, 1) + ' sa')}${ipucuSatir('Kargo endeksi', nf(i.kargo_maliyet_endeksi, 0))}${ipucuSatir('Gel-Al / dolap', `${nf(i.gelal_nokta)} / ${nf(i.akilli_dolap)}`)}${ipucuSatir('100 bin kişiye nokta', nf(i.gelal_yogunluk, 1))}${ipucuSatir('Öncelik skoru', nf(i.oncelik_skoru, 1))}${tikIpucu}`;
    });
    $$('#lojMetrik button').forEach((b) => b.addEventListener('click', () => {
      $$('#lojMetrik button').forEach((x) => x.classList.toggle('aktif', x === b)); lMetrik = b.dataset.m; lojHaritaBoya();
    }));
    const yenile = gecikmeli(async () => { await lojistikVeri(); gelalGoster(); });
    $('#yeniNokta').addEventListener('input', (e) => { $('#v_yeniNokta').textContent = e.target.value; yenile(); });
  }
  function lojHaritaBoya() {
    const m = lMetrik;
    const { esikler, sinif } = sinifla(LOJ.iller.map((i) => i[m]));
    lHarita.boya((p) => RAMPA[sinif(LMAP[p.plaka][m])]);
    lejantCiz($('#lojLejant'), esikler, LOJ_METRIK[m].bicim, LOJ_METRIK[m].birim);
    $('#lojHaritaAlt').textContent = LOJ_METRIK[m].ad;
    haritaEtiket(lHarita, (i) => LMAP[i.plaka].oncelik_skoru >= 65);
    haritaSecim(lHarita);
  }
  function gelalGoster() {
    const dag = LOJ.dagitim.filter((x) => kapsamda(x.bolge, x.plaka));
    const tumu = LOJ.dagitim.reduce((a, x) => a + x.eklenen, 0);
    const eklenen = dag.reduce((a, x) => a + x.eklenen, 0);
    const hacim = (x) => LMAP[x.plaka].hacim_milyar_tl;
    const wt = dag.reduce((a, x) => a + hacim(x), 0) || 1;
    const once = dag.reduce((a, x) => a + x.teslim_once * hacim(x), 0) / wt;
    const sonra = dag.reduce((a, x) => a + x.teslim_sonra * hacim(x), 0) / wt;
    $('#gelalOzet').innerHTML = `
      <div class="hucre"><span>${esc(kapsamAdi())} payına düşen</span><b>${nf(eklenen)}</b> <small>/ ${nf(tumu)} nokta${tumu < Number($('#yeniNokta').value) ? ' (ihtiyaç sınırı)' : ''}</small></div>
      <div class="hucre"><span>Nokta açılan il</span><b>${nf(dag.length)}</b></div>
      <div class="hucre"><span>Ort. teslim (açılan illerde)</span><b>${dag.length ? nf(once, 1) + ' → ' + nf(sonra, 1) : '-'}</b> <small>sa</small></div>
      <div class="hucre"><span>Tahmini yatırım (nokta ≈ 0,15 mn ₺)</span><b>${nf(eklenen * 0.15, 1)}</b> <small>mn ₺</small></div>`;
    $('#gelalTablo').innerHTML = dag.map((x) => `${satirAc(x.plaka)}<td><b>${esc(x.ad)}</b></td><td class="sayi">${nf(x.mevcut)}</td><td class="sayi"><b style="color:var(--turuncu-koyu)">+${nf(x.eklenen)}</b></td><td class="sayi" style="white-space:nowrap">${nf(x.teslim_once, 0)}→${nf(x.teslim_sonra, 0)}</td></tr>`).join('')
      || `<tr><td colspan="4" class="bos">${S.plaka ? 'Bu ilde Gel-Al yoğunluğu Türkiye ortalamasında veya üstünde; yeni nokta önerilmiyor.' : 'Bu seçimde yeni nokta önerilmiyor.'}</td></tr>`;
    satirTiklama($('#gelalTablo'));
  }
  async function lojistikCiz() {
    await lojistikIlk();
    const kapsam = LOJ.iller.filter((i) => kapsamda(i.bolge, i.plaka));
    const n = kapsam.reduce((a, i) => a + i.nufus, 0), h = kapsam.reduce((a, i) => a + i.hacim_milyar_tl, 0);
    const teslim = kapsam.reduce((a, i) => a + i.ort_teslim_saat * i.hacim_milyar_tl, 0) / h;
    const kargo = kapsam.reduce((a, i) => a + i.kargo_maliyet_endeksi * i.hacim_milyar_tl, 0) / h;
    const gelal = kapsam.reduce((a, i) => a + i.gelal_nokta, 0), dolap = kapsam.reduce((a, i) => a + i.akilli_dolap, 0);
    const ihtiyac = kapsam.reduce((a, i) => a + i.ek_nokta_ihtiyaci, 0);
    const trY = (LOJ.iller.reduce((a, i) => a + i.gelal_nokta, 0) / LOJ.iller.reduce((a, i) => a + i.nufus, 0)) * 1e5;
    $('#lojistikKpi').innerHTML = [
      kpiKart({ ikon: 'saat', etiket: `Ort. teslim · ${kapsamAdi()}`, deger: nf(teslim, 1), birim: ' sa', alt: S.plaka || S.bolge ? fark(teslim, TR_TESLIM, { ters: true, birim: ' sa' }) : 'ETBİS 2025 (2023: 51,7 sa)', kucuk: false }),
      kpiKart({ ikon: 'kamyon', etiket: 'Kargo maliyet endeksi', deger: nf(kargo, 0), alt: 'İstanbul = 100 · hacim ağırlıklı', kucuk: false }),
      kpiKart({ ikon: 'konum', etiket: 'Gel-Al noktası / akıllı dolap', deger: nf(gelal), birim: ' / ' + nf(dolap), alt: `100 bin kişiye ${nf((gelal / n) * 1e5, 1)} nokta (TR ${nf(trY, 1)})`, kucuk: false }),
      kpiKart({ ikon: 'hedef', etiket: 'Ek Gel-Al ihtiyacı (12 ay)', deger: nf(ihtiyac), birim: ' nokta', alt: 'TR yoğunluğuna ulaşmak için, mevcut ağın en fazla %50\'si', kucuk: false }),
    ].join('');
    lojHaritaBoya();
    gelalGoster();

    // Talep × teslim dağılımı
    const grup = [
      ['Öncelikli il (skor ≥ 60)', (i) => i.oncelik_skoru >= 60, RENK.turuncu],
      ['Diğer iller', (i) => i.oncelik_skoru < 60, '#8b90a3'],
    ];
    const b = aktifBolge();
    grafik('gLojDagilim', {
      type: 'scatter',
      data: { datasets: grup.map(([ad, f, renk]) => {
        const l = LOJ.iller.filter(f);
        return {
          label: ad, renk, data: l.map((i) => ({ x: i.hacim_milyar_tl, y: i.ort_teslim_saat, ad: i.ad, plaka: i.plaka, s: i.oncelik_skoru })),
          backgroundColor: l.map((i) => (bolgeKapsami(i.bolge) ? renk : alfa(renk, 0.15))),
          borderColor: l.map((i) => (i.plaka === S.plaka ? '#141a33' : '#fff')), borderWidth: l.map((i) => (i.plaka === S.plaka ? 2.5 : 1)),
          pointRadius: l.map((i) => (i.plaka === S.plaka ? 9 : 5)),
          etiketler: l.map((i) => (i.plaka === S.plaka || (b ? !S.plaka && i.bolge === b && i.oncelik_skoru >= 55 : i.plaka === 34 || i.oncelik_skoru >= 79) ? i.ad : '')),
        };
      }) },
      options: { onClick: noktaTikla, onHover: imlec,
        plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.raw.ad}: ${nf(c.raw.x, 1)} mlr ₺ · ${nf(c.raw.y, 1)} sa · skor ${nf(c.raw.s, 0)}` } } },
        scales: { x: { type: 'logarithmic', max: 6000, title: { display: true, text: 'E-ticaret hacmi (milyar ₺, log)' }, ticks: { callback: (v) => ([1, 3, 10, 30, 100, 300, 1000].includes(v) ? v : '') } }, y: { title: { display: true, text: 'Ortalama teslim süresi (saat)' } } } },
    });

    $('#lojTabloBaslik').textContent = `Express / Gel-Al yaygınlaştırma önceliği · ${b ? b + ' bölgesi' : 'ilk 30 il'}`;
    const liste = LOJ.iller.map((i, k) => ({ ...i, sira: k + 1 })).filter((i) => bolgeKapsami(i.bolge));
    $('#lojTablo').innerHTML = (b ? liste : liste.slice(0, 30)).map((i) => `${satirAc(i.plaka)}<td>${i.sira}</td><td><b>${esc(i.ad)}</b><div style="font-size:11.5px;color:var(--metin-3);white-space:normal;max-width:260px">${esc(i.oneri)}</div></td><td class="sayi">${nf(i.oncelik_skoru, 1)}</td><td class="sayi">${nf(i.ort_teslim_saat, 1)}</td><td class="sayi">${nf(i.gelal_yogunluk, 1)}</td><td class="sayi">${i.ek_nokta_ihtiyaci ? '+' + i.ek_nokta_ihtiyaci : '-'}</td></tr>`).join('');
    satirTiklama($('#lojTablo'));
  }

  // ======================================================================
  // S4 - SATICI & KOMİSYON
  // ======================================================================
  let sHarita = null, SATICI = null, SMAP = {};
  async function saticiIlk() {
    if (sHarita) return;
    SATICI = await api('/api/satici');
    SMAP = Object.fromEntries(SATICI.map((i) => [i.plaka, i]));
    sHarita = yeniHarita('saticiHarita', (p) => {
      const i = SMAP[p.plaka];
      return `<b>${esc(i.ad)}</b>${ipucuSatir('İhracat (Ekim 2025)', nf(i.ihracat_milyon_usd, 0) + ' mn $')}${ipucuSatir('Satıcı (tahmin)', nf(i.tahmini_satici_sayisi))}${ipucuSatir('Açık oranı', nf(i.acik_orani, 2))}${ipucuSatir('Teşvik skoru', nf(i.tesvik_skoru, 1))}${ipucuSatir('Komisyon indirimi', i.komisyon_indirimi_puan ? '−' + i.komisyon_indirimi_puan + ' puan' : '-')}${tikIpucu}`;
    });
    $('#sadeceAnadolu').addEventListener('change', () => saticiCiz());
  }
  async function saticiCiz() {
    await saticiIlk();
    const anadolu = $('#sadeceAnadolu').checked;
    // Harita: teşvik skoru (büyükşehirler 0)
    const { esikler, sinif } = sinifla(SATICI.map((i) => i.tesvik_skoru));
    sHarita.boya((p) => { const i = SMAP[p.plaka]; return anadolu && !i.anadolu ? '#eef0f5' : RAMPA[sinif(i.tesvik_skoru)]; });
    lejantCiz($('#saticiLejant'), esikler, (v) => nf(v, 0), '');
    haritaEtiket(sHarita, (i) => SMAP[i.plaka].komisyon_indirimi_puan >= 3);
    haritaSecim(sHarita);

    const liste = SATICI.filter((i) => (!anadolu || i.anadolu || i.plaka === S.plaka));
    const kapsam = liste.filter((i) => bolgeKapsami(i.bolge));
    const tesvik = kapsam.filter((i) => i.komisyon_indirimi_puan > 0);
    $('#tesvikAlt').textContent = `Puan bazında indirim · ${aktifBolge() ? aktifBolge() + ' bölgesi' : 'teşvik skoru en yüksek iller'} · tıklayarak seçin`;
    $('#tesvikListe').innerHTML = tesvik.slice(0, 10).map((i, k) => `<div class="oneri" data-plaka="${i.plaka}" style="cursor:pointer;${i.plaka === S.plaka ? 'outline:2px solid var(--turuncu)' : ''}"><span class="no">${k + 1}</span><div><b>${esc(i.ad)} <span class="rozet">−${i.komisyon_indirimi_puan} puan</span></b><p>İhracat payı %${nf(i.ihracat_payi, 2)}, satıcı payı %${nf(i.satici_sayi_payi, 2)}: üretimine göre ${nf(i.acik_orani, 1)} kat az satıcı. ${esc(i.tesvik_paketi)}.</p></div></div>`).join('')
      || `<div class="bos">${esc(aktifBolge() ? aktifBolge() + ' bölgesinde' : 'Bu seçimde')} komisyon indirimi önerilen il yok: satıcı sayıları üretim gücüyle uyumlu.</div>`;
    $$('#tesvikListe [data-plaka]').forEach((x) => x.addEventListener('click', () => ilTikla(x.dataset.plaka)));
    if (S.plaka) {
      const i = SMAP[S.plaka];
      $('#tesvikListe').insertAdjacentHTML('afterbegin', `<div class="not-kutu" style="margin:0"><b>${esc(i.ad)}:</b> ${i.komisyon_indirimi_puan ? `yeni satıcılara <b>${i.komisyon_indirimi_puan} puan</b> komisyon indirimi önerilir (${esc(i.tesvik_paketi)}).` : `komisyon indirimi gerekmiyor (açık oranı ${nf(i.acik_orani, 2)}, teşvik skoru ${nf(i.tesvik_skoru, 0)}).`}</div>`);
    }

    const b = aktifBolge();
    const grup = [['Komisyon indirimi önerilen', (i) => i.komisyon_indirimi_puan > 0, RENK.turuncu], ['Diğer iller', (i) => !i.komisyon_indirimi_puan, '#8b90a3']];
    grafik('gSaticiDagilim', {
      type: 'scatter',
      data: { datasets: grup.map(([ad, f, renk]) => {
        const l = liste.filter(f);
        return {
          label: ad, renk, data: l.map((i) => ({ x: i.satici_sayi_payi, y: i.ihracat_payi, ad: i.ad, plaka: i.plaka, ind: i.komisyon_indirimi_puan })),
          backgroundColor: l.map((i) => (bolgeKapsami(i.bolge) ? renk : alfa(renk, 0.15))),
          borderColor: l.map((i) => (i.plaka === S.plaka ? '#141a33' : '#fff')), borderWidth: l.map((i) => (i.plaka === S.plaka ? 2.5 : 1)),
          pointRadius: l.map((i) => (i.plaka === S.plaka ? 9 : 5)),
          etiketler: l.map((i) => (i.plaka === S.plaka || (b ? !S.plaka && i.bolge === b && i.komisyon_indirimi_puan > 0 : i.komisyon_indirimi_puan >= 3) ? i.ad : '')),
        };
      }) },
      options: { onClick: noktaTikla, onHover: imlec,
        plugins: { kosegen: { aktif: true }, legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.raw.ad}: satıcı payı %${nf(c.raw.x, 2)} · ihracat payı %${nf(c.raw.y, 2)}${c.raw.ind ? ` · −${c.raw.ind} puan` : ''}` } } },
        scales: { x: { type: 'logarithmic', title: { display: true, text: 'Trendyol satıcı payı (%, log)' }, ticks: { callback: (v) => ([0.01, 0.1, 1, 10, 100].includes(v) ? v : '') } },
          y: { type: 'logarithmic', title: { display: true, text: 'İhracat payı / üretim potansiyeli (%, log)' }, ticks: { callback: (v) => ([0.01, 0.1, 1, 10, 100].includes(v) ? v : '') } } } },
    });

    $('#saticiTabloBaslik').textContent = `İl bazında teşvik analizi · ${b ? b + ' bölgesi' : anadolu ? 'Marmara hariç' : '81 il'}`;
    $('#saticiTablo').innerHTML = kapsam.map((i, k) => `${satirAc(i.plaka)}<td>${k + 1}</td><td><b>${esc(i.ad)}</b>${i.komisyon_indirimi_puan ? '<div style=\"font-size:11.5px;color:var(--metin-3);white-space:normal;max-width:260px\">' + esc(i.tesvik_paketi) + '</div>' : ''}</td><td class="sayi">${nf(i.ihracat_milyon_usd, 0)}${i.ihracat_veri_turu === 'resmi' ? '' : ' <span class="rozet gri">t</span>'}</td><td class="sayi">${nf(i.tahmini_satici_sayisi)}</td><td class="sayi">${nf(i.acik_orani, 2)}</td><td class="sayi">${nf(i.tesvik_skoru, 1)}</td><td class="sayi">${i.komisyon_indirimi_puan ? '<span class="rozet">−' + i.komisyon_indirimi_puan + '</span>' : '-'}</td></tr>`).join('');
    satirTiklama($('#saticiTablo'));
  }

  // ======================================================================
  // S5 - KATEGORİ & STOK
  // ======================================================================
  const KAT_KRITER = [['wHacim', 'Pazar hacmi', 35], ['wBuyume', 'Büyüme hızı', 35], ['wMarj', 'Net katkı marjı', 30]];
  let katHazir = false, kSayac = 0;
  async function kategoriIlk() {
    if (katHazir) return;
    katHazir = true;
    const simdi = new Date().getMonth();
    $('#stokBaslangic').innerHTML = AYLAR_UZUN.map((a, k) => `<option value="${k + 1}" ${k === (simdi + 1) % 12 ? 'selected' : ''}>${a} ayından</option>`).join('');
    $('#katKaydiricilar').innerHTML = KAT_KRITER.map(([k, ad, v]) => `<div class="kaydirici"><div class="ust"><span>${ad}</span><b id="v_${k}">${v}</b></div><input type="range" id="${k}" min="0" max="100" value="${v}"></div>`).join('');
    const yenile = gecikmeli(() => kategoriCiz().catch((e) => toast(e.message)));
    KAT_KRITER.forEach(([k]) => $('#' + k).addEventListener('input', (e) => { $('#v_' + k).textContent = e.target.value; yenile(); }));
    $('#stokBaslangic').addEventListener('change', yenile);
    $('#stokUfuk').addEventListener('change', yenile);
  }
  async function kategoriCiz() {
    await kategoriIlk();
    const sayac = ++kSayac;
    const q = new URLSearchParams({ baslangicAy: $('#stokBaslangic').value, ufuk: $('#stokUfuk').value, ...Object.fromEntries(KAT_KRITER.map(([k]) => [k, $('#' + k).value])) });
    const d = await api('/api/kategori?' + q);
    if (sayac !== kSayac) return;
    const kat = d.kategoriler;
    const fav = aktifBolge() ? ILLER.find((i) => i.bolge === aktifBolge()).favori_kategori : null;
    const medyan = (f) => [...kat].map(f).sort((a, b) => a - b)[Math.floor(kat.length / 2)];
    const maxH = Math.max(...kat.map((x) => x.hacim_milyar_tl));
    const RENK_C = { 'Yıldız': RENK.s1, 'Hızlı Büyüyen': RENK.s2, 'Nakit Üretici': RENK.s7, 'İzlenecek': '#8b90a3' };
    grafik('gMatris', {
      type: 'bubble',
      data: { datasets: [{ label: 'Kategoriler',
        data: kat.map((x) => ({ x: x.buyume_tahmini, y: x.net_katki, r: 6 + 24 * Math.sqrt(x.hacim_milyar_tl / maxH), k: x })),
        backgroundColor: kat.map((x) => alfa(RENK_C[x.ceyrek], x.ad === fav ? 0.85 : 0.5)),
        borderColor: kat.map((x) => (x.ad === fav ? '#141a33' : RENK_C[x.ceyrek])), borderWidth: kat.map((x) => (x.ad === fav ? 3 : 1.5)),
        etiketUst: true, etiketler: kat.map((x) => x.ad.split(/[ ,&]/)[0]) }] },
      options: { plugins: { legend: { display: false }, ceyrek: { x: medyan((x) => x.buyume_tahmini), y: medyan((x) => x.net_katki) },
        tooltip: { callbacks: { label: (c) => { const x = c.raw.k; return [`${x.ad} (${x.ceyrek})`, `Büyüme %${nf(x.buyume_tahmini, 0)} · net katkı %${nf(x.net_katki, 1)}`, `Hacim ${nf(x.hacim_milyar_tl, 0)} mlr ₺ · iade %${nf(x.iade_orani, 1)}`, `Skor ${nf(x.oncelik_skoru, 1)} · ${x.stok_onerisi}`]; } } } },
        scales: { x: { title: { display: true, text: 'Büyüme tahmini (%)' }, suggestedMin: 38, suggestedMax: 68 }, y: { title: { display: true, text: 'Net katkı marjı (%)' }, suggestedMin: 5, suggestedMax: 20 } } },
    });
    $('#kategoriListe').innerHTML = (fav ? `<div class="not-kutu" style="margin:0"><b>${esc(kapsamAdi())}:</b> bölgenin en çok satan kategorisi <b>${esc(fav)}</b>; bölgesel stok ve reklamda bu kategoriye ek ağırlık verin.</div>` : '')
      + kat.slice(0, 5).map((x, k) => `<div class="oneri"><span class="no">${k + 1}</span><div><b>${esc(x.ad)} <span class="rozet ${x.ceyrek === 'Yıldız' ? '' : 'gri'}">${x.ceyrek}</span>${x.ad === fav ? ' <span class="rozet mavi">bölge favorisi</span>' : ''}</b><p>Skor ${nf(x.oncelik_skoru, 1)} · büyüme %${nf(x.buyume_tahmini, 0)} · net katkı %${nf(x.net_katki, 1)} · <b>${x.stok_onerisi}</b></p></div></div>`).join('');

    const st = [...kat].sort((a, b) => b.stok_payi - a.stok_payi);
    grafik('gStok', {
      type: 'bar',
      data: { labels: st.map((x) => x.ad), datasets: [
        { label: 'Mevcut hacim payı %', data: st.map((x) => x.mevcut_pay), backgroundColor: RENK.s1, maxBarThickness: 12 },
        { label: 'Planlama dönemi talep payı %', data: st.map((x) => x.stok_payi), backgroundColor: RENK.s2, maxBarThickness: 12 },
      ] },
      options: { indexAxis: 'y', plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { afterBody: (c) => { const x = st[c[0].dataIndex]; return `Göreli değişim: ${x.goreli_degisim > 0 ? '+' : ''}${nf(x.goreli_degisim, 1)}% → ${x.stok_onerisi}`; } } } }, scales: { y: { grid: { display: false } } } },
    });

    // Isı haritası (planlama dönemi çerçeveli)
    const bas = d.baslangicAy - 1, donem = new Set(Array.from({ length: d.ufuk }, (_, t) => (bas + t) % 12));
    const isiRenk = (v) => { const t = Math.max(0, Math.min(1, (v - 0.8) / 0.65)); const i = Math.min(4, Math.floor(t * 5)); return [RAMPA[i], i >= 3 ? '#fff' : '#191c2b']; };
    $('#isiHarita').innerHTML = '<div></div>' + AYLAR.map((a, m) => `<div class="ay" style="${donem.has(m) ? 'color:var(--turuncu-koyu);font-weight:700' : ''}">${a}</div>`).join('')
      + d.sezon.map((s) => `<div class="etk" title="${esc(s.ad)}" style="${s.ad === fav ? 'font-weight:700;color:var(--metin)' : ''}">${esc(s.ad)}</div>` + s.aylar.map((v, m) => { const [bg, fg] = isiRenk(v); return `<div class="h" style="background:${bg};color:${fg};${donem.has(m) ? 'box-shadow:inset 0 0 0 2px #141a33' : 'opacity:.55'}" title="${esc(s.ad)} · ${AYLAR_UZUN[m]}: ${nf(v, 2)}">${nf(v, 2)}</div>`; }).join('')).join('');

    const tur = (v, t) => `${v}${t === 'tahmin' ? ' <span class="rozet gri">t</span>' : ''}`;
    $('#kategoriTablo').innerHTML = kat.map((x) => `<tr class="${x.ad === fav ? 'secili-satir' : ''}"><td><b>${esc(x.ad)}</b></td><td><span class="rozet ${x.ceyrek === 'Yıldız' ? '' : 'gri'}">${x.ceyrek}</span></td>
      <td class="sayi">${tur(nf(x.hacim_milyar_tl, 1), x.hacim_veri_turu)}</td><td class="sayi">${tur(nf(x.iade_orani, 1), x.iade_veri_turu)}</td>
      <td class="sayi">${tur(nf(x.ort_komisyon_orani, 1), 'tahmin')}</td><td class="sayi">${tur(nf(x.buyume_tahmini, 0), 'tahmin')}</td>
      <td class="sayi">${nf(x.net_katki, 1)}</td><td class="sayi">${nf(x.oncelik_skoru, 1)}</td>
      <td class="sayi">${x.goreli_degisim > 0 ? '+' : ''}${nf(x.goreli_degisim, 1)}%</td>
      <td><span class="rozet ${x.stok_onerisi === 'Stoğu artır' ? 'yesil' : x.stok_onerisi === 'Stoğu azalt' ? 'kirmizi' : 'gri'}">${x.stok_onerisi}</span></td></tr>`).join('');
  }

  const CIZ = { merkez: merkezCiz, butce: butceCiz, kampanya: kampanyaCiz, lojistik: lojistikCiz, satici: saticiCiz, kategori: kategoriCiz };

  // ---------------- Başlangıç ----------------
  (async () => {
    try {
      const [ben, il, geo, butce] = await Promise.all([
        api('/api/ben'), api('/api/iller'), fetch('/data/turkiye-iller.geojson').then((r) => r.json()),
        api('/api/butce/hesapla', { method: 'POST', body: JSON.stringify({ toplamButce: 500 }) }),
      ]);
      $('#kullaniciAd').textContent = ben.adSoyad;
      $('#kullaniciRol').textContent = (ben.rol === 'direktor' ? 'Direktör · ' : 'Analist · ') + ben.kullaniciAdi;
      $('#avatar').textContent = ben.adSoyad.split(' ').map((s) => s[0]).slice(0, 2).join('');
      GEO = geo; ILLER = il.iller; ESIK = il.esik; SEGMENTLER = il.segmentler;
      ILMAP = Object.fromEntries(ILLER.map((i) => [i.plaka, i]));
      BOLGELER = [...new Set(ILLER.map((i) => i.bolge))].sort((a, b) => a.localeCompare(b, 'tr'));
      BUTCE_VARSAYILAN = { ...butce, map: Object.fromEntries(butce.iller.map((i) => [i.plaka, i])) };
      $('#ilSec').innerHTML = '<option value="">İl seç…</option>' + [...ILLER].sort((a, b) => a.ad.localeCompare(b.ad, 'tr')).map((i) => `<option value="${i.plaka}">${esc(i.ad)}</option>`).join('');

      // #bolum?plaka=35 veya #bolum?bolge=Ege
      const [bolum, sorgu] = location.hash.slice(1).split('?');
      const q = new URLSearchParams(sorgu || '');
      const plaka = Number(q.get('plaka'));
      if (ILMAP[plaka]) S.plaka = plaka;
      else if (BOLGELER.includes(q.get('bolge'))) S.bolge = q.get('bolge');
      secimCubugu();
      bolumAc(CIZ[bolum] ? bolum : 'merkez');
    } catch (e) { console.error(e); toast(e.message); }
  })();
})();
