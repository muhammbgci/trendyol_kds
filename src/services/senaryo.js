/**
 * Trendyol KDS - Senaryo analizi (6 ay / 12 ay)
 * ------------------------------------------------------------------
 * "Ne olur?" analizi: yönetici bir ekrandaki varsayımları (bütçe, indirim,
 * yeni Gel-Al noktası, komisyon teşviki) değiştirir; model önümüzdeki 12 ayı
 * ay ay hesaplar ve 6. ile 12. ay sonundaki sonuçları verir
 * (ekranda Baz piyasa senaryosu gösterilir; Kötümser / İyimser de hesaplanır).
 *
 * S3 (lojistik) ve S4 (satıcı) BÖLGE BAZLIDIR: yönetici önce kararın uygulanacağı yeri
 * (Türkiye geneli, 7 bölgeden biri ya da tek bir il) seçer; hesap il il yapılır.
 * S1 (reklam bütçesi) ve S2 (kampanya) Türkiye geneli için hesaplanır.
 *
 * Bu modül bir seçeneği önermez ve "en iyi" değeri işaretlemez. Kararı yönetici verir.
 *
 * Tüm model sabitleri model_varsayimlari tablosundan okunur (aşağıdaki
 * VARSAYILAN değerler yalnızca tablo boşsa kullanılır).
 */

const AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const AY_UZUN = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const UFUKLAR = [6, 12];
const TR_BUYUME_2025 = 52.2; // ETBİS 2025 nominal büyüme (il büyümelerinin ağırlıklı ortalaması)
const TR_TESLIM = 42.2;
const BNPL_BUGUN = 4.8;

const VARSAYILAN = {
  hacim_2026_buyume: 40, trendyol_payi: 20,
  roas_buyuksehir: 6, roas_anadolu: 9, doygunluk: 1, gecikme_buyuksehir: 1, gecikme_anadolu: 3,
  esneklik: 1.5, katilim: 35, bnpl_etkisi: 0.4, net_komisyon: 12.42,
  gelal_tavan: 40, teslim_etkisi: 35, maliyet_etkisi: 30, express_etkisi: 15, nokta_maliyeti: 40, dolap_maliyeti: 350, express_maliyeti: 25,
  yakalama: 0.6, dogal_artis: 10, satici_aylik_satis: 120, olgunlasma: 3, ort_komisyon: 15, edinme_maliyeti: 15,
};

// Ekranlarda gösterilen sonuç göstergeleri (ilk gösterge çubuk grafiğin varsayılanıdır)
// kapsam: gösterge yalnızca bu kapsam türlerinde what-if kartı olur (yoksa hepsinde)
const METRIKLER = {
  S1: [
    { anahtar: 'ek_satis', ad: 'Reklam kaynaklı ek satış', birim: 'mlr ₺', ondalik: 1 },
    { anahtar: 'roas', ad: 'Reklam getirisi (1 ₺ reklamın satışı)', birim: '×', ondalik: 2 },
    { anahtar: 'anadolu_ek_payi', ad: "Ek satışın Anadolu'dan gelen kısmı", birim: '%', ondalik: 1 },
  ],
  S2: [
    { anahtar: 'kampanya_ek', ad: 'Kampanya + BNPL kaynaklı ek satış', birim: 'mlr ₺', ondalik: 1 },
    { anahtar: 'indirim_maliyeti', ad: 'Platformun indirim maliyeti', birim: 'mlr ₺', ondalik: 1 },
    { anahtar: 'net_etki', ad: 'Platforma net etki (komisyon − indirim)', birim: 'mlr ₺', ondalik: 1 },
  ],
  S3: [
    { anahtar: 'tr_teslim', ad: 'Ortalama teslim süresi', birim: 'saat', ondalik: 1 },
    { anahtar: 'uzun_teslim_il', ad: 'Teslimatı 55 saati aşan il', birim: 'il', ondalik: 0, kapsam: ['TR', 'bolge'] },
    { anahtar: 'gelal_yogunlugu', ad: '100 bin kişiye düşen Gel-Al noktası', birim: 'nokta', ondalik: 1, kapsam: ['il'] },
    { anahtar: 'yatirim', ad: 'Kurulum yatırımı', birim: 'mn ₺', ondalik: 0 },
  ],
  S4: [
    { anahtar: 'ek_satici', ad: 'Teşvikle gelen yeni satıcı', birim: 'satıcı', ondalik: 0 },
    { anahtar: 'ek_satis', ad: 'Yeni satıcıların ek satışı', birim: 'mn ₺', ondalik: 0 },
    { anahtar: 'net_komisyon', ad: 'Net komisyon etkisi', birim: 'mn ₺', ondalik: 0 },
  ],
};

// ---------------- yardımcılar ----------------
const toplam = (d, f = (x) => x) => d.reduce((a, x) => a + f(x), 0);
const yuvarla = (v, b = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** b) / 10 ** b : null);
const ufukla = (aylik, f) => UFUKLAR.map((H) => toplam(aylik.slice(0, H), f));
const sonAy = (aylik, f) => UFUKLAR.map((H) => f(aylik[H - 1]));
// Göstergelerin 12 aylık seyri: her ayın kendi değeri (aylık tutar ya da o ay sonundaki durum)
const seyir = (aylik, fonksiyonlar) => Object.fromEntries(Object.entries(fonksiyonlar).map(([k, f]) => [k, aylik.map(f)]));
const hataVer = (mesaj) => { throw Object.assign(new Error(mesaj), { durum: 400 }); };
const nominalBuyume = (p, ps) => ((1 + p.enflasyon / 100) * (1 + ps.reel_buyume / 100) - 1) * 100;
// 2026 ortalama seviyesine göre büyüme çarpanı: t. ay, 2026'nın ortasından (t + 5,5) ay sonradır
const buyumeCarpani = (g, t) => (1 + g / 100) ** ((t + 5.5) / 12);

