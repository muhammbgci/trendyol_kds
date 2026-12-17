/**
 * Trendyol KDS - Kaynak veriler
 * ------------------------------------------------------------------
 * Bu dosyadaki RESMİ veriler internetteki açık kaynaklardan derlenmiştir.
 * Her veri setinin yanında kaynağı yazılıdır. "TAHMİN/MODEL" olarak işaretli
 * değerler resmi verilerden türetilmiş tahminlerdir (bkz. olustur.js).
 */

// TÜİK ADNKS 2023 il nüfusları (kaynak: TÜİK, Wikipedia "Provinces of Turkey by population" tablosu üzerinden)
// [plaka, il, bölge, nüfus]
const iller = [
  [1,'Adana','Akdeniz',2270298],[2,'Adıyaman','Güneydoğu Anadolu',604978],[3,'Afyonkarahisar','Ege',751344],
  [4,'Ağrı','Doğu Anadolu',511238],[5,'Amasya','Karadeniz',339529],[6,'Ankara','İç Anadolu',5803482],
  [7,'Antalya','Akdeniz',2696249],[8,'Artvin','Karadeniz',172356],[9,'Aydın','Ege',1161702],
  [10,'Balıkesir','Marmara',1273519],[11,'Bilecik','Marmara',228058],[12,'Bingöl','Doğu Anadolu',285655],
  [13,'Bitlis','Doğu Anadolu',359747],[14,'Bolu','Karadeniz',324789],[15,'Burdur','Akdeniz',277452],
  [16,'Bursa','Marmara',3214571],[17,'Çanakkale','Marmara',570499],[18,'Çankırı','İç Anadolu',205501],
  [19,'Çorum','Karadeniz',528351],[20,'Denizli','Ege',1059082],[21,'Diyarbakır','Güneydoğu Anadolu',1818133],
  [22,'Edirne','Marmara',419913],[23,'Elazığ','Doğu Anadolu',604411],[24,'Erzincan','Doğu Anadolu',243399],
  [25,'Erzurum','Doğu Anadolu',749993],[26,'Eskişehir','İç Anadolu',915418],[27,'Gaziantep','Güneydoğu Anadolu',2164134],
  [28,'Giresun','Karadeniz',461712],[29,'Gümüşhane','Karadeniz',148539],[30,'Hakkari','Doğu Anadolu',287625],
  [31,'Hatay','Akdeniz',1544640],[32,'Isparta','Akdeniz',449777],[33,'Mersin','Akdeniz',1938389],
  [34,'İstanbul','Marmara',15655924],[35,'İzmir','Ege',4479525],[36,'Kars','Doğu Anadolu',278335],
  [37,'Kastamonu','Karadeniz',388990],[38,'Kayseri','İç Anadolu',1445683],[39,'Kırklareli','Marmara',377156],
  [40,'Kırşehir','İç Anadolu',247179],[41,'Kocaeli','Marmara',2102907],[42,'Konya','İç Anadolu',2320241],
  [43,'Kütahya','Ege',575674],[44,'Malatya','Doğu Anadolu',742725],[45,'Manisa','Ege',1475716],
  [46,'Kahramanmaraş','Akdeniz',1116618],[47,'Mardin','Güneydoğu Anadolu',888874],[48,'Muğla','Ege',1066736],
  [49,'Muş','Doğu Anadolu',399879],[50,'Nevşehir','İç Anadolu',315994],[51,'Niğde','İç Anadolu',377080],
  [52,'Ordu','Karadeniz',775800],[53,'Rize','Karadeniz',350506],[54,'Sakarya','Marmara',1098115],
  [55,'Samsun','Karadeniz',1377546],[56,'Siirt','Güneydoğu Anadolu',347412],[57,'Sinop','Karadeniz',229716],
  [58,'Sivas','İç Anadolu',650401],[59,'Tekirdağ','Marmara',1167059],[60,'Tokat','Karadeniz',606934],
  [61,'Trabzon','Karadeniz',824352],[62,'Tunceli','Doğu Anadolu',89317],[63,'Şanlıurfa','Güneydoğu Anadolu',2213964],
  [64,'Uşak','Ege',377001],[65,'Van','Doğu Anadolu',1127612],[66,'Yozgat','İç Anadolu',420699],
  [67,'Zonguldak','Karadeniz',591492],[68,'Aksaray','İç Anadolu',438504],[69,'Bayburt','Karadeniz',86047],
  [70,'Karaman','İç Anadolu',263960],[71,'Kırıkkale','İç Anadolu',285744],[72,'Batman','Güneydoğu Anadolu',647205],
  [73,'Şırnak','Güneydoğu Anadolu',570745],[74,'Bartın','Karadeniz',207238],[75,'Ardahan','Doğu Anadolu',92819],
  [76,'Iğdır','Doğu Anadolu',209738],[77,'Yalova','Marmara',304780],[78,'Karabük','Karadeniz',255242],
  [79,'Kilis','Güneydoğu Anadolu',155179],[80,'Osmaniye','Akdeniz',557666],[81,'Düzce','Karadeniz',409865],
];

