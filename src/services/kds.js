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

function kampanyaTakvimi(kampanyalar, bugun = new Date(), sezon = []) {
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
      // Dönemin başladığı ayda sezon katsayısı en yüksek 2 kategori
      one_cikan_kategoriler: sezon
        .map((c) => ({ ad: c.ad, katsayi: c.aylar[bas.getMonth()] }))
        .sort((a, b) => b.katsayi - a.katsayi).slice(0, 2),
    });
  });
  return plan.sort((a, b) => a.baslangic.localeCompare(b.baslangic));
}

/* ------------------------------------------------------------------ *
 * 3) Lojistik: Trendyol Express / Gel-Al yaygınlaştırma önceliği
 * ------------------------------------------------------------------ */
function lojistikOnceligi(iller) {
  const talepNokta = (i) => (i.hacim_milyar_tl * 1000) / i.gelal_nokta; // nokta başına milyon TL
  const yogunluk = (i) => (i.gelal_nokta / i.nufus) * 1e5; // 100 bin kişi başına Gel-Al noktası
  const trYogunluk = (toplam(iller, (i) => i.gelal_nokta) / toplam(iller, (i) => i.nufus)) * 1e5;
  const nAcik = minMax(iller, (i) => -yogunluk(i));
  const nTeslim = minMax(iller, (i) => i.ort_teslim_saat);
  const nBuyume = minMax(iller, (i) => i.buyume_orani);
  const nHacim = minMax(iller, (i) => Math.log(i.hacim_milyar_tl));
  return iller.map((i) => {
    const skor = 0.35 * nTeslim(i) + 0.25 * nAcik(i) + 0.2 * nBuyume(i) + 0.2 * nHacim(i);
    // Türkiye ortalama yoğunluğuna ulaşmak için gereken nokta; yıllık genişleme mevcut ağın %50'si ile sınırlı
    const ihtiyac = Math.min(Math.max(0, Math.ceil((trYogunluk * i.nufus) / 1e5) - i.gelal_nokta), Math.ceil(i.gelal_nokta * 0.5));
    let oneri = 'Mevcut ağı koru';
    if (skor >= 0.6) oneri = i.akilli_dolap ? 'Gel-Al noktası + akıllı dolap ekle' : 'İlk akıllı dolapları kur + Gel-Al genişlet';
    else if (skor >= 0.45) oneri = ihtiyac ? 'Gel-Al esnaf noktası ekle' : 'Express teslimat kapasitesini artır';
    else if (i.ort_teslim_saat > 55) oneri = 'Bölgesel aktarma merkezi değerlendir';
    return {
      plaka: i.plaka, ad: i.ad, bolge: i.bolge, hacim_milyar_tl: i.hacim_milyar_tl, nufus: i.nufus,
      ort_teslim_saat: i.ort_teslim_saat, kargo_maliyet_endeksi: i.kargo_maliyet_endeksi,
      zamaninda_teslim_orani: i.zamaninda_teslim_orani,
      gelal_nokta: i.gelal_nokta, akilli_dolap: i.akilli_dolap,
      nokta_basina_talep: yuvarla(talepNokta(i), 1), gelal_yogunluk: yuvarla(yogunluk(i), 1), buyume_orani: i.buyume_orani,
      oncelik_skoru: yuvarla(skor * 100, 1), ek_nokta_ihtiyaci: ihtiyac, oneri,
    };
  }).sort((a, b) => b.oncelik_skoru - a.oncelik_skoru);
}