/** Projeksiyonun 12 ayı: bir sonraki aydan başlar */
function donemAylari(bugun = new Date()) {
  return Array.from({ length: 12 }, (_, k) => {
    const d = new Date(bugun.getFullYear(), bugun.getMonth() + 1 + k, 1);
    return { t: k + 1, yil: d.getFullYear(), ay: d.getMonth(), gun: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
      bas: d, etiket: `${AY_KISA[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` };
  });
}

/** Parametreleri (kapsama göre hazırlanmış) tanımlara göre doğrular ve sınırlar; bilinmeyen anahtarları atar */
function parametreleriHazirla(gelen, tanimlar) {
  const p = {};
  tanimlar.forEach((d) => {
    let v = gelen?.[d.anahtar] == null ? NaN : Number(gelen[d.anahtar]);
    if (!Number.isFinite(v)) v = d.varsayilan;
    p[d.anahtar] = Math.min(d.max_deger, Math.max(d.min_deger, v));
  });
  return p;
}

/** Piyasa talebi: genel e-ticaret hacmi (milyar ₺), ay ay */
function pazarSerisi(p, ps, v, V, aylar) {
  const g = nominalBuyume(p, ps);
  const yil2025 = v.yillik.find((y) => y.yil === 2025) || v.yillik[v.yillik.length - 1];
  const a2026 = yil2025.hacim_milyar_tl * (1 + V.hacim_2026_buyume / 100);
  return { g, a2026, seri: aylar.map((a) => (a2026 / 12) * v.mevsim[a.ay].katsayi * buyumeCarpani(g, a.t)) };
}

// =====================================================================
// S1 - Reklam bütçesi: büyükşehir / Anadolu dağılımının etkisi
//   Ek satış = ROAS × S × (1 − e^(−bütçe / S)) × (1 − e^(−t / gecikme)) × talep çarpanı
//   S (doygunluk ölçeği) = grubun aylık Trendyol satışının %doygunluk kadarı
// =====================================================================
function s1Hesap(p, ps, v, V, aylar) {
  const anadoluPayi = p.anadolu_payi;
  const { g } = pazarSerisi(p, ps, v, V, aylar);
  const pazar = pazarSerisi(p, ps, v, V, aylar).seri;
  const gruplar = [true, false].map((b) => {
    const il = v.iller.filter((i) => !!i.buyuksehir === b);
    const hacim = toplam(il, (i) => i.hacim_milyar_tl);
    return {
      ad: b ? 'buyuksehir' : 'anadolu', pay: toplam(il, (i) => i.pazar_payi) / 100,
      buyume: toplam(il, (i) => i.buyume_orani * i.hacim_milyar_tl) / hacim,
      roas: b ? V.roas_buyuksehir : V.roas_anadolu, gecikme: b ? V.gecikme_buyuksehir : V.gecikme_anadolu,
      butce: (p.aylik_butce / 1000) * (b ? 1 - anadoluPayi / 100 : anadoluPayi / 100), // milyar ₺ / ay
    };
  });
  return aylar.map((a, k) => {
    const satir = { etiket: a.etiket, butce: p.aylik_butce / 1000 };
    gruplar.forEach((gr) => {
      // Grubun büyümesi Türkiye büyümesine göre ölçeklenir (2025 il büyümeleri)
      const gG = g * (gr.buyume / TR_BUYUME_2025);
      const baz = (pazar[k] / buyumeCarpani(g, a.t)) * gr.pay * buyumeCarpani(gG, a.t) * (V.trendyol_payi / 100);
      const S = baz * (V.doygunluk / 100);
      const ek = gr.butce > 0 ? gr.roas * S * (1 - Math.exp(-gr.butce / S)) * (1 - Math.exp(-a.t / gr.gecikme)) * ps.talep_carpani : 0;
      satir[gr.ad + '_baz'] = baz; satir[gr.ad + '_ek'] = ek;
    });
    return satir;
  });
}
function s1(p, ps, v, V, aylar) {
  const aylik = s1Hesap(p, ps, v, V, aylar);
  const ek = ufukla(aylik, (x) => x.buyuksehir_ek + x.anadolu_ek);
  const anadoluEk = ufukla(aylik, (x) => x.anadolu_ek);
  const butce = ufukla(aylik, (x) => x.butce);
  return {
    metrikler: {
      ek_satis: ek,
      roas: ek.map((e, i) => (butce[i] ? e / butce[i] : 0)),
      anadolu_ek_payi: ek.map((e, i) => (e ? (anadoluEk[i] / e) * 100 : 0)),
      anadolu_payi_son: sonAy(aylik, (x) => ((x.anadolu_baz + x.anadolu_ek) / (x.anadolu_baz + x.anadolu_ek + x.buyuksehir_baz + x.buyuksehir_ek)) * 100),
      butce,
    },
    aylik: aylik.map((x) => ({ etiket: x.etiket, buyuksehir_ek: x.buyuksehir_ek, anadolu_ek: x.anadolu_ek })),
    seyir: seyir(aylik, {
      ek_satis: (x) => x.buyuksehir_ek + x.anadolu_ek,
      roas: (x) => (x.butce ? (x.buyuksehir_ek + x.anadolu_ek) / x.butce : 0),
      anadolu_ek_payi: (x) => (x.buyuksehir_ek + x.anadolu_ek ? (x.anadolu_ek / (x.buyuksehir_ek + x.anadolu_ek)) * 100 : 0),
    }),
  };
}

