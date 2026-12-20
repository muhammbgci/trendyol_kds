/**
 * Trendyol KDS - Senaryo analizi tanımları
 * ------------------------------------------------------------------
 * Ekranların What-if bölümü (6 ay / 12 ay tahmini) ve kayıtlı senaryoların tanımları:
 *   piyasaSenaryolari : Kötümser / Baz / İyimser piyasa varsayımları
 *   parametreler      : her ekranda yöneticinin değiştirdiği kaydırıcılar
 *   modelVarsayimlari : modeldeki sabitler (şeffaflık için tabloda tutulur)
 *   ornekSenaryolar   : karşılaştırma ekranının boş açılmaması için örnek kayıtlar
 *
 * Panel bir seçeneği önermez: yönetici varsayımları değiştirir, sistem 6 ve 12 ay
 * sonundaki sonuçları üç piyasa senaryosunda hesaplar, kararı yönetici verir.
 */

// Piyasa senaryoları
//   reel_buyume       : e-ticaretin enflasyondan arındırılmış yıllık büyümesi (%)
//                       2025: nominal %52,2 (ETBİS) / TÜFE %30,9 (TÜİK) => reel ≈ %16
//   talep_carpani     : reklam ve kampanyaya tüketici tepkisi (1,00 = normal)
//   lojistik_iyilesme : teslim süresinin kendiliğinden yıllık kısalması (%)
//                       ETBİS: 46 saat (2023) -> 42,2 saat (2025) => yılda ≈ %4,2
//   satici_buyume     : platforma yıllık yeni satıcı katılımı (mevcut satıcıya oran, %)
//   satici_esneklik   : satıcıların komisyon teşvikine tepkisi (1,00 = model varsayımı)
const piyasaSenaryolari = [
  // kod, ad, sira, reel, talep, lojistik, satıcı büyüme, satıcı esneklik, açıklama
  ['kotumser', 'Kötümser', 1, 4, 0.85, 1.0, 8, 0.7, 'Talep yavaşlar: reel büyüme %4, tüketici kampanyalara ve reklama daha az tepki verir, lojistik iyileşme durur.'],
  ['baz', 'Baz', 2, 10, 1.0, 4.2, 15, 1.0, 'Son yılların eğilimi sürer: reel büyüme %10, teslim süresi yılda %4,2 kısalır (ETBİS 2023-2025 eğilimi).'],
  ['iyimser', 'İyimser', 3, 16, 1.15, 6.0, 22, 1.3, '2025 temposu korunur: reel büyüme %16 (2025 gerçekleşmesi), talep ve satıcı katılımı güçlü.'],
];

// Kaydırıcılar. soru: ORTAK (tüm ekranlar) veya S1-S4
//   olcek: oran   = her bölgede aynı anlamı taşıyan değer (%, puan, ay)
//          mutlak = adet / tutar; bölge seçilince aralığı ve varsayılanı bölgenin büyüklüğüne göre ölçeklenir
// [soru, anahtar, ad, birim, olcek, min, max, adım, varsayılan, açıklama]
const parametreler = [
  ['ORTAK', 'enflasyon', 'Yıllık enflasyon (TÜFE) varsayımı', '%', 'oran', 10, 45, 0.5, 24.1,
    'TCMB Piyasa Katılımcıları Anketi Aralık 2026: 12 ay sonrası TÜFE beklentisi %24,11. Nominal büyüme = (1 + enflasyon) × (1 + reel büyüme) − 1.'],

  ['S1', 'aylik_butce', 'Aylık reklam bütçesi', 'mn ₺', 'mutlak', 100, 3000, 50, 800, 'Dijital reklam bütçesinin aylık toplamı.'],
  ['S1', 'anadolu_payi', "Bütçenin Anadolu'ya (78 il) ayrılan payı", '%', 'oran', 0, 100, 5, 40, 'Kalanı İstanbul, Ankara ve İzmir için kullanılır.'],

  ['S2', 'indirim_orani', 'Kampanya dönemi ortalama indirim', '%', 'oran', 0, 40, 1, 15, 'Efsane Kasım, Ramazan, bayram ve özel günlerde kampanyalı ürünlerdeki ortalama indirim.'],
  ['S2', 'platform_katkisi', 'İndirimin platformca karşılanan kısmı', '%', 'oran', 0, 100, 5, 10, 'Pazaryeri kampanyalarında indirimin büyük kısmını satıcı karşılar; varsayılan %10 (tahmin). Kalan kısmı satıcı karşılar.'],
  ['S2', 'bnpl_payi', 'Alışveriş kredisi / BNPL ödeme payı', '%', 'oran', 2, 20, 0.5, 4.8, "Bugün 'Diğer (cüzdan, BNPL vb.)' payı %4,8 (ETBİS 2025)."],

  ['S3', 'yeni_gelal', 'Yeni Gel-Al noktası', 'adet', 'mutlak', 0, 6000, 250, 1500, 'Bugün 10.000 nokta. Noktalar 12 ayda eşit hızla açılır; nüfusu ve teslim süresi yüksek illere daha çok nokta düşer.'],
  ['S3', 'yeni_dolap', 'Yeni akıllı teslimat dolabı', 'adet', 'mutlak', 0, 1500, 50, 300, 'Bugün 26 ilde 1.800 dolap. Bir dolap 2 Gel-Al noktası kapasitesinde sayılır.'],
  ['S3', 'express_il', 'Trendyol Express ağına eklenen il', 'il', 'mutlak', 0, 30, 1, 10, 'Teslim süresi en uzun illerden başlayarak ağa eklenen il sayısı.'],

  ['S4', 'komisyon_indirimi', 'Hedef illerde komisyon indirimi', 'puan', 'oran', 0, 10, 0.5, 3, 'Teşvik süresince hedef illerdeki tüm satıcılara uygulanır.'],
  ['S4', 'tesvik_suresi', 'Teşvik süresi', 'ay', 'oran', 3, 12, 1, 6, 'İndirimin uygulandığı ay sayısı.'],
  ['S4', 'oran_esigi', 'Hedef il eşiği (üretim payı / satıcı payı)', '×', 'oran', 0, 3, 0.1, 1.5, 'Bu oranın üzerindeki iller hedef kabul edilir (1 ve üzerinde üretim payı en az %0,5 aranır). 0 = tüm iller; bölge planında varsayılan 0.'],
];