// Yeni Gel-Al noktalarını açgözlü (greedy) yöntemle dağıtır: her adımda
// (öncelik skoru)^2 x (kalan ihtiyaç oranı) en yüksek ile bir nokta verilir. Böylece
// hem öncelikli iller öne geçer hem de tek bir il tüm kaynağı almaz (azalan getiri).
function gelalDagit(oncelikler, yeniNokta) {
  const durum = oncelikler.filter((i) => i.ek_nokta_ihtiyaci > 0).map((i) => ({ ...i, eklenen: 0 }));
  const fayda = (i) => (i.oncelik_skoru / 100) ** 2 * (1 - i.eklenen / i.ek_nokta_ihtiyaci);
  for (let n = 0; n < yeniNokta; n++) {
    let enIyi = null, f = 0;
    durum.forEach((i) => { const v = fayda(i); if (v > f) { f = v; enIyi = i; } });
    if (!enIyi) break; // tüm ihtiyaç karşılandı
    enIyi.eklenen++;
  }
  return durum.filter((i) => i.eklenen > 0).map((i) => {
    const yeniToplam = i.gelal_nokta + i.eklenen;
    return {
      plaka: i.plaka, ad: i.ad, bolge: i.bolge, mevcut: i.gelal_nokta, eklenen: i.eklenen, yeni_toplam: yeniToplam,
      talep_once: yuvarla((i.hacim_milyar_tl * 1000) / i.gelal_nokta, 1),
      talep_sonra: yuvarla((i.hacim_milyar_tl * 1000) / yeniToplam, 1),
      // Gel-Al teslimi ev adresine göre ~%10-15 daha hızlıdır varsayımıyla, nokta artışının ortalama teslim süresine etkisi
      teslim_once: i.ort_teslim_saat,
      teslim_sonra: yuvarla(i.ort_teslim_saat * (1 - 0.12 * (i.eklenen / yeniToplam)), 1),
    };
  }).sort((a, b) => b.eklenen - a.eklenen);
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

/* ------------------------------------------------------------------ *
 * 6) İl segmentasyonu ve karar paketi (Karar Merkezi)
 *    Pazar büyüklüğü (hacim) x büyüme hızı -> 4 taktik segment
 * ------------------------------------------------------------------ */
const SEGMENTLER = {
  'Yıldız Pazar': { renk: 's1', strateji: 'Agresif büyüme', aciklama: 'Büyük ve hızlı büyüyen pazar: payı büyütmek için yatırımı artır.',
    taktikler: ['Reklam bütçesini hacim payının üzerine çıkar', 'Trendyol Express kapasitesini ve akıllı dolapları artır', 'Bölgeye özel Efsane Kasım ve bayram kampanyaları kur'] },
  'Kale Pazar': { renk: 's2', strateji: 'Payı koru, verimliliği artır', aciklama: 'Büyük ama büyümesi yavaşlayan olgun pazar: sadakat ve sepet büyüklüğüne odaklan.',
    taktikler: ['Reklamda verimlilik: bütçe payını hacim payının altında tut', 'Sadakat programı ve çapraz satışla sepet tutarını artır', 'Aynı gün / ertesi gün teslimat ile rakiplerden ayrış'] },
  'Yükselen Pazar': { renk: 's3', strateji: 'Erken giriş', aciklama: 'Küçük ama hızlı büyüyen pazar: rakiplerden önce marka bilinirliği ve altyapı kur.',
    taktikler: ['Farkındalık reklamı ve yerel influencer iş birlikleri', 'Gel-Al esnaf noktalarıyla teslimat süresini kısalt', 'Taksit ve kapıda ödeme seçeneklerini öne çıkar'] },
  'Niş Pazar': { renk: 's4', strateji: 'Düşük maliyetli büyüme', aciklama: 'Küçük ve yavaş büyüyen pazar: hedefli, düşük maliyetli araçlar kullan.',
    taktikler: ['Yalnızca performans (dönüşüm) reklamı', 'Bölgesel favori ürünle kampanya', 'Ücretsiz kargo eşiğiyle sepet birleştirme'] },
};
const medyanAl = (d) => { const s = [...d].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

function segmentle(iller) {
  const mH = medyanAl(iller.map((i) => i.hacim_milyar_tl));
  const mB = medyanAl(iller.map((i) => i.buyume_orani));
  return {
    esik: { hacim: mH, buyume: mB },
    iller: iller.map((i) => {
      const buyuk = i.hacim_milyar_tl >= mH, hizli = i.buyume_orani >= mB;
      const segment = buyuk && hizli ? 'Yıldız Pazar' : buyuk ? 'Kale Pazar' : hizli ? 'Yükselen Pazar' : 'Niş Pazar';
      return { ...i, segment, lojistik_darbogaz: i.ort_teslim_saat > 55 };
    }),
  };
}

const AYLAR_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

/**
 * secim: { plaka } | { bolge } | {}  ->  seçilen alan için göstergeler, kıyas, projeksiyon ve aksiyon listesi
 * ctx: { iller (segmentli), butce, lojistik, satici, kategori, plan, mevsim, bugun }
 */
function kararPaketi(secim, ctx) {
  const { iller, butce, lojistik, satici, kategori, plan, mevsim } = ctx;
  const bugun = ctx.bugun || new Date();
  const kapsam = secim.plaka ? iller.filter((i) => i.plaka === secim.plaka)
    : secim.bolge ? iller.filter((i) => i.bolge === secim.bolge) : iller;
  if (!kapsam.length) return null;
  const tur = secim.plaka ? 'il' : secim.bolge ? 'bolge' : 'turkiye';
  const ad = tur === 'il' ? kapsam[0].ad : tur === 'bolge' ? secim.bolge : 'Türkiye';

  const tNufus = toplam(iller, (i) => i.nufus), tHacim = toplam(iller, (i) => i.hacim_milyar_tl);
  const tGelal = toplam(iller, (i) => i.gelal_nokta), tSatici = toplam(iller, (i) => i.tahmini_satici_sayisi);
  const nufus = toplam(kapsam, (i) => i.nufus), hacim = toplam(kapsam, (i) => i.hacim_milyar_tl);
  const agirlikli = (f) => toplam(kapsam, (i) => f(i) * i.hacim_milyar_tl) / hacim;
  const butceMap = Object.fromEntries(butce.iller.map((b) => [b.plaka, b]));
  const lojMap = Object.fromEntries(lojistik.map((l) => [l.plaka, l]));
  const satMap = Object.fromEntries(satici.map((s) => [s.plaka, s]));
  const kapsamButce = toplam(kapsam, (i) => butceMap[i.plaka].butce_milyon_tl);

  const kpi = {
    hacim_milyar_tl: yuvarla(hacim, 1),
    pazar_payi: yuvarla(toplam(kapsam, (i) => i.alici_payi), 2),
    nufus_payi: yuvarla((nufus / tNufus) * 100, 2),
    buyume_orani: yuvarla(agirlikli((i) => i.buyume_orani), 1),
    kisi_basi_tl: Math.round((hacim * 1e9) / nufus),
    ort_teslim_saat: yuvarla(agirlikli((i) => i.ort_teslim_saat), 1),
    gelal_nokta: toplam(kapsam, (i) => i.gelal_nokta),
    akilli_dolap: toplam(kapsam, (i) => i.akilli_dolap),
    satici_sayisi: toplam(kapsam, (i) => i.tahmini_satici_sayisi),
    nufus,
    onerilen_butce_milyon_tl: yuvarla(kapsamButce, 1),
    butce_payi: yuvarla((kapsamButce / butce.toplamButce) * 100, 2),
    il_sayisi: kapsam.length,
  };
  const tr = {
    kisi_basi_tl: Math.round((tHacim * 1e9) / tNufus), buyume_orani: 52.2, ort_teslim_saat: 42.2,
    gelal_100bin: (tGelal / tNufus) * 1e5, satici_100bin: (tSatici / tNufus) * 1e5,
  };
  // Türkiye = 100 kıyas endeksi (yüksek = iyi)
  const kiyas = [
    { ad: 'Kişi başı harcama', deger: (kpi.kisi_basi_tl / tr.kisi_basi_tl) * 100 },
    { ad: 'Büyüme hızı', deger: (kpi.buyume_orani / tr.buyume_orani) * 100 },
    { ad: 'Teslimat hızı', deger: (tr.ort_teslim_saat / kpi.ort_teslim_saat) * 100 },
    { ad: 'Gel-Al yoğunluğu', deger: ((kpi.gelal_nokta / nufus) * 1e5 / tr.gelal_100bin) * 100 },
    { ad: 'Satıcı yoğunluğu', deger: ((kpi.satici_sayisi / nufus) * 1e5 / tr.satici_100bin) * 100 },
    { ad: 'Bütçe / hacim payı', deger: (kpi.butce_payi / kpi.pazar_payi) * 100 },
  ].map((k) => ({ ...k, deger: yuvarla(k.deger, 0) }));

  // 12 aylık talep projeksiyonu (BKM mevsimselliği x büyüme)
  const baslangic = bugun.getMonth() + 1; // gelecek ay (0 tabanlı +1)
  const projeksiyon = Array.from({ length: 12 }, (_, t) => {
    const ayIdx = (baslangic + t) % 12, yil = bugun.getFullYear() + Math.floor((baslangic + t) / 12);
    const f = mevsim[ayIdx]?.faktor ?? 1;
    const deger = toplam(kapsam, (i) => (i.hacim_milyar_tl / 12) * f * (1 + i.buyume_orani / 100) ** ((t + 1) / 12));
    const kampanya = plan.filter((p) => { const d = new Date(p.baslangic); return p.tur !== 'sezon' && d.getMonth() === ayIdx && d.getFullYear() === yil; }).map((p) => p.ad);
    return { ay: `${AYLAR_TR[ayIdx].slice(0, 3)} ${String(yil).slice(2)}`, deger: yuvarla(deger, 2), kampanya };
  });

  // Segment dağılımı
  const segmentSay = {};
  kapsam.forEach((i) => { segmentSay[i.segment] = (segmentSay[i.segment] || 0) + 1; });

  // ---------------- Aksiyonlar ----------------
  const aksiyonlar = [];
  const ekle = (a) => aksiyonlar.push(a);
  const oncelikSira = { 'Yüksek': 0, 'Orta': 1, 'Düşük': 2 };
  const fmt = (v, b = 1) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: b, maximumFractionDigits: b });
  // Hazırlığa hâlâ zaman olan (en az 21 gün) ilk özel dönem / kampanya
  const sonrakiKampanya = plan.find((p) => p.kalan_gun >= 21 && p.tur !== 'sezon') || plan[0];
  const tarih = (t) => new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  const enIyiKategoriler = kategori.slice(0, 2).map((k) => k.ad);

  if (tur === 'il') {
    const i = kapsam[0], b = butceMap[i.plaka], l = lojMap[i.plaka], st = satMap[i.plaka];
    const seg = SEGMENTLER[i.segment];
    // Reklam
    const hedefPay = i.alici_payi * ((1 + i.buyume_orani / 100) / 1.522);
    ekle({ alan: 'Reklam', ikon: 'para', oncelik: b.yatirim_carpani >= 1.5 ? 'Yüksek' : b.yatirim_carpani >= 1 ? 'Orta' : 'Düşük',
      baslik: b.yatirim_carpani >= 1 ? `Reklam bütçesini ${fmt(b.butce_milyon_tl, 1)} mn ₺'ye çıkar` : `Reklam bütçesini ${fmt(b.butce_milyon_tl, 1)} mn ₺ ile verimli tut`,
      aciklama: `Önerilen bütçe payı %${fmt(b.butce_payi, 2)}, pazar payı %${fmt(i.alici_payi, 2)} (${fmt(b.yatirim_carpani, 2)}×). Türkiye sıralaması ${b.sira}/81.`,
      hedef: hedefPay >= i.alici_payi ? `Beklenen: 12 ayda pazar payı %${fmt(i.alici_payi, 2)} → %${fmt(hedefPay, 2)}`
        : `Büyüme farkıyla pay %${fmt(hedefPay, 2)}'ye gerileyebilir; sadakatle kaybı sınırla` });
    // Lojistik
    ekle({ alan: 'Lojistik', ikon: 'kamyon', oncelik: l.oncelik_skoru >= 60 ? 'Yüksek' : l.oncelik_skoru >= 45 ? 'Orta' : 'Düşük',
      baslik: l.ek_nokta_ihtiyaci > 0 ? `${l.ek_nokta_ihtiyaci} yeni Gel-Al noktası aç` : l.oneri,
      aciklama: `Ortalama teslim ${fmt(i.ort_teslim_saat)} sa (Türkiye 42,2). Nokta başına talep ${fmt(l.nokta_basina_talep)} mn ₺. ${i.akilli_dolap ? i.akilli_dolap + ' akıllı dolap var.' : 'Akıllı dolap yok.'}`,
      hedef: i.ort_teslim_saat > 42.2 ? `Teslim süresini ${fmt(i.ort_teslim_saat)} → ${fmt(Math.max(42.2, i.ort_teslim_saat * 0.88))} saate indir` : 'Teslim süresini ülke ortalamasının altında tut' });
    // Satıcı
    if (st.komisyon_indirimi_puan > 0) ekle({ alan: 'Satıcı', ikon: 'magaza', oncelik: st.komisyon_indirimi_puan >= 3 ? 'Yüksek' : st.komisyon_indirimi_puan === 2 ? 'Orta' : 'Düşük',
      baslik: `Yeni satıcılara ${st.komisyon_indirimi_puan} puan komisyon indirimi`,
      aciklama: `İhracat payı %${fmt(st.ihracat_payi, 2)}, satıcı payı %${fmt(st.satici_sayi_payi, 2)}: üretimine göre ${fmt(st.acik_orani)} kat az satıcı. ${st.tesvik_paketi}.`,
      hedef: `Satıcı sayısını ${fmt(i.tahmini_satici_sayisi, 0)} → ${fmt(Math.round(i.tahmini_satici_sayisi * (1 + 0.1 * st.komisyon_indirimi_puan)), 0)} (+%${st.komisyon_indirimi_puan * 10})` });
    else ekle({ alan: 'Satıcı', ikon: 'magaza', oncelik: 'Düşük', baslik: 'Komisyon indirimi gerekmiyor',
      aciklama: `Satıcı sayısı üretim gücüyle uyumlu (açık oranı ${fmt(st.acik_orani, 2)}). Standart KOBİ eğitimleri yeterli.`, hedef: 'Mevcut satıcı tabanını koru' });
    // Kampanya
    ekle({ alan: 'Kampanya', ikon: 'takvim', oncelik: sonrakiKampanya.kalan_gun <= 60 ? 'Yüksek' : 'Orta',
      baslik: `${sonrakiKampanya.ad}: "${i.favori_urun}" odaklı bölgesel kampanya`,
      aciklama: `${sonrakiKampanya.kalan_gun} gün kaldı; hazırlık ${tarih(sonrakiKampanya.hazirlik_baslangic)} tarihinde başlamalı. Ödeme: ${sonrakiKampanya.odeme.secenekler[0]}. ${i.bolge} bölgesinde en çok satan ürün: ${i.favori_urun}.`,
      hedef: `Kampanya döneminde ${i.favori_kategori} satışlarını öne çıkar` });
    // Strateji
    ekle({ alan: 'Strateji', ikon: 'hedef', oncelik: 'Orta', baslik: `${i.segment}: ${seg.strateji}`, aciklama: seg.aciklama, hedef: seg.taktikler.join(' · ') });
  } else {
    const kb = kapsam.map((i) => butceMap[i.plaka]).sort((a, b) => b.yatirim_carpani * Math.sqrt(b.butce_milyon_tl) - a.yatirim_carpani * Math.sqrt(a.butce_milyon_tl));
    const artir = kb.filter((b) => b.yatirim_carpani > 1).slice(0, 3);
    const bs = kapsam.filter((i) => [34, 6, 35].includes(i.plaka));
    if (tur === 'turkiye') {
      ekle({ alan: 'Reklam', ikon: 'para', oncelik: 'Yüksek', baslik: `Bütçenin %${fmt(butce.ozet.buyuksehir_payi)}'ini büyükşehirlere, %${fmt(butce.ozet.anadolu_payi)}'ini diğer illere ayır`,
        aciklama: `Büyükşehirler hacmin %${fmt(butce.ozet.buyuksehir_hacim_payi, 0)}'ini oluşturuyor ama büyümeleri yavaş. Yatırımı en çok artırılacak iller: ${artir.map((b) => b.ad).join(', ')}.`,
        hedef: 'Anadolu illerinin pazar payını 12 ayda artır' });
    } else {
      ekle({ alan: 'Reklam', ikon: 'para', oncelik: kpi.butce_payi > kpi.pazar_payi * 1.2 ? 'Yüksek' : 'Orta',
        baslik: `${ad} bölgesine ${fmt(kapsamButce, 1)} mn ₺ reklam bütçesi`,
        aciklama: `Bütçe payı %${fmt(kpi.butce_payi, 1)}, pazar payı %${fmt(kpi.pazar_payi, 1)}. ${bs.length ? 'Büyükşehir: ' + bs.map((x) => x.ad).join(', ') + '. ' : ''}Yatırımı artırılacak iller: ${artir.map((b) => b.ad).join(', ') || '-'}.`,
        hedef: 'Bölgenin pazar payını büyüme farkıyla artır' });
    }
    const lj = kapsam.map((i) => lojMap[i.plaka]).sort((a, b) => b.oncelik_skoru - a.oncelik_skoru).slice(0, 3);
    ekle({ alan: 'Lojistik', ikon: 'kamyon', oncelik: lj[0].oncelik_skoru >= 60 ? 'Yüksek' : 'Orta',
      baslik: `Gel-Al / Express önceliği: ${lj.map((l) => l.ad).join(', ')}`,
      aciklama: lj.map((l) => `${l.ad} ${fmt(l.ort_teslim_saat)} sa${l.ek_nokta_ihtiyaci ? ', +' + l.ek_nokta_ihtiyaci + ' nokta' : ''}`).join(' · '),
      hedef: `Ortalama teslim ${fmt(kpi.ort_teslim_saat)} sa → ${fmt(Math.max(36, kpi.ort_teslim_saat * 0.9))} sa` });
    const sa = kapsam.map((i) => satMap[i.plaka]).filter((s) => s.komisyon_indirimi_puan > 0).sort((a, b) => b.tesvik_skoru - a.tesvik_skoru).slice(0, 3);
    ekle({ alan: 'Satıcı', ikon: 'magaza', oncelik: sa.length ? 'Yüksek' : 'Düşük',
      baslik: sa.length ? `Komisyon indirimi: ${sa.map((s) => `${s.ad} (−${s.komisyon_indirimi_puan})`).join(', ')}` : 'Bu bölgede komisyon indirimi gerekmiyor',
      aciklama: sa.length ? 'Üretim (ihracat) gücüne göre platformda az satıcısı olan iller. KOBİ ve yerel üreticiler için teşvik paketi uygula.' : 'Satıcı sayıları üretim gücüyle uyumlu.',
      hedef: sa.length ? 'Teşvikli illerde satıcı sayısını 12 ayda %20-30 artır' : 'Mevcut satıcı tabanını koru' });
    const fav = tur === 'bolge' ? kapsam[0] : null;
    ekle({ alan: 'Kampanya', ikon: 'takvim', oncelik: sonrakiKampanya.kalan_gun <= 60 ? 'Yüksek' : 'Orta',
      baslik: `${sonrakiKampanya.ad}: hazırlığa ${tarih(sonrakiKampanya.hazirlik_baslangic)} tarihinde başla`,
      aciklama: `${sonrakiKampanya.kalan_gun} gün kaldı. Öne çıkacak kategoriler: ${sonrakiKampanya.one_cikan_kategoriler.map((k) => k.ad).join(', ')}. Ödeme: ${sonrakiKampanya.odeme.secenekler.slice(0, 2).join('; ')}.${fav ? ` Bölgenin favori ürünü: ${fav.favori_urun}.` : ''}`,
      hedef: 'Kampanya dönemi hacmini geçen yılın üzerine taşı' });
    ekle({ alan: 'Kategori', ikon: 'kutu', oncelik: 'Orta', baslik: `Stok önceliği: ${enIyiKategoriler.join(' ve ')}`,
      aciklama: kategori.filter((k) => k.stok_onerisi === 'Stoğu artır').map((k) => k.ad).join(', ') + ' için stok artırılmalı.' + (fav ? ` ${fav.bolge} bölgesinde ${fav.favori_kategori} ağırlığı yüksek tutulmalı.` : ''),
      hedef: 'Stok devir hızını artır, stoksuz kalma oranını düşür' });
  }
  aksiyonlar.sort((a, b) => oncelikSira[a.oncelik] - oncelikSira[b.oncelik]);

  // Sıralama tablosu (bölge / Türkiye)
  const siralama = tur === 'il' ? [] : kapsam.map((i) => ({
    plaka: i.plaka, ad: i.ad, bolge: i.bolge, segment: i.segment, lojistik_darbogaz: i.lojistik_darbogaz,
    hacim_milyar_tl: i.hacim_milyar_tl, buyume_orani: i.buyume_orani, ort_teslim_saat: i.ort_teslim_saat,
    butce_milyon_tl: butceMap[i.plaka].butce_milyon_tl, yatirim_carpani: butceMap[i.plaka].yatirim_carpani,
    lojistik_skoru: lojMap[i.plaka].oncelik_skoru, komisyon_indirimi: satMap[i.plaka].komisyon_indirimi_puan,
  })).sort((a, b) => b.butce_milyon_tl - a.butce_milyon_tl);

  const il = tur === 'il' ? kapsam[0] : null;
  return {
    tur, ad, bolge: il ? il.bolge : secim.bolge || null,
    segment: il ? { ad: il.segment, ...SEGMENTLER[il.segment], lojistik_darbogaz: il.lojistik_darbogaz } : null,
    favori: il ? { urun: il.favori_urun, kategori: il.favori_kategori } : tur === 'bolge' ? { urun: kapsam[0].favori_urun, kategori: kapsam[0].favori_kategori } : null,
    veri_turu: il ? il.eticaret_veri_turu : null,
    kpi, tr, kiyas, projeksiyon, segment_dagilimi: segmentSay, aksiyonlar, siralama,
  };
}

module.exports = { SEGMENTLER, segmentle, kararPaketi, gelalDagit, butceDagitimi, mevsimsellik, kampanyaTakvimi, lojistikOnceligi, saticiTesvik, kategoriMatrisi };