// =====================================================================
// S2 - Kampanya ve ödeme: indirim derinliği, platform katkısı, BNPL
// =====================================================================
function kampanyaKapsamasi(kampanyalar, aylar) {
  // Dönemdeki kampanya / bayram / özel gün takvimi. Dini bayramlar her yıl kaydığı için yalnızca
  // tablodaki tarihleriyle; diğer dönemler (Efsane Kasım, Yılbaşı, Siber Pazartesi...) her yıl tekrarlanır.
  const tekrarlar = (ad) => !/ramazan|kurban/i.test(ad);
  const yillar = [...new Set(aylar.map((a) => a.yil))];
  const gun = (s) => new Date(s + 'T12:00:00');
  const donemler = [];
  kampanyalar.filter((k) => k.tur !== 'sezon').forEach((k) => {
    const b = gun(k.baslangic), s = gun(k.bitis);
    const adlandir = (yb) => k.ad.replace(/\s\d{4}$/, '') + ' ' + (k.ad.startsWith('Yılbaşı') ? yb + 1 : yb);
    if (!tekrarlar(k.ad)) donemler.push({ ad: k.ad, b, s });
    else yillar.forEach((y) => {
      const fark = y - b.getFullYear();
      const yb = new Date(b), ys = new Date(s); yb.setFullYear(b.getFullYear() + fark); ys.setFullYear(s.getFullYear() + fark);
      donemler.push({ ad: adlandir(yb.getFullYear()), b: yb, s: ys });
    });
  });
  return aylar.map((a) => {
    const gunler = new Set(), adlar = new Set();
    donemler.forEach((d) => {
      for (let g = 1; g <= a.gun; g++) {
        const x = new Date(a.yil, a.ay, g, 12);
        if (x >= new Date(d.b.getFullYear(), d.b.getMonth(), d.b.getDate()) && x <= new Date(d.s.getFullYear(), d.s.getMonth(), d.s.getDate(), 23)) { gunler.add(g); adlar.add(d.ad); }
      }
    });
    return { oran: gunler.size / a.gun, donemler: [...adlar] };
  });
}
function s2(p, ps, v, V, aylar) {
  const pazar = pazarSerisi(p, ps, v, V, aylar).seri;
  const kapsama = kampanyaKapsamasi(v.kampanyalar, aylar);
  const d = p.indirim_orani;
  const artis = (V.esneklik * d * (1 - d / 100)) / 100 * ps.talep_carpani; // kampanyalı üründe talep artışı
  const aylik = aylar.map((a, k) => {
    const hacim = (pazar[k] * V.trendyol_payi) / 100;
    const kampanyali = hacim * kapsama[k].oran * (V.katilim / 100);
    const kampanyaEk = kampanyali * artis;
    const bnplEk = hacim * ((p.bnpl_payi - BNPL_BUGUN) * V.bnpl_etkisi) / 100 * ps.talep_carpani;
    const maliyet = (kampanyali + kampanyaEk) * (d / 100) * (p.platform_katkisi / 100);
    const komisyon = ((kampanyaEk + bnplEk) * V.net_komisyon) / 100;
    return { etiket: a.etiket, hacim: hacim + kampanyaEk + bnplEk, kampanya_ek: kampanyaEk, bnpl_ek: bnplEk, maliyet, komisyon,
      net: komisyon - maliyet, kapsama: kapsama[k].oran * 100, donemler: kapsama[k].donemler };
  });
  return {
    metrikler: {
      net_etki: ufukla(aylik, (x) => x.net), kampanya_ek: ufukla(aylik, (x) => x.kampanya_ek + x.bnpl_ek), bnpl_ek: ufukla(aylik, (x) => x.bnpl_ek),
      indirim_maliyeti: ufukla(aylik, (x) => x.maliyet), toplam_hacim: ufukla(aylik, (x) => x.hacim),
    },
    aylik: aylik.map((x) => ({ etiket: x.etiket, kampanya_ek: x.kampanya_ek, bnpl_ek: x.bnpl_ek, maliyet: x.maliyet, net: x.net, kapsama: x.kapsama, donemler: x.donemler })),
    seyir: seyir(aylik, { kampanya_ek: (x) => x.kampanya_ek + x.bnpl_ek, indirim_maliyeti: (x) => x.maliyet, net_etki: (x) => x.net }),
  };
}

// =====================================================================
// KAPSAM (S3 ve S4): kararın uygulanacağı yer
//   'TR' = Türkiye geneli · 'B5' = bolgeler.id 5 · 'I55' = plaka 55
//   Hesap il düzeyindedir: bölge sonucu illerinin, Türkiye sonucu 81 ilin toplamıdır.
// =====================================================================
const BOLGESEL_SORULAR = ['S3', 'S4'];