// İl merkez koordinatları (il sınırı poligonlarının ağırlık merkezi) [enlem, boylam]
const koordinat = {1:[37.4614,35.5948],2:[37.8046,38.3357],3:[38.6225,30.6557],4:[39.5746,43.2687],5:[40.6914,35.7213],6:[39.7952,32.6175],7:[36.7986,30.9211],8:[41.1096,41.8167],9:[37.7528,28.0176],10:[39.6751,27.866],11:[40.116,30.12],12:[39.0457,40.7217],13:[38.5506,42.4025],14:[40.601,31.6672],15:[37.4229,30.0907],16:[40.1149,29.0267],17:[40.0562,26.7518],18:[40.6897,33.4271],19:[40.5664,34.6622],20:[37.734,29.2628],21:[38.136,40.3466],22:[41.2455,26.6033],23:[38.6763,39.4273],24:[39.6658,39.3162],25:[40.055,41.5626],26:[39.5987,31.0787],27:[37.0918,37.3439],28:[40.5757,38.5912],29:[40.332,39.4132],30:[37.4354,44.109],31:[36.4417,36.2563],32:[37.9227,30.9528],33:[36.6914,33.8276],34:[41.1488,28.8471],35:[38.4837,27.3122],36:[40.4739,43.066],37:[41.4908,33.6694],38:[38.6789,35.8565],39:[41.6817,27.4443],40:[39.3156,34.1685],41:[40.8586,29.8952],42:[38.0382,32.6399],43:[39.2726,29.5879],44:[38.5124,38.1164],45:[38.7651,28.1478],46:[37.9208,36.9857],47:[37.3662,40.8988],48:[37.027,28.4685],49:[39.0138,41.8823],50:[38.8116,34.6911],51:[37.9538,34.7369],52:[40.7875,37.5366],53:[40.9323,40.8696],54:[40.7414,30.5404],55:[41.2128,36.0177],56:[37.9481,42.1852],57:[41.6233,34.8835],58:[39.5679,37.3162],59:[41.1119,27.4454],60:[40.3656,36.6068],61:[40.7973,39.8185],62:[39.1886,39.5117],63:[37.2504,39.1035],64:[38.5347,29.3603],65:[38.4758,43.6379],66:[39.6628,35.2507],67:[41.2521,31.8412],68:[38.3711,33.8416],69:[40.2369,40.2315],70:[37.043,33.1932],71:[39.7794,33.6983],72:[38.001,41.4081],73:[37.5069,42.6157],74:[41.5487,32.4691],75:[41.1162,42.7621],76:[39.9038,43.9642],77:[40.5868,29.1236],78:[41.1661,32.6327],79:[36.8071,37.1447],80:[37.2653,36.2452],81:[40.8943,31.2679]};

// T.C. Ticaret Bakanlığı - "Türkiye'de E-Ticaretin Görünümü Raporu 2025" (Mayıs 2026)
// Tablo 6: Kasım 2025 pazar yerlerinde ALICI illere göre hacim payı (%)
const aliciIlPayi = { 34: 31, 6: 10, 35: 7, 16: 4, 7: 4, 41: 3, 1: 2, 42: 2, 33: 2 };
// Tablo 5: Kasım 2025 pazar yerlerinde SATICI illere göre hacim payı (%)
const saticiIlPayi = { 34: 67, 6: 4.9, 35: 4.3, 16: 2.9, 38: 1.6, 7: 1.2, 1: 1.2, 27: 1.2, 41: 1.1 };

// T.C. Ticaret Bakanlığı - Faaliyet illerine göre ihracat, Ekim 2025 (milyon USD)
const ihracatEkim2025 = { 34: 4859, 41: 3019, 35: 1929, 16: 1821, 6: 1107, 59: 1101, 54: 1013, 27: 892,
  33: 819, 45: 688, 19: 484, 26: 444, 31: 438, 20: 412, 1: 402 };
