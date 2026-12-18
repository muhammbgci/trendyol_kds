/**
 * Trendyol KDS - Senaryo analizi (6 ay / 12 ay)
 * ------------------------------------------------------------------
 * "Ne olur?" analizi: yönetici bir ekrandaki varsayımları (bütçe, indirim,
 * yeni Gel-Al noktası, komisyon teşviki, kategori büyümesi) değiştirir; model
 * önümüzdeki 12 ayı ay ay hesaplar ve 6. ile 12. ay sonundaki sonuçları verir
 * (ekranda Baz piyasa senaryosu gösterilir; Kötümser / İyimser de hesaplanır).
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
  esneklik: 1.5, katilim: 35, bnpl_etkisi: 0.4,
  gelal_tavan: 40, teslim_etkisi: 35, maliyet_etkisi: 30, express_etkisi: 15, nokta_maliyeti: 40, dolap_maliyeti: 350, express_maliyeti: 25,
  yakalama: 0.6, satici_aylik_satis: 120, olgunlasma: 3, ort_komisyon: 15, edinme_maliyeti: 15,
};

// Ekranlarda gösterilen sonuç göstergeleri (ilk gösterge çubuk grafiğin varsayılanıdır)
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
    { anahtar: 'tr_teslim', ad: 'Türkiye ortalama teslim süresi', birim: 'saat', ondalik: 1 },
    { anahtar: 'uzun_teslim_il', ad: 'Teslimatı 55 saati aşan il', birim: 'il', ondalik: 0 },
    { anahtar: 'yatirim', ad: 'Kurulum yatırımı', birim: 'mn ₺', ondalik: 0 },
  ],
  S4: [
    { anahtar: 'ek_satici', ad: 'Teşvikle gelen yeni satıcı', birim: 'satıcı', ondalik: 0 },
    { anahtar: 'ek_satis', ad: 'Yeni satıcıların ek satışı', birim: 'mn ₺', ondalik: 0 },
    { anahtar: 'net_komisyon', ad: 'Net komisyon etkisi', birim: 'mn ₺', ondalik: 0 },
  ],
  S5: [
    { anahtar: 'kategori_hacim', ad: 'Kategori satış hacmi', birim: 'mlr ₺', ondalik: 0 },
    { anahtar: 'kategori_katki', ad: 'Platforma net katkısı', birim: 'mlr ₺', ondalik: 1 },
    { anahtar: 'pay_degisim', ad: 'Pazar payındaki değişim', birim: 'puan', ondalik: 2 },
  ],
};

// ---------------- yardımcılar ----------------
const toplam = (d, f = (x) => x) => d.reduce((a, x) => a + f(x), 0);
const yuvarla = (v, b = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** b) / 10 ** b : null);
const ufukla = (aylik, f) => UFUKLAR.map((H) => toplam(aylik.slice(0, H), f));
const sonAy = (aylik, f) => UFUKLAR.map((H) => f(aylik[H - 1]));
// Göstergelerin 12 aylık seyri: her ayın kendi değeri (aylık tutar ya da o ay sonundaki durum)
const seyir = (aylik, fonksiyonlar) => Object.fromEntries(Object.entries(fonksiyonlar).map(([k, f]) => [k, aylik.map(f)]));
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

/** Parametreleri tanımlara göre doğrular ve sınırlar; bilinmeyen anahtarları atar */
function parametreleriHazirla(soru, gelen = {}, tanimlar) {
  const p = {};
  tanimlar.filter((d) => d.soru === 'ORTAK' || d.soru === soru).forEach((d) => {
    let v = Number(gelen[d.anahtar]);
    if (!Number.isFinite(v)) v = Number(d.varsayilan);
    v = Math.min(Number(d.max_deger), Math.max(Number(d.min_deger), v));
    if (d.tip === 'kategori') v = Math.round(v);
    p[d.anahtar] = v;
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
  const netKatki = toplam(v.kategoriler, (k) => k.net_katki * k.hacim_milyar_tl) / toplam(v.kategoriler, (k) => k.hacim_milyar_tl);
  const d = p.indirim_orani;
  const artis = (V.esneklik * d * (1 - d / 100)) / 100 * ps.talep_carpani; // kampanyalı üründe talep artışı
  const aylik = aylar.map((a, k) => {
    const hacim = (pazar[k] * V.trendyol_payi) / 100;
    const kampanyali = hacim * kapsama[k].oran * (V.katilim / 100);
    const kampanyaEk = kampanyali * artis;
    const bnplEk = hacim * ((p.bnpl_payi - BNPL_BUGUN) * V.bnpl_etkisi) / 100 * ps.talep_carpani;
    const maliyet = (kampanyali + kampanyaEk) * (d / 100) * (p.platform_katkisi / 100);
    const komisyon = ((kampanyaEk + bnplEk) * netKatki) / 100;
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
    ek: { ort_net_katki: netKatki },
  };
}

// =====================================================================
// S3 - Lojistik: yeni Gel-Al noktası, akıllı dolap, Express ağı
//   Gel-Al kullanım payı u(d) = tavan × (1 − e^(−d / 10)), d = 100 bin kişiye düşen nokta
//   Teslim = bugünkü × eğilim^(t/12) × (1 − teslim_etkisi × Δu) × (1 − Express etkisi)
//   Yatırımlar 12 ayda eşit hızla devreye girer.
// =====================================================================
function s3(p, ps, v, V, aylar) {
  const il = v.iller;
  const u = (d) => (V.gelal_tavan / 100) * (1 - Math.exp(-d / 10));
  // Yeni noktalar: nüfus × (teslim süresi / Türkiye ortalaması) ağırlığıyla
  const agirlik = il.map((i) => i.nufus * (i.ort_teslim_saat / TR_TESLIM));
  const tA = toplam(agirlik);
  const express = new Set([...il].sort((a, b) => b.ort_teslim_saat - a.ort_teslim_saat).slice(0, p.express_il).map((i) => i.plaka));
  const tHacim = toplam(il, (i) => i.hacim_milyar_tl), tNufus = toplam(il, (i) => i.nufus);
  const durum = (t, yatirimVar) => {
    const f = yatirimVar ? Math.min(1, t / 12) : 0;
    const egilim = (1 - ps.lojistik_iyilesme / 100) ** (t / 12);
    let teslimT = 0, kargoT = 0, uzun = 0, nokta = 0, gelalT = 0, yavasT = 0, yavasH = 0;
    const bolge = {};
    il.forEach((i, k) => {
      const yeniG = (p.yeni_gelal * agirlik[k]) / tA * f, yeniD = (p.yeni_dolap * agirlik[k]) / tA * f;
      const d0 = ((i.gelal_nokta + 2 * i.akilli_dolap) / i.nufus) * 1e5;
      const d1 = ((i.gelal_nokta + yeniG + 2 * (i.akilli_dolap + yeniD)) / i.nufus) * 1e5;
      const du = u(d1) - u(d0);
      const ex = express.has(i.plaka) ? 1 - (V.express_etkisi / 100) * f : 1;
      const teslim = i.ort_teslim_saat * egilim * (1 - (V.teslim_etkisi / 100) * du) * ex;
      const kargo = i.kargo_maliyet_endeksi * (1 - (V.maliyet_etkisi / 100) * du);
      teslimT += teslim * i.hacim_milyar_tl; kargoT += kargo * i.hacim_milyar_tl; gelalT += u(d1) * i.hacim_milyar_tl;
      if (teslim > 55) uzun++;
      if (i.ort_teslim_saat > 55) { yavasT += teslim * i.hacim_milyar_tl; yavasH += i.hacim_milyar_tl; }
      nokta += i.gelal_nokta + yeniG;
      (bolge[i.bolge] ||= { t: 0, h: 0 }); bolge[i.bolge].t += teslim * i.hacim_milyar_tl; bolge[i.bolge].h += i.hacim_milyar_tl;
    });
    return { teslim: teslimT / tHacim, kargo: kargoT / tHacim, uzun, yavas: yavasH ? yavasT / yavasH : 0, yogunluk: (nokta / tNufus) * 1e5, gelal: (gelalT / tHacim) * 100,
      bolge: Object.fromEntries(Object.entries(bolge).map(([b, x]) => [b, x.t / x.h])),
      yatirim: f * (p.yeni_gelal * V.nokta_maliyeti / 1000 + p.yeni_dolap * V.dolap_maliyeti / 1000 + p.express_il * V.express_maliyeti) };
  };
  const aylik = aylar.map((a) => {
    const y = durum(a.t, true), n = durum(a.t, false);
    return { etiket: a.etiket, teslim: y.teslim, teslim_yatirimsiz: n.teslim, yavas: y.yavas, yavas_yatirimsiz: n.yavas, kargo: y.kargo, uzun: y.uzun, gelal: y.gelal, yogunluk: y.yogunluk, yatirim: y.yatirim, bolge: y.bolge };
  });
  const bugun = durum(0, false);
  return {
    metrikler: {
      tr_teslim: sonAy(aylik, (x) => x.teslim), yavas_teslim: sonAy(aylik, (x) => x.yavas), teslim_kazanci: sonAy(aylik, (x) => x.teslim - x.teslim_yatirimsiz),
      uzun_teslim_il: sonAy(aylik, (x) => x.uzun), kargo_endeksi: sonAy(aylik, (x) => x.kargo),
      yatirim: sonAy(aylik, (x) => x.yatirim),
    },
    aylik: aylik.map(({ bolge, ...x }) => x),
    seyir: seyir(aylik, { tr_teslim: (x) => x.teslim, uzun_teslim_il: (x) => x.uzun, yatirim: (x) => x.yatirim }),
    ek: {
      bugun: { teslim: bugun.teslim, yavas: bugun.yavas, uzun: bugun.uzun, kargo: bugun.kargo, gelal: bugun.gelal },
      express_iller: il.filter((i) => express.has(i.plaka)).map((i) => i.ad),
      bolgeler: Object.keys(bugun.bolge).map((b) => ({ bolge: b, bugun: bugun.bolge[b], ay6: aylik[5].bolge[b], ay12: aylik[11].bolge[b] }))
        .sort((a, b) => b.bugun - a.bugun),
    },
  };
}

// =====================================================================
// S4 - Satıcı teşviki: hedef illerde komisyon indirimi
//   Açık = (üretim payı − satıcı payı) × toplam satıcı  (üretimine göre eksik satıcı)
//   Teşvik süresince her ay açığın (yakalama × indirim × esneklik)%'i kapanır.
//   İndirim, teşvik süresince hedef illerdeki tüm satıcılara uygulanır.
// =====================================================================
function s4(p, ps, v, V, aylar) {
  const il = v.iller;
  const tIhr = toplam(il, (i) => i.ihracat_milyon_usd), tSat = toplam(il, (i) => i.satici_sayisi);
  const hedef = il.map((i) => ({ ...i, uretim: (i.ihracat_milyon_usd / tIhr) * 100, satici: (i.satici_sayisi / tSat) * 100 }))
    .filter((i) => i.uretim >= 0.5 && i.uretim / i.satici >= p.oran_esigi);
  const mevcut = toplam(hedef, (i) => i.satici_sayisi);
  let acik = toplam(hedef, (i) => Math.max(0, ((i.uretim - i.satici) / 100) * tSat));
  const aylikDogal = mevcut * ((1 + ps.satici_buyume / 100) ** (1 / 12) - 1);
  const hiz = (V.yakalama / 100) * p.komisyon_indirimi * ps.satici_esneklik;
  const S0 = V.satici_aylik_satis / 1000; // milyon ₺ / ay
  const olgun = (yas) => 1 - Math.exp(-yas / V.olgunlasma);
  const kohort = []; // { t, dogal, tesvik }
  let topTesvik = 0, kumNet = 0;
  const aylik = aylar.map((a) => {
    const aktif = a.t <= p.tesvik_suresi;
    const tesvik = aktif ? acik * hiz : 0; acik -= tesvik; topTesvik += tesvik;
    kohort.push({ t: a.t, dogal: aylikDogal, tesvik });
    const satisDogal = toplam(kohort, (c) => c.dogal * S0 * olgun(a.t - c.t + 0.5));
    const satisTesvik = toplam(kohort, (c) => c.tesvik * S0 * olgun(a.t - c.t + 0.5));
    const satisMevcut = mevcut * S0;
    const ind = aktif ? p.komisyon_indirimi : 0;
    // Teşvikli: mevcut + doğal + teşvikle gelen, indirimli oran. Teşviksiz: mevcut + doğal, tam oran.
    const gelirVar = (satisMevcut + satisDogal + satisTesvik) * (V.ort_komisyon - ind) / 100 - tesvik * V.edinme_maliyeti / 1000;
    const gelirYok = (satisMevcut + satisDogal) * V.ort_komisyon / 100;
    const net = gelirVar - gelirYok; kumNet += net;
    const vazgecilen = (satisMevcut + satisDogal + satisTesvik) * ind / 100 + tesvik * V.edinme_maliyeti / 1000;
    return { etiket: a.etiket, tesvik_satici: tesvik, ek_satis: satisTesvik, net, kumulatif: kumNet, vazgecilen,
      hedef_pay: ((mevcut + aylikDogal * a.t + topTesvik) / (tSat * (1 + ps.satici_buyume / 100) ** (a.t / 12) + topTesvik)) * 100 };
  });
  return {
    metrikler: {
      net_komisyon: ufukla(aylik, (x) => x.net), ek_satici: ufukla(aylik, (x) => x.tesvik_satici),
      ek_satis: ufukla(aylik, (x) => x.ek_satis), vazgecilen: ufukla(aylik, (x) => x.vazgecilen),
      hedef_satici_payi: sonAy(aylik, (x) => x.hedef_pay),
    },
    aylik,
    seyir: seyir(aylik, { ek_satici: (x) => x.tesvik_satici, ek_satis: (x) => x.ek_satis, net_komisyon: (x) => x.net }),
    ek: { hedef_iller: hedef.sort((a, b) => b.uretim / b.satici - a.uretim / a.satici).map((i) => ({ ad: i.ad, oran: yuvarla(i.uretim / i.satici, 2), satici: i.satici_sayisi })),
      mevcut_satici: mevcut, bugun_pay: (mevcut / tSat) * 100 },
  };
}

// =====================================================================
// S5 - Kategori: talep projeksiyonu ve net katkı
//   Kategori büyümesi = pazar büyümesi × (kategori büyümesi / %52,2) (+ sapma)
//   Net katkı = satış × Trendyol payı × komisyon × (1 − iade)
// =====================================================================
function s5(p, ps, v, V, aylar) {
  const { g } = pazarSerisi(p, ps, v, V, aylar);
  const liste = v.kategoriler.map((k) => {
    const secili = k.id === p.kategori_id;
    const sezon = v.sezon.find((s) => s.id === k.id)?.aylar || Array(12).fill(1);
    const gK = g * (k.buyume_orani / TR_BUYUME_2025) + (secili ? p.buyume_sapmasi : 0);
    const iade = Math.max(0, k.iade_orani + (secili ? p.iade_degisimi : 0));
    const katki = k.komisyon_orani * (1 - iade / 100);
    const h2026 = k.hacim_milyar_tl * (1 + V.hacim_2026_buyume / 100);
    const seri = aylar.map((a) => (h2026 / 12) * sezon[a.ay] * buyumeCarpani(gK, a.t));
    return { id: k.id, ad: k.ad, secili, katki, seri, sezon };
  });
  const tBugun = toplam(v.kategoriler, (k) => k.hacim_milyar_tl);
  const ozet = liste.map((k) => {
    const [h6, h12] = UFUKLAR.map((H) => toplam(k.seri.slice(0, H)));
    const zirve = UFUKLAR.map((H) => { const s = k.seri.slice(0, H); const m = Math.max(...s); return { ay: aylar[s.indexOf(m)].etiket, katsayi: m / (toplam(s) / H) }; });
    return { id: k.id, ad: k.ad, secili: k.secili, hacim6: h6, hacim12: h12,
      katki6: (h6 * V.trendyol_payi / 100) * k.katki / 100, katki12: (h12 * V.trendyol_payi / 100) * k.katki / 100,
      zirve6: zirve[0], zirve12: zirve[1], net_katki_orani: k.katki };
  });
  const sec = liste.find((k) => k.secili) || liste[0], secOz = ozet.find((k) => k.id === sec.id);
  const bugunPay = (v.kategoriler.find((k) => k.id === sec.id).hacim_milyar_tl / tBugun) * 100;
  return {
    metrikler: {
      kategori_hacim: [secOz.hacim6, secOz.hacim12],
      kategori_katki: [secOz.katki6, secOz.katki12],
      pay_degisim: UFUKLAR.map((H) => (sec.seri[H - 1] / toplam(liste, (k) => k.seri[H - 1])) * 100 - bugunPay),
      zirve_katsayi: [secOz.zirve6.katsayi, secOz.zirve12.katsayi],
      toplam_katki: [toplam(ozet, (k) => k.katki6), toplam(ozet, (k) => k.katki12)],
    },
    aylik: aylar.map((a, t) => ({ etiket: a.etiket, hacim: sec.seri[t] })),
    seyir: {
      kategori_hacim: sec.seri,
      kategori_katki: sec.seri.map((h) => (h * V.trendyol_payi / 100) * sec.katki / 100),
      pay_degisim: aylar.map((a, t) => (sec.seri[t] / toplam(liste, (k) => k.seri[t])) * 100 - bugunPay),
    },
    ek: { kategori: sec.ad, kategoriler: ozet, zirve: [secOz.zirve6, secOz.zirve12] },
  };
}

const MODELLER = { S1: s1, S2: s2, S3: s3, S4: s4, S5: s5 };

// Sayıları yuvarlar (JSON'u küçültür)
function temizle(o) {
  if (Array.isArray(o)) return o.map(temizle);
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, temizle(x)]));
  return typeof o === 'number' ? yuvarla(o, 4) : o;
}