// Model sabitleri: [soru, anahtar, değer, birim, açıklama]  (tümü TAHMİN / varsayım)
const modelVarsayimlari = [
  ['ORTAK', 'hacim_2026_buyume', 40, '%', '2026 nominal e-ticaret büyümesi tahmini (2026 sonu TÜFE beklentisi %29,9 + reel ≈ %8). Projeksiyonun başlangıç seviyesi.'],
  ['ORTAK', 'trendyol_payi', 20, '%', "Trendyol'un genel e-ticaret hacmindeki payı (tahmin; genel hacim hizmet ve seyahati de kapsar)."],
  ['S1', 'roas_buyuksehir', 6, '₺/₺', 'Büyükşehirlerde ilk 1 ₺ reklamın getirdiği satış (rekabet yoğun, pazar doygun).'],
  ['S1', 'roas_anadolu', 9, '₺/₺', 'Anadolu illerinde ilk 1 ₺ reklamın getirdiği satış (penetrasyon düşük, reklam maliyeti ucuz).'],
  ['S1', 'doygunluk', 1, '%', 'Azalan getiri ölçeği: grubun aylık Trendyol satışının bu oranı kadar bütçeden sonra getiri belirgin düşer.'],
  ['S1', 'gecikme_buyuksehir', 1, 'ay', 'Reklam etkisinin tam oturma süresi (bilinirlik yüksek).'],
  ['S1', 'gecikme_anadolu', 3, 'ay', 'Reklam etkisinin tam oturma süresi (yeni müşteri kazanımı yavaş).'],
  ['S2', 'esneklik', 1.5, '×', '1 puan indirimin kampanyalı ürünlerde yarattığı talep artışı (%).'],
  ['S2', 'katilim', 35, '%', 'Kampanya günlerinde satışların kampanyalı ürünlerden gelen kısmı.'],
  ['S2', 'bnpl_etkisi', 0.4, '%', 'BNPL ödeme payındaki her 1 puan artışın toplam satışa etkisi.'],
  ['S2', 'net_komisyon', 12.42, '%', 'Ek satıştan platforma kalan ortalama komisyon (iadeler düşüldükten sonra).'],
  ['S3', 'gelal_tavan', 40, '%', 'Gel-Al ve dolapla teslim alınan siparişlerin ulaşabileceği en yüksek pay.'],
  ['S3', 'teslim_etkisi', 35, '%', "Gel-Al'a kayan siparişlerde teslim süresindeki kısalma."],
  ['S3', 'maliyet_etkisi', 30, '%', "Gel-Al'a kayan siparişlerde kargo maliyetindeki düşüş."],
  ['S3', 'express_etkisi', 25, '%', 'Express ağına eklenen ilde teslim süresindeki kısalma (aktarma merkezi atlanır, dağıtım ertesi güne iner).'],
  ['S3', 'nokta_maliyeti', 40, 'bin ₺', 'Bir Gel-Al noktasının kurulum maliyeti (terminal, tabela, eğitim).'],
  ['S3', 'dolap_maliyeti', 350, 'bin ₺', 'Bir akıllı teslimat dolabının kurulum maliyeti.'],
  ['S3', 'express_maliyeti', 25, 'mn ₺', 'Bir ili Express ağına eklemenin kurulum maliyeti (aktarma noktası, araç).'],
  ['S4', 'yakalama', 0.6, '%/ay', 'Her 1 puan komisyon indiriminin, hedef ildeki açığın (üretime göre eksik satıcı) aylık kapanma hızı.'],
  ['S4', 'dogal_artis', 10, '%', 'Satıcı açığı olmayan ilde her 1 puan komisyon indiriminin aylık doğal satıcı kazanımına eklediği artış.'],
  ['S4', 'satici_aylik_satis', 120, 'bin ₺', 'Olgunlaşmış bir satıcının aylık satışı.'],
  ['S4', 'olgunlasma', 3, 'ay', 'Yeni satıcının satışlarının oturma süresi.'],
  ['S4', 'ort_komisyon', 15, '%', 'Ortalama komisyon oranı.'],
  ['S4', 'edinme_maliyeti', 15, 'bin ₺', 'Teşvikle gelen satıcı başına kazanım maliyeti (eğitim, hesap yöneticisi, reklam kredisi).'],
];