const ihracatEkim2025Diger = 4572; // diğer 66 il toplamı
const ihracatEkim2025Toplam = 24001;

// ETBİS / Ticaret Bakanlığı yıllık e-ticaret hacmi (milyar TL) ve resmi büyüme oranları
const yillikHacim = [
  // yıl, genel hacim (milyar TL), işlem sayısı (milyon), resmi büyüme %, kaynak
  [2019, 136.0, null, null, 'ETBİS'],
  [2020, 226.2, null, 66.3, 'ETBİS'],
  [2021, 381.5, null, 68.7, 'ETBİS'],
  [2022, 800.7, null, 109.9, 'ETBİS'],
  [2023, 1850.0, null, 115.2, 'ETBİS - E-Ticaretin Görünümü 2023'],
  [2024, 3162.0, 5910, 61.7, 'ETBİS - E-Ticaretin Görünümü 2024'],
  [2025, 4567.0, 5940, 52.2, 'ETBİS - E-Ticaretin Görünümü 2025'],
];

// E-Ticaretin Görünümü 2025 - genel göstergeler
const genelGostergeler = [
  ['eticaret_hacmi_2025', 'Genel e-ticaret hacmi (2025)', 4567, 'milyar TL', 'ETBİS 2025'],
  ['eticaret_buyume_2025', 'Yıllık büyüme (2025)', 52.2, '%', 'ETBİS 2025'],
  ['eticaret_usd_2025', 'E-ticaret hacmi (USD)', 115.43, 'milyar USD', 'ETBİS 2025'],
  ['perakende_hacim_2025', 'Perakende e-ticaret hacmi', 2457, 'milyar TL', 'ETBİS 2025'],
  ['islem_sayisi_2025', 'Toplam işlem sayısı', 5.94, 'milyar adet', 'ETBİS 2025'],
  ['perakende_islem_2025', 'Perakende işlem sayısı', 1.94, 'milyar adet', 'ETBİS 2025'],
  ['isletme_sayisi_2025', 'E-ticaret yapan işletme', 634611, 'adet', 'ETBİS 2025'],
  ['gsyh_payi_2025', 'E-ticaretin GSYH içindeki payı', 6.9, '%', 'ETBİS 2025'],
  ['ticaret_payi_2025', 'E-ticaretin genel ticaretteki payı', 19.3, '%', 'ETBİS 2025'],
  ['hizli_ticaret_2025', 'Hızlı ticaret hacmi', 388.7, 'milyar TL', 'ETBİS 2025'],
  ['kasim_buyume_2025', 'Kasım 2025 hacim artışı (yıllık)', 41.5, '%', 'ETBİS 2025'],
  ['ort_teslim_suresi_2025', 'Ortalama kargo teslim süresi', 42.2, 'saat', 'ETBİS 2025'],
  ['ort_teslim_suresi_2023', 'Ortalama kargo teslim süresi (2 yıl önce)', 46, 'saat', 'ETBİS 2025'],
  ['teslim_24_48_orani', '24-48 saatte teslim edilen sipariş', 53, '%', 'ETBİS 2025'],
  ['sehir_ici_gonderi_orani', 'Şehir içi gönderi oranı', 17, '%', 'ETBİS 2025'],
  ['kadin_harcama_payi', 'Pazar yerlerinde kadınların harcama payı', 56, '%', 'ETBİS 2025'],
  ['kadin_islem_payi', 'Pazar yerlerinde kadınların işlem payı', 74.6, '%', 'ETBİS 2025'],
  ['kart_odeme_2025', 'Kartlı ödemeler (toplam)', 24.1, 'trilyon TL', 'BKM 2025 Faaliyet Raporu'],
  ['internet_kart_2025', 'İnternetten kartlı ödemeler', 7.3, 'trilyon TL', 'BKM 2025 Faaliyet Raporu'],
  ['internet_kart_buyume_2025', 'İnternetten kartlı ödeme büyümesi', 57, '%', 'BKM 2025 Faaliyet Raporu'],
  ['internet_kart_payi_2025', 'İnternet ödemelerinin kartlı ödemelerdeki payı', 30, '%', 'BKM 2025 Faaliyet Raporu'],
  ['trendyol_is_ortagi', 'Trendyol iş ortağı (satıcı) sayısı', 250000, 'adet (+)', 'Trendyol Sosyoekonomik Etki Raporu 2025'],
  ['trendyol_musteri', 'Trendyol müşteri sayısı', 40, 'milyon (+)', 'Trendyol Sosyoekonomik Etki Raporu 2025'],
  ['trendyol_gunluk_kullanici', 'Trendyol günlük kullanıcı', 20, 'milyon (+)', 'Trendyol Sosyoekonomik Etki Raporu 2025'],
  ['trendyol_gelal_nokta', 'Trendyol Gel-Al noktası', 10000, 'adet', 'Trendyol / DHA, Nisan 2026'],
  ['trendyol_akilli_dolap', 'Akıllı teslimat dolabı', 1800, 'adet (26 il)', 'Trendyol / DHA, Nisan 2026'],
  ['trendyol_express_dolap', 'Trendyol Express dolabı', 500, 'adet', 'Trendyol / DHA, Nisan 2026'],
  ['trendyol_esnaf_nokta', 'Esnaf teslimat noktası', 7300, 'adet', 'Trendyol / DHA, Nisan 2026'],
  ['trendyol_ekonomik_etki', 'Her 1 TL faaliyetin ekonomiye etkisi', 6.94, 'TL', 'Trendyol Sosyoekonomik Etki Raporu 2025'],
];

