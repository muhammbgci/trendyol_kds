/**
 * Karar destek algoritmaları.
 * Tüm hesaplamalar şeffaftır: her öneri, ekranda gösterilen göstergelerden türetilir.
 */

const toplam = (dizi, f = (x) => x) => dizi.reduce((a, x) => a + f(x), 0);
const minMax = (dizi, f) => {
  const d = dizi.map(f);
  const mn = Math.min(...d), mx = Math.max(...d);
  return (x) => (mx === mn ? 0.5 : (f(x) - mn) / (mx - mn));
};
const yuvarla = (v, b = 1) => Math.round(v * 10 ** b) / 10 ** b;
const BUYUKSEHIR = [34, 6, 35];

/* ------------------------------------------------------------------ *
 * 1) Bölgesel reklam bütçesi dağılımı
 *    Her kriter kendi içinde paya dönüştürülür; ağırlık = o kritere göre
 *    dağıtılan bütçe oranı. Böylece "ağırlık %40 hacim" = bütçenin %40'ı
 *    illerin mevcut hacim payına göre dağıtılır.
 * ------------------------------------------------------------------ */
function butceDagitimi(iller, toplamButce, agirliklar) {
  const w = { hacim: 0.5, buyume: 0.2, potansiyel: 0.2, lojistik: 0.1, ...agirliklar };
  const wt = toplam(Object.values(w)) || 1;
  Object.keys(w).forEach((k) => { w[k] = Math.max(0, w[k]) / wt; });

  const toplamNufus = toplam(iller, (i) => i.nufus);
  const nBuyume = minMax(iller, (i) => i.buyume_orani);
  const nTeslim = minMax(iller, (i) => i.ort_teslim_saat);
  const kriter = {
    // Mevcut pazar büyüklüğü
    hacim: (i) => i.alici_payi,
    // Büyüme hızı x pazar ölçeği (küçük illerin aşırı pay almasını önlemek için karekök)
    buyume: (i) => (0.1 + nBuyume(i)) * Math.sqrt(i.alici_payi),
    // Kullanılmamış potansiyel: nüfus payı - e-ticaret payı açığı
    potansiyel: (i) => Math.max(0, (i.nufus / toplamNufus) * 100 - i.alici_payi) + 0.02,
    // Lojistik uygunluk: hızlı teslimat yapılabilen illerde reklam daha iyi dönüşür
    lojistik: (i) => (1.05 - nTeslim(i)) * i.alici_payi ** 0.5,
  };
  const kriterToplam = {};
  Object.keys(kriter).forEach((k) => { kriterToplam[k] = toplam(iller, kriter[k]); });

  const sonuc = iller.map((i) => {
    const pay = Object.keys(kriter).reduce((a, k) => a + w[k] * (kriter[k](i) / kriterToplam[k]), 0);
    return {
      plaka: i.plaka, ad: i.ad, bolge: i.bolge,
      alici_payi: i.alici_payi, buyume_orani: i.buyume_orani,
      butce_payi: yuvarla(pay * 100, 3),
      butce_milyon_tl: yuvarla(pay * toplamButce, 2),
      // Bütçe payı / mevcut hacim payı: >1 ise ile hacminden fazla yatırım öneriliyor
      yatirim_carpani: yuvarla((pay * 100) / i.alici_payi, 2),
    };
  }).sort((a, b) => b.butce_milyon_tl - a.butce_milyon_tl);
  sonuc.forEach((s, k) => { s.sira = k + 1; });

  const bolgeler = {};
  sonuc.forEach((s) => {
    bolgeler[s.bolge] = bolgeler[s.bolge] || { bolge: s.bolge, butce_milyon_tl: 0, alici_payi: 0 };
    bolgeler[s.bolge].butce_milyon_tl += s.butce_milyon_tl;
    bolgeler[s.bolge].alici_payi += s.alici_payi;
  });
  const bolgeListe = Object.values(bolgeler).map((b) => ({
    ...b, butce_milyon_tl: yuvarla(b.butce_milyon_tl, 1), alici_payi: yuvarla(b.alici_payi, 2),
    butce_payi: yuvarla((b.butce_milyon_tl / toplamButce) * 100, 1),
  })).sort((a, b) => b.butce_milyon_tl - a.butce_milyon_tl);

  const bs = sonuc.filter((s) => BUYUKSEHIR.includes(s.plaka));
  const buyuksehirPay = toplam(bs, (s) => s.butce_payi);
  const yukselenAnadolu = sonuc
    .filter((s) => !BUYUKSEHIR.includes(s.plaka) && s.yatirim_carpani > 1 && s.buyume_orani > 52.2)
    .sort((a, b) => b.butce_milyon_tl - a.butce_milyon_tl).slice(0, 10);

  return {
    agirliklar: w, toplamButce,
    iller: sonuc, bolgeler: bolgeListe,
    ozet: {
      buyuksehir_payi: yuvarla(buyuksehirPay, 1),
      anadolu_payi: yuvarla(100 - buyuksehirPay, 1),
      buyuksehir_hacim_payi: yuvarla(toplam(bs, (s) => s.alici_payi), 1),
      yukselen_anadolu: yukselenAnadolu,
    },
  };
}