// Örnek kayıtlı senaryolar (admin): [soru, ad, piyasa, parametreler, açıklama, bölge adı / plaka (yoksa Türkiye geneli)]
// Bölge ve il kapsamı yalnızca S3 ve S4'te kullanılır; bu senaryolarda tüm kaydırıcı değerleri açıkça yazılır.
const ornekSenaryolar = [
  ['S1', "Bütçenin %60'ı Anadolu'ya", 'baz', { aylik_butce: 800, anadolu_payi: 60 }, 'Aylık 800 mn ₺'],
  ['S1', "Bütçenin %25'i Anadolu'ya", 'baz', { aylik_butce: 800, anadolu_payi: 25 }, 'Aylık 800 mn ₺'],
  ['S2', 'Derin indirim, platform katkısı yüksek', 'baz', { indirim_orani: 25, platform_katkisi: 50, bnpl_payi: 4.8 }, ''],
  ['S2', 'Hafif indirim + BNPL yaygınlaşır', 'baz', { indirim_orani: 10, platform_katkisi: 20, bnpl_payi: 9 }, ''],
  ['S3', '3.000 Gel-Al noktası', 'baz', { yeni_gelal: 3000, yeni_dolap: 0, express_il: 0 }, ''],
  ['S3', '1.000 nokta + 600 dolap + 10 Express ili', 'baz', { yeni_gelal: 1000, yeni_dolap: 600, express_il: 10 }, ''],
  ['S4', '3 puan indirim, 6 ay', 'baz', { komisyon_indirimi: 3, tesvik_suresi: 6, oran_esigi: 1.5 }, ''],
  ['S4', '5 puan indirim, 12 ay', 'baz', { komisyon_indirimi: 5, tesvik_suresi: 12, oran_esigi: 1.5 }, ''],
  ['S3', 'Doğu Anadolu: 14 ilin tümü Express ağına', 'baz', { yeni_gelal: 0, yeni_dolap: 0, express_il: 14 }, '', 'Doğu Anadolu'],
  ['S3', 'Güneydoğu Anadolu: 500 Gel-Al noktası', 'baz', { yeni_gelal: 500, yeni_dolap: 0, express_il: 0 }, '', 'Güneydoğu Anadolu'],
  ['S4', 'Karadeniz: 5 puan indirim, 12 ay', 'baz', { komisyon_indirimi: 5, tesvik_suresi: 12, oran_esigi: 0 }, '', 'Karadeniz'],
  ['S4', 'Akdeniz: 5 puan indirim, 12 ay', 'baz', { komisyon_indirimi: 5, tesvik_suresi: 12, oran_esigi: 0 }, '', 'Akdeniz'],
  ['S4', 'Karadeniz: 5 puan, 3 ay, satıcı açığı olan iller', 'baz', { komisyon_indirimi: 5, tesvik_suresi: 3, oran_esigi: 1 }, '', 'Karadeniz'],
];

const ekKaynaklar = [
  ['TCMB Piyasa Katılımcıları Anketi, Aralık 2026 (Borsagündem)', 'https://www.borsagundem.com.tr/tcmb-anketinde-yil-sonu-enflasyon-beklentisi-geriledi-2027-faiz-ve-dolar-tahmini-yukseldi', 'Senaryo analizi: 2026 sonu TÜFE %29,93, 12 ay sonrası TÜFE %24,11 beklentisi'],
];

module.exports = { piyasaSenaryolari, parametreler, modelVarsayimlari, ornekSenaryolar, ekKaynaklar };