// Trendyol 2025 ilk yarı: bölgelere göre en çok satan ürün (Karar, Trendyol verisi)
// [ürün, ilişkili kategori]
const bolgeFavori = {
  'Marmara': ['Elbise', 'Giyim, Ayakkabı & Aksesuar'],
  'Ege': ['Elbise', 'Giyim, Ayakkabı & Aksesuar'],
  'İç Anadolu': ['Telefon kılıfı', 'Elektronik'],
  'Doğu Anadolu': ['Telefon kılıfı', 'Elektronik'],
  'Karadeniz': ['Çorap', 'Giyim, Ayakkabı & Aksesuar'],
  'Akdeniz': ['Parfüm', 'Kozmetik & Kişisel Bakım'],
  'Güneydoğu Anadolu': ['Parfüm', 'Kozmetik & Kişisel Bakım'],
};

// Trendyol satıcılarının bölgesel dağılımı (Sosyoekonomik Etki Raporu 2025): Marmara %50, İç Anadolu %15, Ege %13
const trendyolSaticiBolge = { 'Marmara': 50, 'İç Anadolu': 15, 'Ege': 13 };

// E-Ticaretin Görünümü 2025 - Ödeme yöntemleri (hacim payı %)
const odemeYontemleri = [
  ['Kredi / banka kartı', 62.5], ['Havale / EFT', 29.2], ['Kapıda ödeme', 3.5], ['Diğer (cüzdan, BNPL vb.)', 4.8],
];

// BKM 2025 Faaliyet Raporu - kart türüne göre kartlı ödeme (milyar TL) ve büyüme %
const kartTurleri = [ ['Kredi kartı', 20400, 54], ['Banka kartı', 3400, 53], ['Ön ödemeli kart', 229.9, -25] ];

// BKM Kartmetre - Genel Kartlı Ödeme Endeksi (Nominal), aylık (2024 tam yıl, 2025 Ocak-Eylül)
const bkmEndeks = {
  2024: [2294.9, 2394.8, 2794.4, 2667.5, 3011.0, 2998.4, 3362.1, 3360.3, 3428.5, 3519.8, 3626.7, 4020.4],
  2025: [3800.4, 3602.0, 4146.4, 4218.3, 4732.4, 4521.2, 5117.7, 5076.9, 5178.3, null, null, null],
};
// BKM Kartmetre - Genel Kartlı Ödeme Endeksi (Reel)
const bkmReelEndeks = {
  2024: [300.1, 299.5, 338.8, 313.5, 342.3, 335.3, 364.3, 355.3, 352.0, 351.3, 354.0, 388.5],
  2025: [349.6, 324.0, 364.0, 359.5, 397.3, 374.4, 415.3, 403.7, 398.9, null, null, null],
};
// E-Ticaretin Görünümü 2025, Grafik 5 - e-ticaretin genel ticaret içindeki aylık payı (%)
const aylikEticaretPayi2025 = [22.4, 21.4, 21.8, 22.4, 19.3, 17.2, 17.3, 17.9, 17.2, 17.8, 22.4, 17.6];
// BKM Aralık 2025 basın bülteni: internetten kartlı ödeme 760.4 milyar TL (+%46)
const aralik2025InternetKart = 760.4;