/* ------------------------------------------------------------------ *
 * 2) Kampanya takvimi ve ödeme planlaması
 *    BKM aylık endeksinden doğrusal trend arındırılarak mevsimsellik çıkarılır.
 * ------------------------------------------------------------------ */
function mevsimsellik(endeksSatirlari) {
  const yillar = [...new Set(endeksSatirlari.map((r) => r.yil))];
  const faktorler = Array.from({ length: 12 }, () => []);
  yillar.forEach((y) => {
    const s = endeksSatirlari.filter((r) => r.yil === y && r.bkm_nominal_endeks != null);
    if (s.length < 6) return;
    const n = s.length, xs = s.map((r) => r.ay), ys = s.map((r) => r.bkm_nominal_endeks);
    const xm = toplam(xs) / n, ym = toplam(ys) / n;
    const egim = toplam(xs.map((x, k) => (x - xm) * (ys[k] - ym))) / toplam(xs, (x) => (x - xm) ** 2);
    s.forEach((r) => faktorler[r.ay - 1].push(r.bkm_nominal_endeks / (ym + egim * (r.ay - xm))));
  });
  return faktorler.map((f, k) => ({ ay: k + 1, faktor: yuvarla(f.length ? toplam(f) / f.length : 1, 3), gozlem: f.length }));
}

const ODEME_ONERILERI = {
  kampanya: { secenekler: ['Kredi kartına 6-12 taksit (yüksek sepetli elektronik / beyaz eşya)', 'Banka iş birlikli puan / bonus kampanyası', 'Alışveriş kredisi (BNPL) ile vade farksız seçenek'], gerekce: 'Yılın en yüksek günlük hacmi 11.11\'de görülüyor; Kasım 2025 hacmi yıllık %41,5 arttı. Kredi kartı kartlı ödemelerin %85\'i.' },
  bayram: { secenekler: ['Peşin fiyatına 3 taksit', 'Dijital cüzdan ile anında indirim', 'Hızlı teslimat garantili Gel-Al'], gerekce: 'Bayram öncesi kısa süreli talep sıçraması; teslimat hızı belirleyici.' },
  ozel_gun: { secenekler: ['Kredi kartına 3-6 taksit', 'Sepette ek indirim kodu', 'Kapıda ödeme seçeneğini açık tut (Anadolu illeri)'], gerekce: 'Ramazan ayında BKM endeksi Şubat\'a göre %15 arttı (Mart 2025).' },
  sezon: { secenekler: ['Alışveriş kredisi (BNPL) / vade farksız 4 taksit', 'Havale/EFT\'ye ek indirim (ödemelerin %29,2\'si)', 'Banka kartına özel indirim'], gerekce: 'Sezon geçişlerinde giyim ve ev-yaşam talebi yükselir; sepet tutarı orta seviyededir.' },
};

function kampanyaTakvimi(kampanyalar, bugun = new Date()) {
  const gun = 86400000;
  const tekrarEden = (k) => !/ramazan|kurban|siber/i.test(k.ad);
  const plan = [];
  kampanyalar.forEach((k) => {
    let bas = new Date(k.baslangic), bit = new Date(k.bitis);
    if (bit < bugun && tekrarEden(k)) {
      // Yıllık tekrar eden dönemleri bir sonraki yıla taşı
      while (bit < bugun) { bas.setFullYear(bas.getFullYear() + 1); bit.setFullYear(bit.getFullYear() + 1); }
    }
    if (bit < bugun) return;
    const kalanGun = Math.round((bas - bugun) / gun);
    if (kalanGun > 400) return;
    const yil = bas.getFullYear();
    plan.push({
      ad: k.ad.replace(/\d{4}$/, '').trim() + ' ' + (k.ad.startsWith('Yılbaşı') ? yil + 1 : yil),
      tur: k.tur, baslangic: bas.toISOString().slice(0, 10), bitis: bit.toISOString().slice(0, 10),
      kalan_gun: kalanGun, hazirlik_baslangic: new Date(bas - 45 * gun).toISOString().slice(0, 10),
      aciklama: k.aciklama, odeme: ODEME_ONERILERI[k.tur],
    });
  });
  return plan.sort((a, b) => a.baslangic.localeCompare(b.baslangic));
}

