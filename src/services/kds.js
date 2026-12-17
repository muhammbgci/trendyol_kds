/**
 * Trendyol KDS - Karar destek analizleri
 * ------------------------------------------------------------------
 * Bu modül KARAR VERMEZ. Her fonksiyon bir karar sorusuna (S1-S5) ait
 * verileri hazırlar: göstergeler, karşılaştırmalar ve sıralamalar.
 * Kararı yönetici bu verilere bakarak verir.
 */

const toplam = (dizi, f = (x) => x) => dizi.reduce((a, x) => a + f(x), 0);
const yuvarla = (v, b = 1) => Math.round(v * 10 ** b) / 10 ** b;
const medyan = (d) => { const s = [...d].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const TR_BUYUME = 52.2;   // ETBİS 2025
const TR_TESLIM = 42.2;   // ETBİS 2025, saat

// Bir il grubunun özet göstergeleri (hacim ağırlıklı ortalamalar)
function grupOzet(grup, tNufus) {
  const hacim = toplam(grup, (i) => i.hacim_milyar_tl), nufus = toplam(grup, (i) => i.nufus);
  return {
    il_sayisi: grup.length,
    pazar_payi: yuvarla(toplam(grup, (i) => i.pazar_payi), 1),
    nufus_payi: yuvarla((nufus / tNufus) * 100, 1),
    hacim_milyar_tl: yuvarla(hacim, 1),
    buyume_orani: yuvarla(toplam(grup, (i) => i.buyume_orani * i.hacim_milyar_tl) / hacim, 1),
    kisi_basi_tl: Math.round((hacim * 1e9) / nufus),
    ort_teslim_saat: yuvarla(toplam(grup, (i) => i.ort_teslim_saat * i.hacim_milyar_tl) / hacim, 1),
  };
}

/* ================================================================== *
 * S1 - Reklam bütçesi: büyükşehirler ve Anadolu illeri
 *   Satış payı, nüfus payı, büyüme ve kişi başı harcama karşılaştırılır.
 *   Nüfus payı > satış payı ise ilde henüz kullanılmayan talep vardır.
 * ================================================================== */
function bolgeselPazar(iller) {
  const tNufus = toplam(iller, (i) => i.nufus);
  const liste = iller.map((i) => ({
    plaka: i.plaka, ad: i.ad, bolge: i.bolge, buyuksehir: !!i.buyuksehir,
    pazar_payi: i.pazar_payi, nufus_payi: yuvarla((i.nufus / tNufus) * 100, 2),
    hacim_milyar_tl: i.hacim_milyar_tl, buyume_orani: i.buyume_orani, kisi_basi_tl: i.kisi_basi_tl,
    // Önümüzdeki yıl beklenen ek hacim (bugünkü büyüme hızıyla)
    beklenen_artis_milyar_tl: yuvarla(i.hacim_milyar_tl * (i.buyume_orani / 100), 1),
    veri_turu: i.veri_turu,
  }));
  const bolge = {};
  iller.forEach((i) => { (bolge[i.bolge] ||= []).push(i); });
  return {
    buyuksehir: grupOzet(iller.filter((i) => i.buyuksehir), tNufus),
    anadolu: grupOzet(iller.filter((i) => !i.buyuksehir), tNufus),
    bolgeler: Object.entries(bolge).map(([ad, g]) => ({ bolge: ad, ...grupOzet(g, tNufus) })).sort((x, y) => y.pazar_payi - x.pazar_payi),
    // En hızlı büyüyen büyükşehir dışı iller (en az %0,5 pazar payı olanlar)
    yukselen: liste.filter((i) => !i.buyuksehir && i.pazar_payi >= 0.5).sort((x, y) => y.buyume_orani - x.buyume_orani).slice(0, 10),
    iller: liste,
  };
}

/* ================================================================== *
 * S2 - Kampanya dönemleri ve ödeme alışkanlıkları
 *   Aylık e-ticaret talep katsayısı (1,00 = ortalama ay):
 *     kartlı harcamanın aylık seyri (BKM reel endeks / yıl ortalaması, tam yıl verisi)
 *     × e-ticaretin o aydaki ticaret payı / yıllık ortalama pay (ETBİS 2025)
 * ================================================================== */
function mevsimsellik(endeks) {
  const tamYillar = [...new Set(endeks.map((r) => r.yil))]
    .filter((y) => endeks.filter((r) => r.yil === y && r.bkm_reel_endeks != null).length === 12);
  const harcama = Array.from({ length: 12 }, (_, k) => toplam(tamYillar, (y) => {
    const s = endeks.filter((r) => r.yil === y);
    return s.find((r) => r.ay === k + 1).bkm_reel_endeks / (toplam(s, (r) => r.bkm_reel_endeks) / 12);
  }) / (tamYillar.length || 1));
  const pay = Array.from({ length: 12 }, (_, k) => endeks.find((r) => r.ay === k + 1 && r.eticaret_payi != null)?.eticaret_payi ?? null);
  const varPay = pay.filter((p) => p != null), ortPay = toplam(varPay) / (varPay.length || 1);
  const ham = harcama.map((h, k) => (tamYillar.length ? h : 1) * (pay[k] != null ? pay[k] / ortPay : 1));
  const ort = toplam(ham) / 12;
  return ham.map((h, k) => ({ ay: AYLAR[k], katsayi: yuvarla(h / ort, 3), eticaret_payi: pay[k] }));
}

function kampanyaTakvimi(kampanyalar, sezon, endeks, odeme, bugun = new Date()) {
  const gun = 86400000;
  const tekrarlar = (ad) => !/ramazan|kurban|siber/i.test(ad); // dini bayramlar her yıl kayar
  const mevsim = mevsimsellik(endeks);
  const takvim = [];
  kampanyalar.forEach((k) => {
    const bas = new Date(k.baslangic), bit = new Date(k.bitis);
    if (tekrarlar(k.ad)) while (bit < bugun) { bas.setFullYear(bas.getFullYear() + 1); bit.setFullYear(bit.getFullYear() + 1); }
    if (bit < bugun) return;
    const kalan = Math.round((bas - bugun) / gun);
    if (kalan > 365) return;
    const ay = bas.getMonth();
    const kategori = sezon.map((s) => ({ ad: s.ad, k: s.aylar[ay] })).sort((x, y) => y.k - x.k)[0];
    takvim.push({
      ad: k.ad.replace(/\s\d{4}$/, '') + ' ' + bas.getFullYear() + (k.ad.startsWith('Yılbaşı') ? '/' + (bas.getFullYear() + 1) : ''),
      tur: k.tur, baslangic: iso(bas), bitis: iso(bit), kalan_gun: Math.max(0, kalan),
      ay_talep_katsayisi: mevsim[ay].katsayi, sezonu_guclu_kategori: kategori.ad, kategori_katsayi: kategori.k,
      aciklama: k.aciklama,
    });
  });
  takvim.sort((x, y) => x.baslangic.localeCompare(y.baslangic));
  return {
    mevsim, takvim, odeme,
    ozet: {
      sonraki: takvim.find((p) => p.kalan_gun >= 14 && p.tur !== 'sezon') || takvim[0],
      zirve: [...mevsim].sort((x, y) => y.katsayi - x.katsayi)[0],
      dip: [...mevsim].sort((x, y) => x.katsayi - y.katsayi)[0],
      kart_payi: odeme.find((o) => /kart/i.test(o.ad))?.pay ?? null,
    },
  };
}

/* ================================================================== *
 * S3 - Lojistik: teslim süresi, kargo maliyeti, Gel-Al yoğunluğu
 * ================================================================== */
function lojistikGorunumu(iller) {
  const tNufus = toplam(iller, (i) => i.nufus);
  const trYogunluk = (toplam(iller, (i) => i.gelal_nokta) / tNufus) * 1e5;
  const liste = iller.map((i) => ({
    plaka: i.plaka, ad: i.ad, bolge: i.bolge, ort_teslim_saat: i.ort_teslim_saat, kargo_maliyet_endeksi: i.kargo_maliyet_endeksi,
    gelal_nokta: i.gelal_nokta, gelal_100bin: i.gelal_100bin, akilli_dolap: i.akilli_dolap, buyume_orani: i.buyume_orani,
    teslim_farki: yuvarla(i.ort_teslim_saat - TR_TESLIM, 1),
  })).sort((x, y) => y.ort_teslim_saat - x.ort_teslim_saat);
  const bolge = {};
  iller.forEach((i) => { (bolge[i.bolge] ||= []).push(i); });
  return {
    ozet: {
      tr_teslim: TR_TESLIM, tr_yogunluk: yuvarla(trYogunluk, 1),
      uzun_teslim_il: iller.filter((i) => i.ort_teslim_saat > 55).length,
      dusuk_yogunluk_il: iller.filter((i) => i.gelal_100bin < trYogunluk).length,
      dolapsiz_il: iller.filter((i) => !i.akilli_dolap).length,
    },
    bolgeler: Object.entries(bolge).map(([ad, g]) => {
      const n = toplam(g, (i) => i.nufus), h = toplam(g, (i) => i.hacim_milyar_tl);
      return { bolge: ad, ort_teslim_saat: yuvarla(toplam(g, (i) => i.ort_teslim_saat * i.hacim_milyar_tl) / h, 1),
        gelal_100bin: yuvarla((toplam(g, (i) => i.gelal_nokta) / n) * 1e5, 1), kargo_maliyet_endeksi: yuvarla(toplam(g, (i) => i.kargo_maliyet_endeksi * i.hacim_milyar_tl) / h, 0) };
    }).sort((x, y) => y.ort_teslim_saat - x.ort_teslim_saat),
    iller: liste,
  };
}

/* ================================================================== *
 * S4 - Satıcı ve üretim: üretim payı ile satıcı payı karşılaştırması
 *   Oran = üretim (ihracat) payı / satıcı payı. Oran > 1 ise il,
 *   üretim gücüne göre platformda daha az satıcıya sahiptir.
 * ================================================================== */
function saticiUretim(iller) {
  const tIhr = toplam(iller, (i) => i.ihracat_milyon_usd), tSat = toplam(iller, (i) => i.satici_sayisi);
  const liste = iller.map((i) => {
    const uretim = (i.ihracat_milyon_usd / tIhr) * 100, satici = (i.satici_sayisi / tSat) * 100;
    return {
      plaka: i.plaka, ad: i.ad, bolge: i.bolge, buyuksehir: !!i.buyuksehir, satici_sayisi: i.satici_sayisi,
      ihracat_milyon_usd: i.ihracat_milyon_usd, buyume_orani: i.buyume_orani,
      uretim_payi: yuvarla(uretim, 2), satici_payi: yuvarla(satici, 2), oran: yuvarla(uretim / satici, 2),
    };
  });
  const anlamli = liste.filter((i) => i.uretim_payi >= 0.5); // küçük illerde oran yanıltıcı olabilir
  const bolge = {};
  iller.forEach((i) => { bolge[i.bolge] = (bolge[i.bolge] || 0) + i.satici_sayisi; });
  return {
    ozet: {
      toplam_satici: tSat,
      marmara_payi: yuvarla(((bolge['Marmara'] || 0) / tSat) * 100, 1),
      acik_il: anlamli.filter((i) => i.oran > 1.5).length,
      en_yuksek: [...anlamli].sort((x, y) => y.oran - x.oran)[0],
    },
    bolgeler: Object.entries(bolge).map(([ad, s]) => ({ bolge: ad, satici_sayisi: s, pay: yuvarla((s / tSat) * 100, 1) })).sort((x, y) => y.satici_sayisi - x.satici_sayisi),
    // Üretim payı satıcı payını en çok aşan iller (üretim payı ≥ %0,5)
    iller: anlamli.sort((x, y) => y.oran - x.oran),
  };
}

/* ================================================================== *
 * S5 - Kategoriler: talep, büyüme ve net katkı
 *   Net katkı = komisyon × (1 − iade oranı): 100 ₺ satıştan platforma kalan
 *   Sezon görünümü: önümüzdeki 6 ayın sezon katsayıları ve büyüme ile
 *   hesaplanan talep payının bugünkü paya göre değişimi.
 * ================================================================== */
function kategoriGorunumu(kategoriler, sezon, baslangicAy, ufuk = 6) {
  const mB = medyan(kategoriler.map((k) => k.buyume_orani)), mM = medyan(kategoriler.map((k) => k.net_katki));
  const tHacim = toplam(kategoriler, (k) => k.hacim_milyar_tl);
  const aylar = Array.from({ length: ufuk }, (_, t) => (baslangicAy - 1 + t) % 12);
  const proj = kategoriler.map((k) => {
    const s = sezon.find((x) => x.id === k.id)?.aylar || [];
    return toplam(aylar.map((ay, t) => (k.hacim_milyar_tl / 12) * (s[ay] ?? 1) * (1 + k.buyume_orani / 100) ** ((t + 1) / 12)));
  });
  const tProj = toplam(proj);
  const liste = kategoriler.map((k, idx) => {
    const mevcut = (k.hacim_milyar_tl / tHacim) * 100, gelecek = (proj[idx] / tProj) * 100;
    return {
      id: k.id, ad: k.ad, hacim_milyar_tl: k.hacim_milyar_tl, buyume_orani: k.buyume_orani, net_katki: k.net_katki,
      iade_orani: k.iade_orani, komisyon_orani: k.komisyon_orani, veri_turu: k.veri_turu,
      hacim_payi: yuvarla(mevcut, 1), donem_talep_payi: yuvarla(gelecek, 1), talep_degisim: yuvarla((gelecek / mevcut - 1) * 100, 1),
    };
  }).sort((x, y) => y.hacim_milyar_tl - x.hacim_milyar_tl);
  return {
    esik: { buyume: mB, net_katki: mM },
    donem: `${AYLAR[aylar[0]]} – ${AYLAR[aylar[aylar.length - 1]]}`,
    ozet: {
      buyuk: liste[0],
      hizli: [...liste].sort((x, y) => y.buyume_orani - x.buyume_orani)[0],
      karli: [...liste].sort((x, y) => y.net_katki - x.net_katki)[0],
    },
    kategoriler: liste,
  };
}

// ---- yardımcılar ----
function iso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

module.exports = { mevsimsellik, bolgeselPazar, kampanyaTakvimi, lojistikGorunumu, saticiUretim, kategoriGorunumu, TR_BUYUME, TR_TESLIM };