// Kategoriler. hacim: ETBİS 2025 (milyar TL) varsa resmi; yoksa TAHMİN.
// ticaret_payi: kategorinin genel ticaret içindeki e-ticaret payı (ETBİS 2025)
// iade: iptal/iade oranı % (ETBİS 2025 Grafik 13)
// komisyon / büyüme: TAHMİN (pazar yeri ortalamaları; kamuya açık resmi veri yok)
const kategoriler = [
  // ad, hacim, hacimResmi, ticaretPayi, iade, iadeResmi, komisyon, buyume, renk
  ['Giyim, Ayakkabı & Aksesuar', 428.70, true, 25.4, 21.6, true, 21.0, 46.0],
  ['Elektronik', 304.34, true, 38.6, 12.0, true, 8.0, 44.0],
  ['Kozmetik & Kişisel Bakım', 118.0, false, null, 6.5, false, 16.5, 63.0],
  ['Ev & Yaşam / Mobilya', 176.0, false, null, 9.0, false, 17.0, 57.0],
  ['Beyaz Eşya', 142.0, false, 35.3, 7.2, true, 9.5, 41.0],
  ['Spor & Outdoor', 68.0, false, 35.7, 11.4, true, 18.0, 55.0],
  ['Süpermarket & Gıda', 210.0, false, 5.0, 3.0, false, 9.0, 56.0],
  ['Anne & Bebek', 46.0, false, null, 8.0, false, 15.0, 50.0],
];

// Kategori sezon katsayıları (TAHMİN): her ayın yıllık ortalamaya oranı.
// BKM aylık endeks profili + kategori sezon bilgisi (bahar/sonbahar sezon geçişi, Ramazan, Efsane Kasım, okula dönüş).
const kategoriSezon = {
  'Giyim, Ayakkabı & Aksesuar': [0.82,0.80,1.08,1.12,1.05,0.92,0.88,0.90,1.10,1.12,1.25,0.96],
  'Elektronik':                 [0.86,0.82,0.92,0.94,0.96,0.95,0.94,0.98,1.02,1.00,1.45,1.16],
  'Kozmetik & Kişisel Bakım':   [0.90,0.98,1.12,1.02,1.08,0.95,0.92,0.90,0.95,0.98,1.18,1.02],
  'Ev & Yaşam / Mobilya':       [0.88,0.86,1.06,1.08,1.04,0.98,0.94,1.02,1.10,1.00,1.12,0.92],
  'Beyaz Eşya':                 [0.84,0.82,0.98,0.96,1.04,1.10,1.06,0.98,0.94,0.96,1.36,0.96],
  'Spor & Outdoor':             [0.86,0.84,0.96,1.08,1.18,1.20,1.06,0.98,1.00,0.92,1.04,0.88],
  'Süpermarket & Gıda':         [0.96,0.94,1.14,1.02,0.98,1.00,0.98,0.98,0.98,1.00,1.04,0.98],
  'Anne & Bebek':               [0.94,0.92,0.98,1.00,1.02,0.98,0.98,1.00,1.04,1.02,1.16,0.96],
};

// Kampanya dönemleri (gerçek tarihler; 2027 tarihleri dini takvime göre yaklaşık)
const kampanyalar = [
  ['Ramazan 2025', 'ozel_gun', '2025-03-01', '2025-03-29', 'BKM endeksi Mart 2025: 4146.4 (Şubat: 3602.0, +%15.1)'],
  ['Ramazan Bayramı 2025', 'bayram', '2025-03-30', '2025-04-01', ''],
  ['Kurban Bayramı 2025', 'bayram', '2025-06-06', '2025-06-09', ''],
  ['Yaz Sezonu / Tatil 2025', 'sezon', '2025-06-15', '2025-08-31', 'BKM endeksi Temmuz 2025: 5117.7 (yılın zirvesi, Eylül hariç)'],
  ['Okula Dönüş 2025', 'sezon', '2025-08-25', '2025-09-15', 'Okullar 8 Eylül 2025'],
  ['Sonbahar-Kış Sezon Geçişi 2025', 'sezon', '2025-09-15', '2025-10-31', ''],
  ['Efsane Kasım 2025', 'kampanya', '2025-11-01', '2025-11-30', 'Kasım 2025 e-ticaret +%41.5; 11.11 günlük pay %0.79 (yılın zirvesi)'],
  ['Siber Pazartesi 2025', 'kampanya', '2025-12-01', '2025-12-01', 'Günlük pay %0.47'],
  ['Yılbaşı 2026', 'ozel_gun', '2025-12-15', '2025-12-31', 'Aralık 2025 internet kartlı ödeme 760.4 milyar TL'],
  ['Ramazan 2027', 'ozel_gun', '2027-02-08', '2027-03-09', 'Tarih yaklaşık (Diyanet takvimi ile teyit edin)'],
  ['Ramazan Bayramı 2027', 'bayram', '2027-03-10', '2027-03-12', 'Tarih yaklaşık'],
  ['Kurban Bayramı 2027', 'bayram', '2027-05-16', '2027-05-19', 'Tarih yaklaşık'],
  ['İlkbahar-Yaz Sezon Geçişi 2027', 'sezon', '2027-03-15', '2027-04-30', ''],
];