function kapsamCoz(kod, veri) {
  const k = String(kod || 'TR').toUpperCase();
  if (k === 'TR') return { kod: 'TR', tur: 'TR', ad: 'Türkiye geneli', iller: veri.iller };
  const no = Number(k.slice(1));
  if (/^B\d+$/.test(k)) {
    const iller = veri.iller.filter((i) => i.bolge_id === no);
    if (iller.length) return { kod: k, tur: 'bolge', ad: iller[0].bolge, bolge_id: no, iller };
  }
  if (/^I\d+$/.test(k)) {
    const il = veri.iller.find((i) => i.plaka === no);
    if (il) return { kod: k, tur: 'il', ad: il.ad, bolge_id: il.bolge_id, plaka: no, iller: [il] };
  }
  return hataVer('Geçersiz bölge ya da il.');
}
/** 7 bölge, e-ticaret payına göre sıralı (sonuca göre değil: panel sıralama önermez) */
function bolgeler(veri) {
  const g = {};
  veri.iller.forEach((i) => {
    const b = (g[i.bolge_id] ||= { kod: 'B' + i.bolge_id, ad: i.bolge, pay: 0, iller: [] });
    b.pay += i.pazar_payi; b.iller.push(i);
  });
  return Object.values(g).sort((a, b) => b.pay - a.pay);
}
/** Kapsamın alt birimleri: Türkiye -> 7 bölge, bölge -> illeri, il -> yok */
function altBirimler(kapsam, veri) {
  if (kapsam.tur === 'TR') return bolgeler(veri);
  if (kapsam.tur === 'il') return [];
  return [...kapsam.iller].sort((a, b) => b.pazar_payi - a.pazar_payi).map((i) => ({ kod: 'I' + i.plaka, ad: i.ad, iller: [i] }));
}
/** Aynı düzeydeki birimler: bölge -> 7 bölge, il -> aynı bölgenin illeri */
const kardesler = (kapsam, veri) => (kapsam.tur === 'il' ? altBirimler(kapsamCoz('B' + kapsam.bolge_id, veri), veri) : bolgeler(veri));

// Yeni teslimat noktaları: nüfus × (teslim süresi / Türkiye ortalaması) ağırlığıyla dağılır
const teslimAgirligi = (i) => i.nufus * (i.ort_teslim_saat / TR_TESLIM);
const enYavas = (iller, n) => new Set([...iller].sort((a, b) => b.ort_teslim_saat - a.ort_teslim_saat).slice(0, n).map((i) => i.plaka));
// Adet olarak girilen (olcek = 'mutlak') kaydırıcılarda kapsamın ülke içindeki ağırlığı (0-1)
const mutlakAgirlik = (anahtar, kapsam, veri) => (anahtar === 'express_il' ? kapsam.iller.length / veri.iller.length
  : toplam(kapsam.iller, teslimAgirligi) / toplam(veri.iller, teslimAgirligi));

/**
 * Kaydırıcıların seçilen kapsamdaki aralığı ve varsayılanı. Türkiye genelinde tablo değerleri aynen
 * kullanılır; bölgede / ilde adetler ülke varsayılanının oraya düşen kısmıdır, oranlar değişmez.
 */
const ADIMLAR = [1, 5, 10, 25, 50];
function kapsamTanimlari(soru, kapsam, veri) {
  const ilgili = veri.tanimlar.filter((d) => d.soru === 'ORTAK' || d.soru === soru)
    .map((d) => ({ ...d, min_deger: Number(d.min_deger), max_deger: Number(d.max_deger), adim: Number(d.adim), varsayilan: Number(d.varsayilan) }));
  if (kapsam.tur === 'TR') return ilgili;
  const enOran = soru === 'S4' && kapsam.tur === 'bolge' ? enYuksekOran(kapsam, veri) : 0;
  return ilgili.filter((d) => d.anahtar !== 'oran_esigi' || enOran >= d.min_deger) // tek ilde ve satıcı açığı olmayan bölgede eşik yoktur
    .map((d) => {
      if (d.anahtar === 'oran_esigi') return { ...d, max_deger: Math.min(d.max_deger, +(Math.floor(enOran / d.adim + 1e-9) * d.adim).toFixed(2)) }; // eşik, bölgenin en yüksek oranını aşmaz
      if (d.olcek !== 'mutlak') return d;
      if (d.anahtar === 'express_il') {
        const n = kapsam.iller.length, secili = enYavas(veri.iller, d.varsayilan);
        return { ...d, max_deger: Math.min(d.max_deger, n), varsayilan: kapsam.iller.filter((i) => secili.has(i.plaka)).length };
      }
      const w = mutlakAgirlik(d.anahtar, kapsam, veri), ust = Math.min(d.max_deger, d.max_deger * w * 2);
      const adim = ADIMLAR.find((a) => a >= ust / 100) || d.adim;
      return { ...d, min_deger: 0, adim, max_deger: Math.max(10 * adim, Math.ceil(ust / adim) * adim), varsayilan: Math.round((d.varsayilan * w) / adim) * adim };
    });
}

