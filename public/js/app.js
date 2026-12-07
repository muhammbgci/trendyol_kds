/* ==========================================================
   Trendyol KDS - Dashboard istemcisi
   ========================================================== */
(() => {
  // ---------------- Yardımcılar ----------------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const nf = (v, b = 0) => (v == null ? '-' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: b, maximumFractionDigits: b }));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const AYLAR_UZUN = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const css = getComputedStyle(document.documentElement);
  const R = (n) => css.getPropertyValue(n).trim();
  const RENK = { s1: R('--s1'), s2: R('--s2'), s3: R('--s3'), s4: R('--s4'), turuncu: R('--turuncu'), gri: '#c3c7d4', metin2: R('--metin-2') };
  // Tek tonlu (turuncu) sıralı rampa: açık -> koyu
  const RAMPA = ['#fde3cc', '#f9b880', '#f48c3e', '#d4620a', '#8f3e05'];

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
  // Çeyreklik (quantile) sınıflandırma: çarpık dağılımda (İstanbul) haritanın okunabilir kalması için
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
      return `<span style="display:inline-flex;align-items:center;gap:5px"><i style="width:14px;height:14px;border-radius:4px;background:${r};display:inline-block"></i>${t}${birim}</span>`;
    }).join('');
  }
  const etiket = (tur) => (tur === 'resmi' ? '<span class="rozet yesil">resmi</span>' : '<span class="rozet gri">tahmin</span>');

  // ---------------- Chart.js varsayılanları ----------------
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
  Chart.defaults.elements.point.radius = 3;
  Chart.defaults.elements.point.hoverRadius = 6;

  // Noktaların yanına seçici doğrudan etiket yazar (dataset.etiketler dizisi)
  const etiketEklentisi = {
    id: 'dogrudanEtiket',
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      chart.data.datasets.forEach((ds, di) => {
        if (!ds.etiketler) return;
        chart.getDatasetMeta(di).data.forEach((el, i) => {
          const t = ds.etiketler[i];
          if (!t) return;
          ctx.save();
          ctx.font = '600 11px ' + Chart.defaults.font.family;
          ctx.fillStyle = '#191c2b';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const r = (el.options && el.options.radius) || 4;
          if (ds.etiketUst) { ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(t, el.x, el.y - r - 3); }
          else ctx.fillText(t, el.x + r + 4, el.y);
          ctx.restore();
        });
      });
    },
  };
  // Kategori matrisi için çeyrek çizgileri ve adları
  const ceyrekEklentisi = {
    id: 'ceyrek',
    beforeDatasetsDraw(chart, _, o) {
      if (!o || o.x == null) return;
      const { ctx, chartArea: a, scales } = chart;
      const x = scales.x.getPixelForValue(o.x), y = scales.y.getPixelForValue(o.y);
      ctx.save();
      ctx.fillStyle = 'rgba(242,122,26,.06)';
      ctx.fillRect(x, a.top, a.right - x, y - a.top);
      ctx.strokeStyle = '#c3c7d4'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 11px ' + Chart.defaults.font.family; ctx.fillStyle = '#8b90a3';
      ctx.textAlign = 'right'; ctx.fillText('YILDIZ', a.right - 8, a.top + 14);
      ctx.textAlign = 'left'; ctx.fillText('NAKİT ÜRETİCİ', a.left + 8, a.top + 14);
      ctx.textAlign = 'right'; ctx.fillText('HIZLI BÜYÜYEN', a.right - 8, a.bottom - 8);
      ctx.textAlign = 'left'; ctx.fillText('İZLENECEK', a.left + 8, a.bottom - 8);
      ctx.restore();
    },
  };
  // y = x köşegeni (satıcı grafiği)
  const kosegenEklentisi = {
    id: 'kosegen',
    beforeDatasetsDraw(chart, _, o) {
      if (!o || !o.aktif) return;
      const { ctx, chartArea: a, scales } = chart;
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
  Chart.register(etiketEklentisi, ceyrekEklentisi, kosegenEklentisi);

  const grafikler = {};
  function grafik(id, ayar) {
    if (grafikler[id]) grafikler[id].destroy();
    grafikler[id] = new Chart(document.getElementById(id), ayar);
    return grafikler[id];
  }

  // ---------------- Durum ----------------
  let GEO = null, ILLER = [], ILMAP = {};
  const yuklendi = {};

  // ---------------- Gezinme ----------------
  function bolumAc(ad) {
    $$('.menu-ogesi[data-bolum]').forEach((b) => b.classList.toggle('aktif', b.dataset.bolum === ad));
    $$('.bolum').forEach((b) => b.classList.toggle('aktif', b.id === 'bolum-' + ad));
    history.replaceState(null, '', '#' + ad);
    if (!yuklendi[ad]) { yuklendi[ad] = true; YUKLE[ad]().catch((e) => toast(e.message)); }
    window.scrollTo(0, 0);
  }
  $$('.menu-ogesi[data-bolum]').forEach((b) => b.addEventListener('click', () => bolumAc(b.dataset.bolum)));
  $('#cikisBtn').addEventListener('click', async () => { await api('/auth/cikis', { method: 'POST' }); location.href = '/giris'; });

  // ======================================================================
  // GENEL BAKIŞ
  // ======================================================================
  const IKON = {
    para: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
    sepet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>',
    kart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"/><path d="M1 10h22"/></svg>',
    magaza: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l1-5h16l1 5M3 9h18v11H3zM9 20v-6h6v6"/></svg>',
    kamyon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
    konum: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    saat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    grafik: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18M7 14l4-4 4 4 5-6"/></svg>',
  };
  function kpi({ ikon, etiket: et, deger, birim, degisim, kaynak }) {
    return `<div class="kart kpi"><div class="etiket"><span class="ikon">${IKON[ikon]}</span>${et}</div>
      <div class="deger">${deger}<small>${birim || ''}</small></div>
      ${degisim ? `<div class="degisim">${degisim}</div>` : ''}<div class="kaynak">${kaynak}</div></div>`;
  }

  const HARITA_METRIK = {
    alici_payi: { ad: 'Alıcı hacim payı (%) · ilk 9 il ETBİS, diğerleri tahmin', bicim: (v) => nf(v, v < 1 ? 2 : 1), birim: '%' },
    kisi_basi_tl: { ad: 'Kişi başı e-ticaret harcaması (₺) · 2025', bicim: (v) => nf(v / 1000, 0) + ' bin', birim: ' ₺' },
    buyume_orani: { ad: 'Yıllık büyüme (%) · tahmin, ortalama %52,2', bicim: (v) => nf(v, 0), birim: '%' },
    penetrasyon_endeksi: { ad: 'Penetrasyon endeksi (hacim payı / nüfus payı) · 1 = nüfusu kadar', bicim: (v) => nf(v, 2), birim: '' },
  };
  let anaHarita = null;
  function anaHaritaBoya(m) {
    const meta = HARITA_METRIK[m];
    const { esikler, sinif } = sinifla(ILLER.map((i) => i[m]));
    anaHarita.boya((p) => RAMPA[sinif(ILMAP[p.plaka][m])]);
    anaHarita.etiketle((p) => (ILMAP[p.plaka].alici_payi >= 1.2 ? ILMAP[p.plaka].ad : ''));
    lejantCiz($('#anaLejant'), esikler, meta.bicim, meta.birim);
    $('#haritaAlt').textContent = meta.ad;
  }
  function ilDetay(plaka) {
    const i = ILMAP[plaka];
    $('#ilDetay').innerHTML = `
      <div class="il-detay-baslik"><div><h3>${esc(i.ad)}</h3><div class="kart-alt" style="margin:2px 0 0">${esc(i.bolge)} · plaka ${i.plaka}</div></div>${etiket(i.eticaret_veri_turu)}</div>
      <div class="il-detay">
        <div class="hucre"><span>E-ticaret hacmi</span><b>${nf(i.hacim_milyar_tl, 1)} mlr ₺</b></div>
        <div class="hucre"><span>Pazar payı</span><b>%${nf(i.alici_payi, 2)}</b></div>
        <div class="hucre"><span>Kişi başı harcama</span><b>${nf(i.kisi_basi_tl)} ₺</b></div>
        <div class="hucre"><span>Büyüme (tahmin)</span><b>%${nf(i.buyume_orani, 1)}</b></div>
        <div class="hucre"><span>Nüfus (TÜİK 2023)</span><b>${nf(i.nufus)}</b></div>
        <div class="hucre"><span>Penetrasyon</span><b>${nf(i.penetrasyon_endeksi, 2)}</b></div>
        <div class="hucre"><span>Satıcı sayısı (tahmin)</span><b>${nf(i.tahmini_satici_sayisi)}</b></div>
        <div class="hucre"><span>İhracat (Ekim 2025)</span><b>${nf(i.ihracat_milyon_usd, 0)} mn $</b></div>
        <div class="hucre"><span>Ort. teslim süresi</span><b>${nf(i.ort_teslim_saat, 1)} sa</b></div>
        <div class="hucre"><span>Gel-Al / dolap</span><b>${nf(i.gelal_nokta)} / ${nf(i.akilli_dolap)}</b></div>
      </div>
      <div class="not-kutu">${i.eticaret_veri_turu === 'resmi' ? 'Bu ilin pazar payı ETBİS 2025 raporunda yayımlanmıştır.' : 'Bu ilin pazar payı ETBİS\'te ayrı yayımlanmadığından nüfus ve bölgesel dijital yaygınlığa göre tahmin edilmiştir.'}</div>`;
  }

  async function genelYukle() {
    const [ozet, iller, geo] = await Promise.all([api('/api/ozet'), api('/api/iller'), fetch('/data/turkiye-iller.geojson').then((r) => r.json())]);
    GEO = geo; ILLER = iller; ILMAP = Object.fromEntries(iller.map((i) => [i.plaka, i]));
    const g = ozet.gostergeler;
    $('#kpiAlani').innerHTML = [
      kpi({ ikon: 'para', etiket: 'E-ticaret hacmi 2025', deger: nf(g.eticaret_hacmi_2025.deger / 1000, 2), birim: 'trilyon ₺', degisim: `<b>▲ %${nf(g.eticaret_buyume_2025.deger, 1)}</b> yıllık · ${nf(g.eticaret_usd_2025.deger, 1)} mlr $`, kaynak: 'ETBİS 2025' }),
      kpi({ ikon: 'sepet', etiket: 'İşlem sayısı', deger: nf(g.islem_sayisi_2025.deger, 2), birim: 'milyar', degisim: `Perakende: ${nf(g.perakende_islem_2025.deger, 2)} milyar işlem`, kaynak: 'ETBİS 2025' }),
      kpi({ ikon: 'kart', etiket: 'İnternetten kartlı ödeme', deger: nf(g.internet_kart_2025.deger, 1), birim: 'trilyon ₺', degisim: `<b>▲ %${nf(g.internet_kart_buyume_2025.deger)}</b> · kartlı ödemelerin %${nf(g.internet_kart_payi_2025.deger)}'u`, kaynak: 'BKM 2025' }),
      kpi({ ikon: 'magaza', etiket: 'Trendyol iş ortağı', deger: nf(g.trendyol_is_ortagi.deger / 1000), birim: 'bin+', degisim: `${nf(g.trendyol_musteri.deger)} milyon+ müşteri · ${nf(g.trendyol_gelal_nokta.deger)} Gel-Al noktası`, kaynak: 'Trendyol 2025-2026' }),
    ].join('');

    anaHarita = Harita.ciz($('#anaHarita'), GEO, {
      ipucu: (p) => { const i = ILMAP[p.plaka]; return `<b>${esc(i.ad)}</b><div class="satir"><span>Pazar payı</span><span>%${nf(i.alici_payi, 2)}</span></div><div class="satir"><span>Hacim</span><span>${nf(i.hacim_milyar_tl, 1)} mlr ₺</span></div><div class="satir"><span>Kişi başı</span><span>${nf(i.kisi_basi_tl)} ₺</span></div><div class="satir"><span>Büyüme</span><span>%${nf(i.buyume_orani, 1)}</span></div>`; },
      tikla: (p) => ilDetay(p.plaka),
    });
    anaHaritaBoya('alici_payi');
    $$('#haritaMetrik button').forEach((b) => b.addEventListener('click', () => {
      $$('#haritaMetrik button').forEach((x) => x.classList.toggle('aktif', x === b)); anaHaritaBoya(b.dataset.m);
    }));
    anaHarita.sec(34); ilDetay(34);

    grafik('gYillik', {
      type: 'bar',
      data: { labels: ozet.yillik.map((y) => y.yil), datasets: [{ label: 'Hacim (milyar ₺)', data: ozet.yillik.map((y) => y.hacim_milyar_tl), backgroundColor: RENK.turuncu, maxBarThickness: 34 }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${nf(c.raw, 1)} milyar ₺` + (ozet.yillik[c.dataIndex].resmi_buyume ? ` (▲ %${nf(ozet.yillik[c.dataIndex].resmi_buyume, 1)})` : '') } } }, scales: { y: { ticks: { callback: (v) => nf(v) } }, x: { grid: { display: false } } } },
    });
    grafik('gBolge', {
      type: 'bar',
      data: { labels: ozet.bolgeler.map((b) => b.bolge), datasets: [{ label: 'Hacim payı %', data: ozet.bolgeler.map((b) => b.alici_payi), backgroundColor: RENK.turuncu, maxBarThickness: 18 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `%${nf(c.raw, 1)} · ${nf(ozet.bolgeler[c.dataIndex].hacim_milyar_tl, 0)} mlr ₺` } } }, scales: { y: { grid: { display: false } } } },
    });
    grafik('gAylikPay', {
      type: 'line',
      data: { labels: AYLAR, datasets: [{ label: 'E-ticaret payı %', data: ozet.aylikPay.map((a) => a.eticaret_ticaret_payi), borderColor: RENK.turuncu, backgroundColor: 'rgba(242,122,26,.12)', fill: true, tension: .3 }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `%${nf(c.raw, 1)}` } } }, scales: { y: { suggestedMin: 15 }, x: { grid: { display: false } } } },
    });
  }

  // ======================================================================
  // S1 - BÜTÇE
  // ======================================================================
  const KRITERLER = [
    ['hacim', 'Mevcut pazar hacmi', 50, 'İlin pazar yeri hacim payı'],
    ['buyume', 'Büyüme hızı', 20, 'Büyüme oranı × pazar ölçeği'],
    ['potansiyel', 'Kullanılmamış potansiyel', 20, 'Nüfus payı ile hacim payı arasındaki açık'],
    ['lojistik', 'Lojistik uygunluk', 10, 'Hızlı teslimat yapılabilen iller'],
  ];
  let butceHarita = null, butceSonuc = null, butceZaman = null;
  function agirliklar() { return Object.fromEntries(KRITERLER.map(([k]) => [k, Number($('#w_' + k).value)])); }
  async function butceHesapla() {
    const toplamButce = Number($('#toplamButce').value) || 500;
    butceSonuc = await api('/api/butce/hesapla', { method: 'POST', body: JSON.stringify({ toplamButce, agirliklar: agirliklar() }) });
    const s = butceSonuc, map = Object.fromEntries(s.iller.map((i) => [i.plaka, i]));
    const { esikler, sinif } = sinifla(s.iller.map((i) => i.butce_milyon_tl));
    butceHarita.boya((p) => RAMPA[sinif(map[p.plaka].butce_milyon_tl)]);
    butceHarita.etiketle((p) => (map[p.plaka].sira <= 12 ? map[p.plaka].ad : ''));
    lejantCiz($('#butceLejant'), esikler, (v) => nf(v, 1), ' mn ₺');
    butceHarita._map = map;
    $('#butceRozetler').innerHTML = `<span class="rozet mavi">Büyükşehir: %${nf(s.ozet.buyuksehir_payi, 1)} (hacim %${nf(s.ozet.buyuksehir_hacim_payi, 0)})</span><span class="rozet">Anadolu &amp; diğer: %${nf(s.ozet.anadolu_payi, 1)}</span>`;

    grafik('gButceBolge', {
      type: 'bar',
      data: { labels: s.bolgeler.map((b) => b.bolge), datasets: [
        { label: 'Önerilen bütçe payı %', data: s.bolgeler.map((b) => b.butce_payi), backgroundColor: RENK.s1, maxBarThickness: 14 },
        { label: 'Mevcut hacim payı %', data: s.bolgeler.map((b) => b.alici_payi), backgroundColor: RENK.s2, maxBarThickness: 14 },
      ] },
      options: { indexAxis: 'y', plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: %${nf(c.raw, 1)}` + (c.datasetIndex === 0 ? ` · ${nf(s.bolgeler[c.dataIndex].butce_milyon_tl, 1)} mn ₺` : '') } } }, scales: { y: { grid: { display: false } } } },
    });
    $('#yukselenListe').innerHTML = s.ozet.yukselen_anadolu.map((i, k) => `<div class="oneri"><span class="no">${k + 1}</span><div><b>${esc(i.ad)} <span class="rozet gri">${esc(i.bolge)}</span></b><p>Büyüme %${nf(i.buyume_orani, 1)} · önerilen bütçe ${nf(i.butce_milyon_tl, 2)} mn ₺ · hacim payının ${nf(i.yatirim_carpani, 1)} katı</p></div></div>`).join('') || '<div class="bos">Bu ağırlıklarla hacim payından fazla bütçe alan Anadolu ili yok.</div>';
    butceTabloCiz();
  }
  function butceTabloCiz() {
    if (!butceSonuc) return;
    const ara = $('#butceAra').value.trim().toLocaleLowerCase('tr');
    const maks = butceSonuc.iller[0].butce_milyon_tl;
    $('#butceTablo').innerHTML = butceSonuc.iller.filter((i) => !ara || i.ad.toLocaleLowerCase('tr').includes(ara)).map((i) => `<tr>
      <td>${i.sira}</td><td><b>${esc(i.ad)}</b></td><td>${esc(i.bolge)}</td><td class="sayi">${nf(i.alici_payi, 2)}</td><td class="sayi">${nf(i.buyume_orani, 1)}</td>
      <td><span class="cubuk" style="width:${Math.max(2, (i.butce_milyon_tl / maks) * 120)}px"></span>${nf(i.butce_milyon_tl, 2)}</td>
      <td class="sayi">${nf(i.butce_payi, 2)}</td><td class="sayi"><span class="rozet ${i.yatirim_carpani > 1 ? 'yesil' : 'gri'}">${nf(i.yatirim_carpani, 2)}×</span></td></tr>`).join('');
  }
  async function senaryolariYukle() {
    const liste = await api('/api/senaryolar');
    $('#senaryoTablo').innerHTML = liste.map((s) => `<tr>
      <td><b>${esc(s.ad)}</b></td><td>${esc(s.ad_soyad)}</td><td>${new Date(s.olusturma_tarihi).toLocaleString('tr-TR')}</td>
      <td class="sayi">${nf(s.toplam_butce_milyon_tl, 0)} mn ₺</td>
      <td>${['hacim', 'buyume', 'potansiyel', 'lojistik'].map((k) => s.agirliklar[k]).join(' / ')}</td>
      <td class="sayi">%${nf(s.sonuc.buyuksehir_payi, 1)}</td>
      <td><button class="btn ikincil kucuk" data-yukle="${s.id}">Uygula</button> <button class="btn ikincil kucuk" data-sil="${s.id}">Sil</button></td></tr>`).join('') || '<tr><td colspan="7" class="bos">Henüz kayıtlı senaryo yok.</td></tr>';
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
  async function butceYukle() {
    if (!GEO) await genelYukle();
    $('#kaydiricilar').innerHTML = KRITERLER.map(([k, ad, v, ac]) => `<div class="kaydirici"><div class="ust"><span>${ad}</span><b id="v_${k}">${v}</b></div><input type="range" id="w_${k}" min="0" max="100" value="${v}"><div class="aciklama">${ac}</div></div>`).join('');
    const tetikle = () => { clearTimeout(butceZaman); butceZaman = setTimeout(butceHesapla, 150); };
    KRITERLER.forEach(([k]) => $('#w_' + k).addEventListener('input', (e) => { $('#v_' + k).textContent = e.target.value; tetikle(); }));
    $('#toplamButce').addEventListener('input', tetikle);
    $('#butceAra').addEventListener('input', butceTabloCiz);
    $('#senaryoKaydet').addEventListener('click', async () => {
      const ad = $('#senaryoAd').value.trim();
      if (!ad) return toast('Senaryo adı girin');
      await api('/api/senaryolar', { method: 'POST', body: JSON.stringify({ ad, toplamButce: Number($('#toplamButce').value), agirliklar: agirliklar() }) });
      $('#senaryoAd').value = ''; toast('Senaryo kaydedildi'); senaryolariYukle();
    });
    butceHarita = Harita.ciz($('#butceHarita'), GEO, {
      ipucu: (p) => { const i = butceHarita?._map?.[p.plaka]; return i ? `<b>${esc(i.ad)}</b><div class="satir"><span>Bütçe</span><span>${nf(i.butce_milyon_tl, 2)} mn ₺</span></div><div class="satir"><span>Bütçe payı</span><span>%${nf(i.butce_payi, 2)}</span></div><div class="satir"><span>Hacim payı</span><span>%${nf(i.alici_payi, 2)}</span></div><div class="satir"><span>Sıra</span><span>${i.sira}/81</span></div>` : esc(p.ad); },
    });
    await butceHesapla();
    await senaryolariYukle();
  }

  // ======================================================================
  // S2 - KAMPANYA
  // ======================================================================
  const TUR_AD = { kampanya: ['Kampanya', ''], bayram: ['Bayram', 'mavi'], ozel_gun: ['Özel dönem', 'yesil'], sezon: ['Sezon', 'gri'] };
  async function kampanyaYukle() {
    const d = await api('/api/kampanya');
    const yil = (y) => d.endeks.filter((e) => e.yil === y).map((e) => e.bkm_nominal_endeks);
    grafik('gEndeks', {
      type: 'line',
      data: { labels: AYLAR, datasets: [
        { label: '2024', data: yil(2024), borderColor: RENK.s1, backgroundColor: RENK.s1, tension: .3 },
        { label: '2025', data: yil(2025), borderColor: RENK.s2, backgroundColor: RENK.s2, tension: .3 },
      ] },
      options: { interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${nf(c.raw, 1)}` } } }, scales: { x: { grid: { display: false } } } },
    });
    grafik('gMevsim', {
      type: 'bar',
      data: { labels: AYLAR, datasets: [{ label: 'Katsayı', data: d.mevsimsellik.map((m) => [1, m.faktor]), backgroundColor: d.mevsimsellik.map((m) => (m.faktor >= 1.02 ? RENK.turuncu : m.faktor <= 0.98 ? RENK.gri : '#f9b880')), maxBarThickness: 22 }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => { const v = c.raw[1]; return `Katsayı ${nf(v, 3)} · trendin ${v >= 1 ? '%' + nf((v - 1) * 100, 1) + ' üstünde' : '%' + nf((1 - v) * 100, 1) + ' altında'}`; } } } }, scales: { y: { min: 0.92, max: 1.08, ticks: { callback: (v) => nf(v, 2) } }, x: { grid: { display: false } } } },
    });
    $('#kampanyaPlan').innerHTML = d.plan.map((p) => {
      const b = new Date(p.baslangic), t = TUR_AD[p.tur];
      return `<div class="zaman-ogesi"><div class="tarih"><b>${b.getDate()}</b><span>${AYLAR[b.getMonth()]} ${b.getFullYear()}</span></div>
        <div><h4>${esc(p.ad)} <span class="rozet ${t[1]}">${t[0]}</span> <span class="rozet gri">${p.kalan_gun} gün kaldı</span></h4>
        <div style="font-size:12.5px;color:var(--metin-2)">${new Date(p.baslangic).toLocaleDateString('tr-TR')} – ${new Date(p.bitis).toLocaleDateString('tr-TR')} · hazırlık: ${new Date(p.hazirlik_baslangic).toLocaleDateString('tr-TR')}</div>
        <ul>${p.odeme.secenekler.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
        <div class="gerekce">${esc(p.odeme.gerekce)}${p.aciklama ? ' · ' + esc(p.aciklama) : ''}</div></div></div>`;
    }).join('');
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

  // ======================================================================
  // S3 - LOJİSTİK
  // ======================================================================
  let lojHarita = null, LOJ = [];
  const LOJ_METRIK = {
    ort_teslim_saat: { ad: 'Ortalama teslim süresi (saat) · tahmin, ülke ortalaması 42,2 sa', bicim: (v) => nf(v, 0), birim: ' sa' },
    kargo_maliyet_endeksi: { ad: 'Kargo maliyet endeksi (İstanbul = 100) · tahmin', bicim: (v) => nf(v, 0), birim: '' },
    oncelik_skoru: { ad: 'Express / Gel-Al yatırım öncelik skoru (0-100)', bicim: (v) => nf(v, 0), birim: '' },
  };
  function lojBoya(m) {
    const map = Object.fromEntries(LOJ.map((i) => [i.plaka, i]));
    const { esikler, sinif } = sinifla(LOJ.map((i) => i[m]));
    lojHarita.boya((p) => RAMPA[sinif(map[p.plaka][m])]);
    lejantCiz($('#lojLejant'), esikler, LOJ_METRIK[m].bicim, LOJ_METRIK[m].birim);
    $('#lojHaritaAlt').textContent = LOJ_METRIK[m].ad;
  }
  async function lojistikYukle() {
    if (!GEO) await genelYukle();
    const [loj, ozet] = await Promise.all([api('/api/lojistik'), api('/api/ozet')]);
    LOJ = loj;
    const g = ozet.gostergeler;
    $('#lojistikKpi').innerHTML = [
      kpi({ ikon: 'saat', etiket: 'Ortalama teslim süresi', deger: nf(g.ort_teslim_suresi_2025.deger, 1), birim: 'saat', degisim: `<b>▼ ${nf(g.ort_teslim_suresi_2023.deger - g.ort_teslim_suresi_2025.deger, 1)} saat</b> (2 yılda, ${nf(g.ort_teslim_suresi_2023.deger)} sa'ten)`, kaynak: 'ETBİS 2025' }),
      kpi({ ikon: 'kamyon', etiket: '24-48 saatte teslim', deger: '%' + nf(g.teslim_24_48_orani.deger), birim: '', degisim: `Şehir içi gönderi oranı yalnızca %${nf(g.sehir_ici_gonderi_orani.deger)}`, kaynak: 'ETBİS 2025' }),
      kpi({ ikon: 'konum', etiket: 'Gel-Al noktası', deger: nf(g.trendyol_gelal_nokta.deger), birim: '81 il', degisim: `${nf(g.trendyol_esnaf_nokta.deger)} esnaf noktası`, kaynak: 'Trendyol, Nisan 2026' }),
      kpi({ ikon: 'magaza', etiket: 'Akıllı teslimat dolabı', deger: nf(g.trendyol_akilli_dolap.deger), birim: '26 il', degisim: `${nf(g.trendyol_express_dolap.deger)} adedi Trendyol Express`, kaynak: 'Trendyol, Nisan 2026' }),
    ].join('');
    const map = Object.fromEntries(LOJ.map((i) => [i.plaka, i]));
    lojHarita = Harita.ciz($('#lojHarita'), GEO, {
      ipucu: (p) => { const i = map[p.plaka]; return `<b>${esc(i.ad)}</b><div class="satir"><span>Teslim süresi</span><span>${nf(i.ort_teslim_saat, 1)} sa</span></div><div class="satir"><span>Kargo endeksi</span><span>${nf(i.kargo_maliyet_endeksi, 0)}</span></div><div class="satir"><span>Gel-Al / dolap</span><span>${i.gelal_nokta} / ${i.akilli_dolap}</span></div><div class="satir"><span>Öncelik skoru</span><span>${nf(i.oncelik_skoru, 1)}</span></div>`; },
    });
    lojBoya('ort_teslim_saat');
    $$('#lojMetrik button').forEach((b) => b.addEventListener('click', () => { $$('#lojMetrik button').forEach((x) => x.classList.toggle('aktif', x === b)); lojBoya(b.dataset.m); }));

    const bolge = {};
    LOJ.forEach((i) => { bolge[i.bolge] = bolge[i.bolge] || { s: 0, w: 0 }; bolge[i.bolge].s += i.ort_teslim_saat * i.hacim_milyar_tl; bolge[i.bolge].w += i.hacim_milyar_tl; });
    const bl = Object.entries(bolge).map(([b, v]) => [b, v.s / v.w]).sort((a, b) => b[1] - a[1]);
    grafik('gTeslimBolge', {
      type: 'bar',
      data: { labels: bl.map((b) => b[0]), datasets: [{ data: bl.map((b) => b[1]), backgroundColor: bl.map((b) => (b[1] > 50 ? RENK.turuncu : '#f9b880')), maxBarThickness: 18 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${nf(c.raw, 1)} saat` } } }, scales: { x: { min: 0 }, y: { grid: { display: false } } } },
    });
    const ust = LOJ.filter((i) => i.oncelik_skoru >= 60);
    const diger = LOJ.filter((i) => i.oncelik_skoru < 60);
    const nokta = (l) => l.map((i) => ({ x: i.hacim_milyar_tl, y: i.ort_teslim_saat, ad: i.ad }));
    grafik('gLojDagilim', {
      type: 'scatter',
      data: { datasets: [
        { label: 'Öncelikli il (skor ≥ 60)', data: nokta(ust), backgroundColor: RENK.turuncu, pointRadius: 6, borderColor: '#fff', borderWidth: 1.5, etiketler: ust.map((i) => i.ad) },
        { label: 'Diğer iller', data: nokta(diger), backgroundColor: RENK.gri, pointRadius: 4.5, borderColor: '#fff', borderWidth: 1.5, etiketler: diger.map((i) => ([34, 6, 7].includes(i.plaka) ? i.ad : '')) },
      ] },
      options: { plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.raw.ad}: ${nf(c.raw.x, 1)} mlr ₺ · ${nf(c.raw.y, 1)} sa` } } },
        scales: { x: { type: 'logarithmic', title: { display: true, text: 'E-ticaret hacmi (milyar ₺, log)' }, max: 4000, ticks: { callback: (v) => ([1, 3, 10, 30, 100, 300, 1000].includes(v) ? v : '') } }, y: { title: { display: true, text: 'Ortalama teslim süresi (saat)' } } } },
    });
    $('#lojTablo').innerHTML = LOJ.slice(0, 25).map((i, k) => `<tr><td>${k + 1}</td><td><b>${esc(i.ad)}</b></td><td class="sayi">${nf(i.oncelik_skoru, 1)}</td><td class="sayi">${nf(i.ort_teslim_saat, 1)}</td><td class="sayi">${i.gelal_nokta}</td><td class="sayi">${i.ek_nokta_ihtiyaci ? '+' + i.ek_nokta_ihtiyaci : '-'}</td><td>${esc(i.oneri)}</td></tr>`).join('');
  }

  // ======================================================================
  // S4 - SATICI
  // ======================================================================
  let SATICI = [];
  function saticiCiz() {
    const anadolu = $('#sadeceAnadolu').checked;
    const liste = SATICI.filter((i) => !anadolu || i.anadolu);
    const tesvik = liste.filter((i) => i.komisyon_indirimi_puan > 0);
    const diger = liste.filter((i) => i.komisyon_indirimi_puan === 0);
    const nokta = (l) => l.map((i) => ({ x: i.satici_sayi_payi, y: i.ihracat_payi, ad: i.ad, ind: i.komisyon_indirimi_puan }));
    grafik('gSaticiDagilim', {
      type: 'scatter',
      data: { datasets: [
        { label: 'Komisyon indirimi önerilen', data: nokta(tesvik), backgroundColor: RENK.turuncu, pointRadius: 6, borderColor: '#fff', borderWidth: 1.5, etiketler: tesvik.map((i, k) => (k < 3 ? i.ad : '')) },
        { label: 'Diğer iller', data: nokta(diger), backgroundColor: RENK.gri, pointRadius: 4.5, borderColor: '#fff', borderWidth: 1.5 },
      ] },
      options: { plugins: { kosegen: { aktif: true }, legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { label: (c) => `${c.raw.ad}: satıcı payı %${nf(c.raw.x, 2)} · ihracat payı %${nf(c.raw.y, 2)}${c.raw.ind ? ` · ${c.raw.ind} puan indirim` : ''}` } } },
        scales: { x: { type: 'logarithmic', title: { display: true, text: 'Trendyol satıcı payı (%, log)' }, ticks: { callback: (v) => ([0.01, 0.1, 1, 10, 100].includes(v) ? v : '') } },
          y: { type: 'logarithmic', title: { display: true, text: 'İhracat payı / üretim potansiyeli (%, log)' }, ticks: { callback: (v) => ([0.01, 0.1, 1, 10, 100].includes(v) ? v : '') } } } },
    });
    $('#tesvikListe').innerHTML = tesvik.slice(0, 8).map((i, k) => `<div class="oneri"><span class="no">${k + 1}</span><div><b>${esc(i.ad)} <span class="rozet">−${i.komisyon_indirimi_puan} puan</span></b><p>İhracat payı %${nf(i.ihracat_payi, 2)}, satıcı payı %${nf(i.satici_sayi_payi, 2)} → üretimine göre ${nf(i.acik_orani, 1)} kat az satıcı. ${esc(i.tesvik_paketi)}</p></div></div>`).join('') || '<div class="bos">Öneri yok.</div>';
    $('#saticiTablo').innerHTML = liste.map((i, k) => `<tr><td>${k + 1}</td><td><b>${esc(i.ad)}</b></td><td>${esc(i.bolge)}</td><td class="sayi">${nf(i.ihracat_milyon_usd, 0)} ${i.ihracat_veri_turu === 'resmi' ? '' : '<span class="rozet gri">t</span>'}</td><td class="sayi">${nf(i.tahmini_satici_sayisi)}</td><td class="sayi">${nf(i.acik_orani, 2)}</td><td class="sayi">${nf(i.tesvik_skoru, 1)}</td><td class="sayi">${i.komisyon_indirimi_puan ? '−' + i.komisyon_indirimi_puan + ' puan' : '-'}</td><td>${esc(i.tesvik_paketi)}</td></tr>`).join('');
  }
  async function saticiYukle() {
    SATICI = await api('/api/satici');
    $('#sadeceAnadolu').addEventListener('change', saticiCiz);
    saticiCiz();
  }

  // ======================================================================
  // S5 - KATEGORİ
  // ======================================================================
  async function stokCiz() {
    const d = await api(`/api/kategori?baslangicAy=${$('#stokBaslangic').value}&ufuk=${$('#stokUfuk').value}`);
    const k = [...d.kategoriler].sort((a, b) => b.stok_payi - a.stok_payi);
    grafik('gStok', {
      type: 'bar',
      data: { labels: k.map((x) => x.ad), datasets: [
        { label: 'Mevcut hacim payı %', data: k.map((x) => x.mevcut_pay), backgroundColor: RENK.s1, maxBarThickness: 12 },
        { label: 'Planlama dönemi talep payı %', data: k.map((x) => x.stok_payi), backgroundColor: RENK.s2, maxBarThickness: 12 },
      ] },
      options: { indexAxis: 'y', plugins: { legend: { position: 'top', align: 'start' }, tooltip: { callbacks: { afterBody: (c) => { const x = k[c[0].dataIndex]; return `Göreli değişim: ${x.goreli_degisim > 0 ? '+' : ''}${nf(x.goreli_degisim, 1)}% → ${x.stok_onerisi}`; } } } }, scales: { y: { grid: { display: false } } } },
    });
    return d;
  }
  async function kategoriYukle() {
    const simdi = new Date().getMonth();
    $('#stokBaslangic').innerHTML = AYLAR_UZUN.map((a, k) => `<option value="${k + 1}" ${k === (simdi + 1) % 12 ? 'selected' : ''}>${a}'dan itibaren</option>`).join('');
    $('#stokBaslangic').addEventListener('change', async () => tabloCiz(await stokCiz()));
    $('#stokUfuk').addEventListener('change', async () => tabloCiz(await stokCiz()));
    const d = await stokCiz();
    const kat = d.kategoriler;
    const medyan = (f) => [...kat].map(f).sort((a, b) => a - b)[Math.floor(kat.length / 2)];
    const maxH = Math.max(...kat.map((x) => x.hacim_milyar_tl));
    grafik('gMatris', {
      type: 'bubble',
      data: { datasets: [{ label: 'Kategoriler', data: kat.map((x) => ({ x: x.buyume_tahmini, y: x.net_katki, r: 6 + 26 * Math.sqrt(x.hacim_milyar_tl / maxH), k: x })), backgroundColor: 'rgba(242,122,26,.55)', borderColor: RENK.turuncu, borderWidth: 1.5, etiketUst: true, etiketler: kat.map((x) => x.ad.split(/[ ,]/)[0]) }] },
      options: { plugins: { legend: { display: false }, ceyrek: { x: medyan((x) => x.buyume_tahmini), y: medyan((x) => x.net_katki) },
        tooltip: { callbacks: { label: (c) => { const x = c.raw.k; return [`${x.ad} (${x.ceyrek})`, `Büyüme %${nf(x.buyume_tahmini, 0)} · net katkı %${nf(x.net_katki, 1)}`, `Hacim ${nf(x.hacim_milyar_tl, 0)} mlr ₺ · iade %${nf(x.iade_orani, 1)}`]; } } } },
        scales: { x: { title: { display: true, text: 'Büyüme tahmini (%)' }, suggestedMin: 38, suggestedMax: 68 }, y: { title: { display: true, text: 'Net katkı marjı (%)' }, suggestedMin: 5, suggestedMax: 20 } } },
    });
    $('#kategoriListe').innerHTML = kat.slice(0, 5).map((x, k) => `<div class="oneri"><span class="no">${k + 1}</span><div><b>${esc(x.ad)} <span class="rozet ${x.ceyrek === 'Yıldız' ? '' : 'gri'}">${x.ceyrek}</span></b><p>Skor ${nf(x.oncelik_skoru, 1)} · büyüme %${nf(x.buyume_tahmini, 0)} · net katkı %${nf(x.net_katki, 1)} · ${nf(x.hacim_milyar_tl, 0)} mlr ₺</p></div></div>`).join('');
    // Isı haritası
    const isiRenk = (v) => { const t = Math.max(0, Math.min(1, (v - 0.8) / 0.65)); const i = Math.min(4, Math.floor(t * 5)); return [RAMPA[i], i >= 3 ? '#fff' : '#191c2b']; };
    $('#isiHarita').innerHTML = '<div></div>' + AYLAR.map((a) => `<div class="ay">${a}</div>`).join('') +
      d.sezon.map((s) => `<div class="etk" title="${esc(s.ad)}">${esc(s.ad)}</div>` + s.aylar.map((v, m) => { const [bg, fg] = isiRenk(v); return `<div class="h" style="background:${bg};color:${fg}" title="${esc(s.ad)} · ${AYLAR_UZUN[m]}: ${nf(v, 2)}">${nf(v, 2)}</div>`; }).join('')).join('');
    tabloCiz(d);
  }
  function tabloCiz(d) {
    const tur = (v, t) => `${v}${t === 'tahmin' ? ' <span class="rozet gri">t</span>' : ''}`;
    $('#kategoriTablo').innerHTML = d.kategoriler.map((x) => `<tr><td><b>${esc(x.ad)}</b></td><td><span class="rozet ${x.ceyrek === 'Yıldız' ? '' : 'gri'}">${x.ceyrek}</span></td>
      <td class="sayi">${tur(nf(x.hacim_milyar_tl, 1), x.hacim_veri_turu)}</td><td class="sayi">${x.eticaret_ticaret_payi == null ? '-' : nf(x.eticaret_ticaret_payi, 1)}</td>
      <td class="sayi">${tur(nf(x.iade_orani, 1), x.iade_veri_turu)}</td><td class="sayi">${tur(nf(x.ort_komisyon_orani, 1), 'tahmin')}</td><td class="sayi">${tur(nf(x.buyume_tahmini, 0), 'tahmin')}</td>
      <td class="sayi">${nf(x.net_katki, 1)}</td><td class="sayi">${nf(x.oncelik_skoru, 1)}</td>
      <td><span class="rozet ${x.stok_onerisi === 'Stoğu artır' ? 'yesil' : x.stok_onerisi === 'Stoğu azalt' ? 'kirmizi' : 'gri'}">${x.stok_onerisi}</span></td></tr>`).join('');
  }

  // ======================================================================
  // KAYNAKLAR
  // ======================================================================
  async function kaynakYukle() {
    const k = await api('/api/kaynaklar');
    $('#kaynakListe').innerHTML = k.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.ad)}</a><br><small style="color:var(--metin-3)">${esc(x.kullanim)}</small></li>`).join('');
  }

  const YUKLE = { genel: genelYukle, butce: butceYukle, kampanya: kampanyaYukle, lojistik: lojistikYukle, satici: saticiYukle, kategori: kategoriYukle, kaynaklar: kaynakYukle };

  // ---------------- Başlangıç ----------------
  api('/api/ben').then((y) => {
    $('#kullaniciAd').textContent = y.adSoyad;
    $('#kullaniciRol').textContent = y.rol === 'direktor' ? 'Direktör · ' + y.kullaniciAdi : 'Analist · ' + y.kullaniciAdi;
    $('#avatar').textContent = y.adSoyad.split(' ').map((s) => s[0]).slice(0, 2).join('');
  });
  const ilk = location.hash.slice(1);
  if (ilk && YUKLE[ilk] && ilk !== 'genel') { yuklendi.genel = true; genelYukle().then(() => bolumAc(ilk)); }
  else bolumAc('genel');
})();