/* ------------------------------------------------------------------ *
 * 3) Lojistik: Trendyol Express / Gel-Al yaygınlaştırma önceliği
 * ------------------------------------------------------------------ */
function lojistikOnceligi(iller) {
  const talepNokta = (i) => (i.hacim_milyar_tl * 1000) / i.gelal_nokta; // nokta başına milyon TL
  const medyan = [...iller].map(talepNokta).sort((a, b) => a - b)[Math.floor(iller.length / 2)];
  const nTalep = minMax(iller, talepNokta);
  const nTeslim = minMax(iller, (i) => i.ort_teslim_saat);
  const nBuyume = minMax(iller, (i) => i.buyume_orani);
  const nHacim = minMax(iller, (i) => Math.log(i.hacim_milyar_tl));
  return iller.map((i) => {
    const skor = 0.3 * nTalep(i) + 0.3 * nTeslim(i) + 0.2 * nBuyume(i) + 0.2 * nHacim(i);
    const ihtiyac = Math.max(0, Math.ceil((i.hacim_milyar_tl * 1000) / medyan) - i.gelal_nokta);
    let oneri = 'Mevcut ağı koru';
    if (skor >= 0.6) oneri = i.akilli_dolap ? 'Gel-Al noktası + akıllı dolap ekle' : 'İlk akıllı dolapları kur + Gel-Al genişlet';
    else if (skor >= 0.45) oneri = 'Gel-Al esnaf noktası ekle';
    else if (i.ort_teslim_saat > 55) oneri = 'Bölgesel aktarma merkezi değerlendir';
    return {
      plaka: i.plaka, ad: i.ad, bolge: i.bolge, hacim_milyar_tl: i.hacim_milyar_tl,
      ort_teslim_saat: i.ort_teslim_saat, kargo_maliyet_endeksi: i.kargo_maliyet_endeksi,
      zamaninda_teslim_orani: i.zamaninda_teslim_orani,
      gelal_nokta: i.gelal_nokta, akilli_dolap: i.akilli_dolap,
      nokta_basina_talep: yuvarla(talepNokta(i), 1), buyume_orani: i.buyume_orani,
      oncelik_skoru: yuvarla(skor * 100, 1), ek_nokta_ihtiyaci: ihtiyac, oneri,
    };
  }).sort((a, b) => b.oncelik_skoru - a.oncelik_skoru);
}

/* ------------------------------------------------------------------ *
 * 4) Satıcı çekme: üretim potansiyeli yüksek, satıcı sayısı düşük iller
 * ------------------------------------------------------------------ */
function saticiTesvik(iller) {
  const toplamSatici = toplam(iller, (i) => i.tahmini_satici_sayisi);
  const aday = iller.map((i) => {
    const saticiPayi = (i.tahmini_satici_sayisi / toplamSatici) * 100;
    return { ...i, satici_sayi_payi: saticiPayi, acik_orani: i.ihracat_payi / saticiPayi };
  });
  const filtre = aday.filter((i) => !BUYUKSEHIR.includes(i.plaka));
  const nAcik = minMax(filtre, (i) => Math.log(i.acik_orani));
  const nUretim = minMax(filtre, (i) => Math.log(i.ihracat_payi));
  const nBuyume = minMax(filtre, (i) => i.buyume_orani);
  return aday.map((i) => {
    const bs = BUYUKSEHIR.includes(i.plaka);
    const skor = bs ? 0 : 0.5 * nAcik(i) + 0.3 * nUretim(i) + 0.2 * nBuyume(i);
    let indirim = 0;
    if (!bs && i.acik_orani > 1) indirim = skor >= 0.7 ? 3 : skor >= 0.55 ? 2 : skor >= 0.4 ? 1 : 0;
    return {
      plaka: i.plaka, ad: i.ad, bolge: i.bolge, anadolu: i.bolge !== 'Marmara',
      ihracat_milyon_usd: i.ihracat_milyon_usd, ihracat_payi: yuvarla(i.ihracat_payi, 2), ihracat_veri_turu: i.ihracat_veri_turu,
      tahmini_satici_sayisi: i.tahmini_satici_sayisi, satici_sayi_payi: yuvarla(i.satici_sayi_payi, 2),
      acik_orani: yuvarla(i.acik_orani, 2), buyume_orani: i.buyume_orani,
      tesvik_skoru: yuvarla(skor * 100, 1), komisyon_indirimi_puan: indirim,
      tesvik_paketi: indirim >= 3 ? 'İlk 3 ay komisyon indirimi + ücretsiz kargo entegrasyonu + KOBİ eğitimi'
        : indirim === 2 ? 'Komisyon indirimi + Trendyol Express ile kargo desteği'
        : indirim === 1 ? 'Komisyon indirimi (yeni satıcılar için)' : '-',
    };
  }).sort((a, b) => b.tesvik_skoru - a.tesvik_skoru);
}