/** Aynı kararın başka bir bölge / ildeki karşılığı: oranlar aynı kalır, adetler o yerin büyüklüğüne göre ölçeklenir */
function olcekle(p, kaynak, hedef, hedefTanimlar, veri) {
  const y = parametreleriHazirla({}, hedefTanimlar);
  hedefTanimlar.filter((d) => d.anahtar in p).forEach((d) => {
    if (d.olcek !== 'mutlak') { y[d.anahtar] = p[d.anahtar]; return; }
    const v = (p[d.anahtar] * mutlakAgirlik(d.anahtar, hedef, veri)) / mutlakAgirlik(d.anahtar, kaynak, veri);
    y[d.anahtar] = d.anahtar === 'express_il' ? Math.round(v) : v;
  });
  return y;
}

/**
 * İllerin e-ticaret hacmindeki payı: t = 0 (bugün) ... 12. ay. İlin büyümesi, Türkiye büyümesinin
 * 2025'teki il farkına göre ölçeklenmiş halidir; payların toplamı her ay 1'dir.
 */
function ilPaylari(g, iller) {
  const pay = Object.fromEntries(iller.map((i) => [i.plaka, []]));
  for (let t = 0; t <= 12; t++) {
    const ham = iller.map((i) => i.pazar_payi * buyumeCarpani(g * (i.buyume_orani / TR_BUYUME_2025), t)), tH = toplam(ham);
    iller.forEach((i, k) => pay[i.plaka].push(ham[k] / tH));
  }
  return pay;
}
/** Bir piyasa durumunun ortak girdileri (bütün bölgeler için bir kez hesaplanır) */
function ortam(p, ps, veri, V, aylar) {
  const { g, seri } = pazarSerisi(p, ps, veri, V, aylar), pay = ilPaylari(g, veri.iller);
  return { ps, veri, V, aylar, g, pay,
    satis: (i, k) => seri[k] * pay[i.plaka][k + 1] * (V.trendyol_payi / 100) * 1000 }; // ilin aylık Trendyol satışı, milyon ₺
}
/** Bugünden itibaren birikimli e-ticaret büyümesi (%), mevsim etkisi hariç */
const turkiyeBuyumesi = (o) => o.aylar.map((a) => ((1 + o.g / 100) ** (a.t / 12) - 1) * 100);
function ilBuyumesi(o, iller) {
  const pay = (t) => toplam(iller, (i) => o.pay[i.plaka][t]);
  return o.aylar.map((a) => ((1 + o.g / 100) ** (a.t / 12) * (pay(a.t) / pay(0)) - 1) * 100);
}

// ---------------------------------------------------------------------
// S3 ve S4 iki parçadır:
//   hucre(p, iller, o) -> Map(plaka -> 12 aylık toplanabilir değerler)
//   cikti(aylik)       -> toplanmış 12 aydan göstergeler, ayrıntı serisi ve 12 aylık seyir
// ---------------------------------------------------------------------
const ilIl = (iller, f) => new Map(iller.map((i) => [i.plaka, f(i)]));

// =====================================================================
// S3 - Lojistik: yeni Gel-Al noktası, akıllı dolap, Express ağı
//   Gel-Al kullanım payı u(d) = tavan × (1 − e^(−d / 10)), d = 100 bin kişiye düşen nokta
//   Teslim = bugünkü × eğilim^(t/12) × (1 − teslim_etkisi × Δu) × (1 − Express etkisi)
//   Yatırımlar 12 ayda eşit hızla devreye girer ve yalnızca seçilen kapsamdaki illere yapılır.
// =====================================================================
const S3 = {
  hucre(p, iller, o) {
    const { V } = o, u = (d) => (V.gelal_tavan / 100) * (1 - Math.exp(-d / 10));
    const tA = toplam(iller, teslimAgirligi), express = enYavas(iller, p.express_il);
    return ilIl(iller, (i) => {
      const a = teslimAgirligi(i) / tA, yeniG = p.yeni_gelal * a, yeniD = p.yeni_dolap * a, ex = express.has(i.plaka);
      const yogunluk = (f) => ((i.gelal_nokta + yeniG * f + 2 * (i.akilli_dolap + yeniD * f)) / i.nufus) * 1e5;
      return o.aylar.map((ay) => {
        const f = Math.min(1, ay.t / 12), egilim = (1 - o.ps.lojistik_iyilesme / 100) ** (ay.t / 12);
        const teslim = i.ort_teslim_saat * egilim * (1 - (V.teslim_etkisi / 100) * (u(yogunluk(f)) - u(yogunluk(0)))) * (ex ? 1 - (V.express_etkisi / 100) * f : 1);
        return { h: i.hacim_milyar_tl, teslim_h: teslim * i.hacim_milyar_tl, uzun: teslim > 55 ? 1 : 0, nokta: i.gelal_nokta + yeniG * f, nufus: i.nufus,
          yatirim: f * (yeniG * V.nokta_maliyeti / 1000 + yeniD * V.dolap_maliyeti / 1000 + (ex ? V.express_maliyeti : 0)) };
      });
    });
  },
  cikti(aylik) {
    const m = { tr_teslim: (x) => x.teslim_h / x.h, uzun_teslim_il: (x) => x.uzun, gelal_yogunlugu: (x) => (x.nokta / x.nufus) * 1e5, yatirim: (x) => x.yatirim };
    return { metrikler: Object.fromEntries(Object.entries(m).map(([k, f]) => [k, sonAy(aylik, f)])), aylik: aylik.map((x) => ({ teslim: m.tr_teslim(x) })), seyir: seyir(aylik, m) };
  },
  ek(p, kapsam) {
    const ex = enYavas(kapsam.iller, p.express_il);
    return { express_iller: kapsam.iller.filter((i) => ex.has(i.plaka)).map((i) => i.ad) };
  },
};