/**
 * Bir ekranın senaryosunu üç piyasa senaryosunda hesaplar.
 * @param soru  S1-S5
 * @param gelen yöneticinin parametreleri
 * @param veri  { iller, kategoriler, sezon, mevsim, takvim, yillik, piyasalar, tanimlar, varsayimlar }
 */
function hesapla(soru, gelen, veri, bugun = new Date()) {
  if (!MODELLER[soru]) throw Object.assign(new Error('Geçersiz senaryo sorusu.'), { durum: 400 });
  const { V, p } = hazirlik(soru, gelen, veri);
  const aylar = donemAylari(bugun);
  const sonuclar = {};
  veri.piyasalar.forEach((ps) => { sonuclar[ps.kod] = temizle(MODELLER[soru](p, ps, veri, V, aylar)); });
  const ilk = aylar[0], son = aylar[11], alti = aylar[5];
  return {
    soru, parametreler: p, metrikler: METRIKLER[soru],
    donem: { bas: `${AY_UZUN[ilk.ay]} ${ilk.yil}`, alti: `${AY_UZUN[alti.ay]} ${alti.yil}`, son: `${AY_UZUN[son.ay]} ${son.yil}`, aylar: aylar.map((a) => a.etiket) },
    sonuclar,
  };
}

/** Hesap için model sabitleri ve parametreler */
function hazirlik(soru, gelen, veri) {
  const V = { ...VARSAYILAN };
  veri.varsayimlar.forEach((x) => { V[x.anahtar] = Number(x.deger); });
  return { V, p: parametreleriHazirla(soru, gelen, veri.tanimlar) };
}