const kaynaklar = [
  ['T.C. Ticaret Bakanlığı - Türkiye\'de E-Ticaretin Görünümü Raporu 2025 (ETBİS)', 'https://ticaret.gov.tr/duyurular/turkiyede-e-ticaretin-gorunumu-raporu-yayinlandi-12-05-2026', 'Hacim, işlem, il payları, sektörler, ödeme yöntemleri, kargo'],
  ['T.C. Ticaret Bakanlığı - Türkiye\'de e-ticaret hacmi 2025\'te 4,6 trilyon liraya ulaştı', 'https://ticaret.gov.tr/haberler/turkiyede-e-ticaret-hacmi-2025te-4-6-trilyon-liraya-ulasti', 'Genel göstergeler'],
  ['BKM 2025 Faaliyet Raporu', 'https://bkm.com.tr/wp-content/uploads/2026/03/BKM-2025-Faaliyet-Raporu-1.pdf', 'Kartlı ödeme, internet ödemeleri, kart türleri'],
  ['BKM Kartmetre Endeksleri', 'https://bkm.com.tr/wp-content/uploads/2025/11/Kartmetre-verileri-indir-Eylul.pdf', 'Aylık kartlı ödeme endeksi'],
  ['BKM Aralık 2025 Bülteni (Dünya Gazetesi)', 'https://www.dunya.com/ekonomi/bkm-acikladi-aralikta-kartli-odemeler-25-trilyon-lirayi-asti-haberi-812030', 'Aralık 2025 internet ödemeleri'],
  ['TÜİK ADNKS 2023 il nüfusları', 'https://en.wikipedia.org/wiki/Provinces_of_Turkey_by_population', 'İl nüfusları'],
  ['T.C. Ticaret Bakanlığı - Faaliyet İllerine Göre İhracat (Ekim 2025)', 'https://ticaret.gov.tr/data/6925557a13b878379085cadf/FAALİYET%20İLLERİNE%20GÖRE%20İHRACAT-%20EKİM%202025%20(1).pdf', 'Üretim potansiyeli göstergesi'],
  ['Trendyol 2025 Sosyoekonomik Etki Raporu (DHA)', 'https://www.dha.com.tr/ekonomi/trendyol-2025-sosyoekonomik-etki-raporu-yayimlandi-2906547', 'Satıcı sayısı, bölgesel satıcı dağılımı'],
  ['Trendyol Gel-Al 81 ilde 10 bin nokta (DHA, Nisan 2026)', 'https://www.dha.com.tr/kurumsal/trendyol-gel-al-noktalarini-81-ilde-10-bin-noktaya-ulastirdigini-duyurdu-2863350', 'Gel-Al ve akıllı dolap sayıları'],
  ['Trendyol 2025 ilk yarı il bazlı satış dağılımı (Karar)', 'https://www.karar.com/ekonomi-haberleri/e-ticaret-patlamasi-hangi-sehirde-en-cok-hangi-urunler-satildi-1978204', 'Bölgesel ürün tercihleri'],
  ['Dünya Gazetesi - Türkiye\'nin e-ticaret haritası', 'https://www.dunya.com/ekonomi/turkiyenin-e-ticaret-haritasi-aciklandi-kadin-ve-erkek-tercihleri-bambaska-haberi-824986', 'Cinsiyet ve kategori tercihleri'],
  ['Türkiye il sınırları GeoJSON (cihadturhan/tr-geojson)', 'https://github.com/cihadturhan/tr-geojson', 'Harita'],
];

module.exports = { bolgeFavori, iller, koordinat, aliciIlPayi, saticiIlPayi, ihracatEkim2025, ihracatEkim2025Diger,
  ihracatEkim2025Toplam, yillikHacim, genelGostergeler, trendyolSaticiBolge, odemeYontemleri, kartTurleri,
  bkmEndeks, bkmReelEndeks, aylikEticaretPayi2025, aralik2025InternetKart, kategoriler, kategoriSezon, kampanyalar, kaynaklar };