// =====================================================================
// S4 - Satıcı teşviki: hedef illerde komisyon indirimi
//   Açık = (üretim payı − satıcı payı) × toplam satıcı  (üretimine göre eksik satıcı)
//   Teşvik süresince her ay açığın (yakalama × indirim × esneklik)%'i kapanır.
//   İndirim, teşvik süresince hedef illerdeki tüm satıcılara uygulanır.
//   Açığı olmayan ilde teşvik, doğal satıcı kazanımını hızlandırır: doğal yeni satıcı × (dogal_artis × indirim × esneklik)%
//   Hedef: kapsamda oranı eşiğin üzerindeki iller (üretim payı ≥ %0,5); tek il seçildiyse o ilin kendisi,
//   bölgede oranı 1'i geçen il yoksa (Doğu Anadolu) bölgenin tüm illeri.
// =====================================================================
function s4Oranlar(veri) {
  const tIhr = toplam(veri.iller, (i) => i.ihracat_milyon_usd), tSat = toplam(veri.iller, (i) => i.satici_sayisi);
  return (i) => {
    const uretim = (i.ihracat_milyon_usd / tIhr) * 100, satici = (i.satici_sayisi / tSat) * 100;
    return { uretim, oran: uretim / satici, acik: Math.max(0, ((uretim - satici) / 100) * tSat) };
  };
}
// Bölgede hedef olabilecek illerin (üretim payı ≥ %0,5) en yüksek oranı; yoksa 0
function enYuksekOran(kapsam, veri) {
  const oranlar = s4Oranlar(veri);
  return Math.max(0, ...kapsam.iller.map(oranlar).filter((r) => r.uretim >= 0.5).map((r) => r.oran));
}
const s4Hedef = (p, r) => p.oran_esigi == null || (r.uretim >= 0.5 && r.oran >= p.oran_esigi);
const S4 = {
  hucre(p, iller, o) {
    const { V, ps } = o, oranlar = s4Oranlar(o.veri);
    const hiz = (V.yakalama / 100) * p.komisyon_indirimi * ps.satici_esneklik;
    const dogalHiz = (V.dogal_artis / 100) * p.komisyon_indirimi * ps.satici_esneklik;
    const S0 = V.satici_aylik_satis / 1000; // milyon ₺ / ay
    const olgun = (yas) => 1 - Math.exp(-yas / V.olgunlasma);
    return ilIl(iller, (i) => {
      const r = oranlar(i), hedef = s4Hedef(p, r);
      const dogal = i.satici_sayisi * ((1 + ps.satici_buyume / 100) ** (1 / 12) - 1);
      let acik = r.acik;
      const kohort = []; // teşvikle gelen satıcı, ay ay
      return o.aylar.map((a, k) => {
        const satis = o.satis(i, k);
        if (!hedef) return { satis, tesvik_satici: 0, ek: 0, net: 0 };
        const aktif = a.t <= p.tesvik_suresi, tesvik = !aktif ? 0 : r.acik > 0 ? acik * hiz : dogal * dogalHiz;
        if (r.acik > 0) acik -= tesvik; kohort.push(tesvik);
        const ek = toplam(kohort.map((n, c) => n * S0 * olgun(k - c + 0.5)));
        const mevcut = i.satici_sayisi * S0 + toplam(kohort.map((_, c) => dogal * S0 * olgun(k - c + 0.5)));
        const ind = aktif ? p.komisyon_indirimi : 0;
        // Teşvikli gelir (mevcut + doğal + teşvikle gelen, indirimli oran) − teşviksiz gelir (mevcut + doğal, tam oran)
        const net = (mevcut + ek) * (V.ort_komisyon - ind) / 100 - tesvik * V.edinme_maliyeti / 1000 - mevcut * V.ort_komisyon / 100;
        return { satis, tesvik_satici: tesvik, ek, net };
      });
    });
  },
  cikti(aylik) {
    let kum = 0;
    return {
      metrikler: { ek_satici: ufukla(aylik, (x) => x.tesvik_satici), ek_satis: ufukla(aylik, (x) => x.ek), net_komisyon: ufukla(aylik, (x) => x.net) },
      aylik: aylik.map((x) => ({ tesvik_satici: x.tesvik_satici, net: x.net, kumulatif: (kum += x.net) })),
      seyir: seyir(aylik, { ek_satici: (x) => x.tesvik_satici, ek_satis: (x) => x.ek, net_komisyon: (x) => x.net }),
    };
  },
  ek(p, kapsam, o) {
    const oranlar = s4Oranlar(o.veri);
    return { hedef_iller: kapsam.iller.map((i) => ({ ad: i.ad, ...oranlar(i) })).filter((r) => s4Hedef(p, r)).sort((a, b) => b.oran - a.oran)
      .map((r) => ({ ad: r.ad, oran: r.oran, acik: r.acik })) };
  },
};
const BOLGESEL = { S3, S4 };