/**
 * Duyarlılık analizi: bir kaydırıcı en küçük değerinden en büyük değerine
 * kaydırıldığında 6 ay / 12 ay sonuçlarının nasıl değiştiğini verir.
 * Diğer kaydırıcılar yöneticinin seçtiği değerlerde sabit tutulur.
 * Bir "en iyi" nokta işaretlenmez; eğri yalnızca ilişkiyi gösterir.
 */
function duyarlilik(soru, gelen, anahtar, veri, piyasaKodu = 'baz', bugun = new Date(), nokta = 11) {
  if (!MODELLER[soru]) throw Object.assign(new Error('Geçersiz senaryo sorusu.'), { durum: 400 });
  const d = veri.tanimlar.find((x) => x.anahtar === anahtar && x.soru === soru && x.tip === 'aralik');
  if (!d) throw Object.assign(new Error('Geçersiz kaydırıcı.'), { durum: 400 });
  const ps = veri.piyasalar.find((x) => x.kod === piyasaKodu) || veri.piyasalar.find((x) => x.kod === 'baz') || veri.piyasalar[0];
  const { V, p } = hazirlik(soru, gelen, veri);
  const aylar = donemAylari(bugun);
  const mn = Number(d.min_deger), mx = Number(d.max_deger), adim = Number(d.adim);
  const xler = [...new Set(Array.from({ length: nokta }, (_, k) => Math.round((mn + ((mx - mn) * k) / (nokta - 1)) / adim) * adim)
    .map((x) => yuvarla(Math.min(mx, Math.max(mn, x)), 4)))];
  return {
    soru, anahtar, ad: d.ad, birim: d.birim, piyasa: ps.kod, secili: p[anahtar],
    noktalar: xler.map((x) => ({ x, metrikler: temizle(MODELLER[soru]({ ...p, [anahtar]: x }, ps, veri, V, aylar).metrikler) })),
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

module.exports = { hesapla, duyarlilik, pazarTahmini, parametreleriHazirla, METRIKLER, VARSAYILAN, donemAylari };