/* ------------------------------------------------------------------ *
 * 5) Kategori önceliklendirme matrisi ve stok ağırlıkları
 * ------------------------------------------------------------------ */
function kategoriMatrisi(kategoriler, talepler, { baslangicAy = 1, ufuk = 6, agirliklar = {} } = {}) {
  const w = { hacim: 0.35, buyume: 0.35, marj: 0.3, ...agirliklar };
  const veri = kategoriler.map((k) => ({ ...k, net_katki: yuvarla(k.ort_komisyon_orani * (1 - k.iade_orani / 100), 2) }));
  const nH = minMax(veri, (k) => Math.log(k.hacim_milyar_tl));
  const nB = minMax(veri, (k) => k.buyume_tahmini);
  const nM = minMax(veri, (k) => k.net_katki);
  const medB = [...veri].map((k) => k.buyume_tahmini).sort((a, b) => a - b)[Math.floor(veri.length / 2)];
  const medM = [...veri].map((k) => k.net_katki).sort((a, b) => a - b)[Math.floor(veri.length / 2)];
  const toplamHacim = toplam(veri, (k) => k.hacim_milyar_tl);

  const aylar = Array.from({ length: ufuk }, (_, t) => ((baslangicAy - 1 + t) % 12) + 1);
  const projeksiyon = veri.map((k) => {
    const sezon = talepler.filter((t) => t.kategori_id === k.id);
    return aylar.reduce((a, ay, t) => {
      const c = sezon.find((s) => s.ay === ay)?.sezon_katsayisi ?? 1;
      return a + (k.hacim_milyar_tl / 12) * c * (1 + k.buyume_tahmini / 100) ** ((t + 1) / 12);
    }, 0);
  });
  const toplamProj = toplam(projeksiyon);

  return veri.map((k, idx) => {
    const yuksekB = k.buyume_tahmini >= medB, yuksekM = k.net_katki >= medM;
    const ceyrek = yuksekB && yuksekM ? 'Yıldız' : yuksekB ? 'Hızlı Büyüyen' : yuksekM ? 'Nakit Üretici' : 'İzlenecek';
    const stokPayi = (projeksiyon[idx] / toplamProj) * 100;
    const mevcutPay = (k.hacim_milyar_tl / toplamHacim) * 100;
    const fark = stokPayi - mevcutPay;
    const goreliDegisim = (stokPayi / mevcutPay - 1) * 100;
    return {
      ...k, ceyrek,
      oncelik_skoru: yuvarla((w.hacim * nH(k) + w.buyume * nB(k) + w.marj * nM(k)) * 100, 1),
      mevcut_pay: yuvarla(mevcutPay, 1), stok_payi: yuvarla(stokPayi, 1), fark: yuvarla(fark, 2), goreli_degisim: yuvarla(goreliDegisim, 1),
      projeksiyon_milyar_tl: yuvarla(projeksiyon[idx], 1),
      stok_onerisi: goreliDegisim > 3 ? 'Stoğu artır' : goreliDegisim < -3 ? 'Stoğu azalt' : 'Koru',
    };
  }).sort((a, b) => b.oncelik_skoru - a.oncelik_skoru);
}

module.exports = { butceDagitimi, mevsimsellik, kampanyaTakvimi, lojistikOnceligi, saticiTesvik, kategoriMatrisi };