// İl hücrelerini verilen iller için ay ay toplar
function hucreTopla(hucreler, iller) {
  return Array.from({ length: 12 }, (_, k) => {
    const t = {};
    iller.forEach((i) => Object.entries(hucreler.get(i.plaka)[k]).forEach(([a, x]) => { t[a] = (t[a] || 0) + x; }));
    return t;
  });
}

/** S3 / S4: seçilen kapsamın sonucu + (ayrıntı istenirse) bölge kırılımları ve büyüme serileri */
function bolgeselHesap(soru, p, kapsam, ps, veri, V, aylar, ayrinti) {
  const M = BOLGESEL[soru], o = ortam(p, ps, veri, V, aylar);
  const hucreler = M.hucre(p, kapsam.iller, o);
  const c = M.cikti(hucreTopla(hucreler, kapsam.iller));
  const s = { metrikler: c.metrikler, seyir: c.seyir, aylik: c.aylik.map((x, k) => ({ etiket: aylar[k].etiket, ...x })), ek: M.ek(p, kapsam, o) };
  if (!ayrinti) return s;
  const ozet = (h, iller) => M.cikti(hucreTopla(h, iller)).metrikler;
  const alt = altBirimler(kapsam, veri), kardes = kardesler(kapsam, veri);
  // Planın bölgelere (illere) dağılımı
  s.dagilim = alt.map((b) => ({ kod: b.kod, ad: b.ad, metrikler: ozet(hucreler, b.iller) }));
  // Aynı karar diğer bölgelerde (bölgenin diğer illerinde) uygulansaydı
  s.kiyas = kapsam.tur === 'TR' ? [] : kardes.map((b) => {
    const k = kapsamCoz(b.kod, veri);
    const pb = b.kod === kapsam.kod ? p : olcekle(p, kapsam, k, kapsamTanimlari(soru, k, veri), veri);
    return { kod: b.kod, ad: b.ad, metrikler: ozet(M.hucre(pb, b.iller, o), b.iller) };
  });
  // Büyüme: Türkiye geneli (genel büyüme), seçilen kapsam ve bölgeler. S4'te satis / ek (milyon ₺) planın büyümeye etkisini verir
  const satis = (iller) => { if (soru !== 'S4') return {}; const t = hucreTopla(hucreler, iller); return { satis: t.map((x) => x.satis), ek: t.map((x) => x.ek) }; };
  s.buyume = { turkiye: turkiyeBuyumesi(o), kapsam: { seri: ilBuyumesi(o, kapsam.iller), ...satis(kapsam.iller) },
    bolgeler: kardes.map((b) => ({ kod: b.kod, ad: b.ad, seri: ilBuyumesi(o, b.iller), ...(kapsam.tur === 'TR' || b.kod === kapsam.kod ? satis(b.iller) : {}) })) };
  if (soru === 'S3') {
    // Bölgelerin (illerin) teslim süresi: bugün, 6. ay, 12. ay. En uzun 12 birim
    s.ek.teslim = (alt.length ? alt : [{ ad: kapsam.ad, iller: kapsam.iller }]).map((b) => {
      const [ay6, ay12] = ozet(hucreler, b.iller).tr_teslim;
      return { ad: b.ad, bugun: toplam(b.iller, (i) => i.ort_teslim_saat * i.hacim_milyar_tl) / toplam(b.iller, (i) => i.hacim_milyar_tl), ay6, ay12 };
    }).sort((a, b) => b.bugun - a.bugun).slice(0, 12);
    // Yatırım yapılmasa Türkiye ortalaması (12 aylık seyirde karşılaştırma çizgisi)
    const sifir = { ...p, yeni_gelal: 0, yeni_dolap: 0, express_il: 0 };
    s.ek.tr_teslim = M.cikti(hucreTopla(M.hucre(sifir, veri.iller, o), veri.iller)).seyir.tr_teslim;
  }
  return s;
}

const MODELLER = { S1: s1, S2: s2 }; // Türkiye geneli modelleri

// Sayıları yuvarlar (JSON'u küçültür)
function temizle(o) {
  if (Array.isArray(o)) return o.map(temizle);
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, temizle(x)]));
  return typeof o === 'number' ? yuvarla(o, 4) : o;
}

/** Hesap için model sabitleri, kapsam, kapsama göre kaydırıcılar ve parametreler */
function hazirlik(soru, gelen, veri, kapsamKodu) {
  if (!MODELLER[soru] && !BOLGESEL[soru]) hataVer('Geçersiz senaryo sorusu.');
  const V = { ...VARSAYILAN };
  veri.varsayimlar.forEach((x) => { V[x.anahtar] = Number(x.deger); });
  const kapsam = kapsamCoz(kapsamKodu, veri);
  if (kapsam.tur !== 'TR' && !BOLGESEL[soru]) hataVer('Bu karar sorusu Türkiye geneli için hesaplanır.');
  const tanimlar = kapsamTanimlari(soru, kapsam, veri);
  return { V, kapsam, tanimlar, p: parametreleriHazirla(gelen, tanimlar) };
}

/**
 * Bir ekranın senaryosunu üç piyasa senaryosunda hesaplar.
 * @param soru   S1-S4
 * @param gelen  yöneticinin parametreleri (kapsama göre)
 * @param veri   { iller, mevsim, kampanyalar, yillik, piyasalar, tanimlar, varsayimlar }
 * @param kapsamKodu 'TR' | 'B<bolge_id>' | 'I<plaka>' (bölge / il yalnızca S3 ve S4'te)
 * @param ayrinti false ise bölge kırılımları hesaplanmaz (senaryo listesi için)
 */
function hesapla(soru, gelen, veri, kapsamKodu = 'TR', ayrinti = true, bugun = new Date()) {
  const { V, kapsam, tanimlar, p } = hazirlik(soru, gelen, veri, kapsamKodu);
  const aylar = donemAylari(bugun);
  const sonuclar = {};
  veri.piyasalar.forEach((ps) => {
    sonuclar[ps.kod] = temizle(BOLGESEL[soru] ? bolgeselHesap(soru, p, kapsam, ps, veri, V, aylar, ayrinti) : MODELLER[soru](p, ps, veri, V, aylar));
  });
  const ilk = aylar[0], son = aylar[11], alti = aylar[5];
  const hacim = toplam(kapsam.iller, (i) => i.hacim_milyar_tl), ort = (f) => yuvarla(toplam(kapsam.iller, (i) => f(i) * i.hacim_milyar_tl) / hacim, 1);
  return {
    soru, parametreler: p, metrikler: METRIKLER[soru],
    kapsam: { kod: kapsam.kod, tur: kapsam.tur, ad: kapsam.ad, bolge_kodu: kapsam.bolge_id ? 'B' + kapsam.bolge_id : null, il_sayisi: kapsam.iller.length,
      pazar_payi: yuvarla(toplam(kapsam.iller, (i) => i.pazar_payi), 1), satici_sayisi: toplam(kapsam.iller, (i) => i.satici_sayisi),
      buyume_orani: ort((i) => i.buyume_orani), ort_teslim_saat: ort((i) => i.ort_teslim_saat) },
    tanimlar: tanimlar.filter((d) => d.soru === soru),
    donem: { bas: `${AY_UZUN[ilk.ay]} ${ilk.yil}`, alti: `${AY_UZUN[alti.ay]} ${alti.yil}`, son: `${AY_UZUN[son.ay]} ${son.yil}`, aylar: aylar.map((a) => a.etiket) },
    sonuclar,
  };
}

/**
 * Duyarlılık analizi: bir kaydırıcı en küçük değerinden en büyük değerine
 * kaydırıldığında 6 ay / 12 ay sonuçlarının nasıl değiştiğini verir.
 * Diğer kaydırıcılar yöneticinin seçtiği değerlerde sabit tutulur.
 * Bir "en iyi" nokta işaretlenmez; eğri yalnızca ilişkiyi gösterir.
 */
function duyarlilik(soru, gelen, anahtar, veri, piyasaKodu = 'baz', kapsamKodu = 'TR', bugun = new Date(), nokta = 11) {
  const { V, kapsam, tanimlar, p } = hazirlik(soru, gelen, veri, kapsamKodu);
  const d = tanimlar.find((x) => x.anahtar === anahtar && x.soru === soru) || hataVer('Geçersiz kaydırıcı.');
  const ps = veri.piyasalar.find((x) => x.kod === piyasaKodu) || veri.piyasalar.find((x) => x.kod === 'baz') || veri.piyasalar[0];
  const aylar = donemAylari(bugun);
  const { min_deger: mn, max_deger: mx, adim } = d;
  const xler = [...new Set(Array.from({ length: nokta }, (_, k) => Math.round((mn + ((mx - mn) * k) / (nokta - 1)) / adim) * adim)
    .map((x) => yuvarla(Math.min(mx, Math.max(mn, x)), 4)))];
  const sonuc = (px) => (BOLGESEL[soru] ? bolgeselHesap(soru, px, kapsam, ps, veri, V, aylar, false) : MODELLER[soru](px, ps, veri, V, aylar));
  return {
    soru, anahtar, ad: d.ad, birim: d.birim, piyasa: ps.kod, kapsam: kapsam.kod, secili: p[anahtar],
    noktalar: xler.map((x) => ({ x, metrikler: temizle(sonuc({ ...p, [anahtar]: x }).metrikler) })),
  };
}

/** Genel e-ticaret hacminin önümüzdeki 12 ayı: üç piyasa senaryosunda (milyar ₺ / ay) */
function pazarTahmini(veri, bugun = new Date()) {
  const { V, p } = hazirlik('S1', {}, veri);
  const aylar = donemAylari(bugun);
  return {
    aylar: aylar.map((a) => a.etiket),
    piyasalar: veri.piyasalar.map((ps) => {
      const { g, seri } = pazarSerisi(p, ps, veri, V, aylar);
      return { kod: ps.kod, ad: ps.ad, nominal_buyume: yuvarla(g, 1), reel_buyume: ps.reel_buyume, seri: seri.map((x) => yuvarla(x, 1)),
        toplam6: yuvarla(toplam(seri.slice(0, 6)), 0), toplam12: yuvarla(toplam(seri), 0) };
    }),
    enflasyon: p.enflasyon, trendyol_payi: V.trendyol_payi,
  };
}

module.exports = { hesapla, duyarlilik, pazarTahmini, hazirlik, bolgeler, kapsamCoz, BOLGESEL_SORULAR, METRIKLER, VARSAYILAN, donemAylari };
