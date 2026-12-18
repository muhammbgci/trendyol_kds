# Trendyol KDS Veritabanı

`database/trendyol_kds.sql` · MySQL 8.0.16+ (MariaDB 10.5+) · `utf8mb4_turkish_ci` · InnoDB

Şema `database/seed/olustur.js` ile üretilir (`npm run sql`). **32 tablo** (9'u ara tablo), **15 görünüm**, **2 tetikleyici**.

## Tasarım kuralları

| Kural | Uygulama |
|---|---|
| Normalizasyon | 3NF. Hacim, kişi başı harcama, paylar ve oranlar tabloda tutulmaz, görünümlerde hesaplanır. Tekrarlanan metinler (rol, kampanya türü, ay adı, karar sorusu) referans tablolarına taşındı. |
| Çoka-çok ilişkiler | Her biri kendi ara tablosunda, bileşik birincil anahtarla: `rol_yetkileri`, `veri_seti_kaynaklari`, `karar_sorusu_veri_setleri`, `odeme_yontemi_paylari`, `il_teslimat_noktalari`, `kategori_sezon`, `bolge_kategori_tercihleri`, `senaryo_parametre_degerleri` |
| Adlandırma | Tablolar çoğul, kolonlar `snake_case`. Yabancı anahtar `<tekil>_id` / `<tekil>_kodu`. Kısıtlar `pk_`, `fk_`, `uq_`, `ix_`, `ck_`, tetikleyiciler `trg_`, görünümler `v_` önekiyle |
| Bütünlük | Tüm ilişkiler adlandırılmış FOREIGN KEY. Silme kuralları bilinçli seçildi: ara tablolar `CASCADE`, iş kayıtları `RESTRICT` (ör. senaryosu olan yönetici silinemez, `aktif = 0` yapılır), giriş kaydı `SET NULL` |
| Doğrulama | CHECK kısıtları (plaka 1-81, ay 1-12, pay 0-100, `bitis >= baslangic`, `min <= varsayilan <= max`) ve senaryo parametresini denetleyen tetikleyiciler |
| Şeffaflık | `veri_turu` ENUM('resmi','tahmin') kolonları, `veri_setleri` → `kaynaklar` eşlemesi |
| Güvenlik | bcrypt şifre (`CHAR(60)`), rol-yetki modeli, `giris_kayitlari` denetim izi |

## ER diyagramı

```mermaid
erDiagram
  roller ||--o{ rol_yetkileri : ""
  yetkiler ||--o{ rol_yetkileri : ""
  roller ||--o{ yoneticiler : ""
  yoneticiler ||--o{ giris_kayitlari : ""
  yoneticiler ||--o{ senaryolar : "olusturan"

  bolgeler ||--o{ iller : ""
  iller ||--o{ il_eticaret : ""
  yillik_eticaret ||--o{ il_eticaret : "yil"
  iller ||--o{ il_lojistik : ""
  iller ||--o{ il_satici_uretim : ""
  iller ||--o{ il_teslimat_noktalari : ""
  teslimat_nokta_turleri ||--o{ il_teslimat_noktalari : ""

  bolgeler ||--o{ bolge_kategori_tercihleri : ""
  kategoriler ||--o{ bolge_kategori_tercihleri : ""
  kategoriler ||--o{ kategori_sezon : ""
  aylar ||--o{ kategori_sezon : ""
  aylar ||--o{ aylik_talep_endeksi : ""

  odeme_yontemleri ||--o{ odeme_yontemi_paylari : ""
  yillik_eticaret ||--o{ odeme_yontemi_paylari : "yil"
  kampanya_turleri ||--o{ kampanya_donemleri : ""

  karar_sorulari ||--o{ senaryo_parametreleri : ""
  karar_sorulari ||--o{ model_varsayimlari : ""
  karar_sorulari ||--o{ senaryolar : ""
  piyasa_senaryolari ||--o{ senaryolar : ""
  senaryolar ||--o{ senaryo_parametre_degerleri : ""
  senaryo_parametreleri ||--o{ senaryo_parametre_degerleri : ""

  karar_sorulari ||--o{ karar_sorusu_veri_setleri : ""
  veri_setleri ||--o{ karar_sorusu_veri_setleri : ""
  veri_setleri ||--o{ veri_seti_kaynaklari : ""
  kaynaklar ||--o{ veri_seti_kaynaklari : ""
```

## Tablolar

### A. Kullanıcı ve yetki
| Tablo | Anahtar | Açıklama |
|---|---|---|
| `roller` | `id`, uq `kod` | direktor, analist |
| `yetkiler` | `id`, uq `kod` | panel_goruntule, senaryo_kaydet, senaryo_sil_kendi, senaryo_sil_tumu |
| `rol_yetkileri` * | (`rol_id`, `yetki_id`) | Hangi rol hangi yetkiye sahip |
| `yoneticiler` | `id`, uq `kullanici_adi`, fk `rol_id` | bcrypt şifre, `aktif`, oluşturma/güncelleme zamanı |
| `giris_kayitlari` | `id`, fk `yonetici_id` (SET NULL) | Her giriş denemesi: başarılı mı, IP, zaman |

### B. Referans
| Tablo | Anahtar | Açıklama |
|---|---|---|
| `aylar` | `no` (1-12) | Ay adı, kısa ad, çeyrek |
| `bolgeler` | `id`, uq `ad` | 7 coğrafi bölge |
| `iller` | `plaka` (1-81), fk `bolge_id` | Nüfus (TÜİK 2023), büyükşehir, enlem/boylam |
| `karar_sorulari` | `kod` | ORTAK, S1-S5: başlık, soru metni, paneldeki ekran |
| `kaynaklar` | `id`, uq `kod` | 13 veri kaynağı ve URL |
| `veri_setleri` | `id`, uq `kod` | Veri sözlüğü: hangi tablo ne içerir |
| `veri_seti_kaynaklari` * | (`veri_seti_id`, `kaynak_id`) | Veri seti hangi kaynaklardan beslenir |
| `karar_sorusu_veri_setleri` * | (`soru_kodu`, `veri_seti_id`) | Karar sorusu hangi veri setleriyle desteklenir |

### C. Pazar ve talep
| Tablo | Anahtar | Açıklama |
|---|---|---|
| `yillik_eticaret` | `yil` | 2019-2025 hacim ve resmi büyüme |
| `aylik_talep_endeksi` | (`yil`, `ay`) | BKM reel kartlı ödeme endeksi, e-ticaretin aylık ticaret payı |
| `odeme_yontemleri` | `id`, uq `kod` | Kart, havale/EFT, kapıda, diğer |
| `odeme_yontemi_paylari` * | (`odeme_yontemi_id`, `yil`) | Yıllara göre pay (yeni yıl satır olarak eklenir) |
| `kampanya_turleri` | `kod` | kampanya, bayram, ozel_gun, sezon |
| `kampanya_donemleri` | `id`, uq `ad`, fk `tur_kodu` | Başlangıç / bitiş tarihi |

### D. İl göstergeleri
| Tablo | Anahtar | Açıklama |
|---|---|---|
| `il_eticaret` | (`plaka`, `yil`) | Pazar payı (`veri_turu`), büyüme. Hacim = pay × yıllık hacim |
| `il_lojistik` | (`plaka`, `yil`) | Teslim süresi, kargo maliyet endeksi, İstanbul'a mesafe |
| `teslimat_nokta_turleri` | `id`, uq `kod` | Gel-Al noktası, akıllı dolap |
| `il_teslimat_noktalari` * | (`plaka`, `nokta_turu_id`) | İldeki nokta sayısı |
| `il_satici_uretim` | (`plaka`, `yil`) | Satıcı sayısı, ihracat (`ihracat_veri_turu`) |

### E. Kategori
| Tablo | Anahtar | Açıklama |
|---|---|---|
| `kategoriler` | `id`, uq `ad` | Hacim, iade, komisyon, büyüme, e-ticaret payı; hacim ve iade için ayrı `veri_turu` |
| `kategori_sezon` * | (`kategori_id`, `ay`) | Aylık sezon katsayısı |
| `bolge_kategori_tercihleri` * | (`bolge_id`, `kategori_id`) | Bölgede en çok satan ürün |

### F. Senaryo (What-if analizi, 6 / 12 ay)
| Tablo | Anahtar | Açıklama |
|---|---|---|
| `piyasa_senaryolari` | `kod` | Kötümser / Baz / İyimser varsayımları |
| `senaryo_parametreleri` | `id`, uq (`soru_kodu`, `anahtar`) | Kaydırıcı tanımı: birim, aralık, adım, varsayılan |
| `model_varsayimlari` | `id`, uq (`soru_kodu`, `anahtar`) | Model sabitleri |
| `senaryolar` | `id`, fk `soru_kodu`, `piyasa_kodu`, `olusturan_id` | Kaydedilen senaryonun başlığı |
| `senaryo_parametre_degerleri` * | (`senaryo_id`, `parametre_id`) | Senaryonun her kaydırıcıdaki değeri (eski JSON kolonu yerine) |

Tetikleyiciler `trg_spd_denetle_ekle` ve `trg_spd_denetle_guncelle`, değerin parametrenin aralığında olduğunu ve parametrenin senaryonun sorusuna (veya ORTAK) ait olduğunu denetler.

## Görünümler

| Görünüm | Kullanan | İçerik |
|---|---|---|
| `v_il_ozet` | API: tüm il ekranları, harita | İl karnesi (en güncel yıl) |
| `v_bolge_ozet` | API: Genel Bakış | Bölge toplamları, hacim ağırlıklı büyüme ve teslim |
| `v_sehir_grubu_ozet` | Rapor (S1) | Büyükşehir (3 il) / Anadolu (78 il) |
| `v_aylik_talep` | Rapor (S2) | Aylık endeks ve yıl ortalamasına oranı |
| `v_odeme_yontemleri` | API: S2 | En güncel yılın ödeme payları |
| `v_kampanya_takvimi` | Rapor (S2) | Süre, ay, o ay sezonu en güçlü kategori |
| `v_lojistik_il` | Rapor (S3) | Türkiye ortalamasından teslim farkı, Gel-Al yoğunluğu |
| `v_satici_uretim` | Rapor (S4) | Üretim payı / satıcı payı |
| `v_kategori_matris` | API: S5 | Net katkı, hacim payı |
| `v_kategori_sezon` | Rapor (S5) | Kategori × ay |
| `v_senaryolar` | API: senaryolar | Parametreler ara tablodan JSON nesnesine birleştirilir |
| `v_senaryo_parametre_degerleri` | Rapor | Kaydırıcı değerinin varsayılandan farkı |
| `v_yoneticiler` | Rapor | Rol, yetkiler, son giriş, hatalı deneme, senaryo sayısı |
| `v_veri_kaynak_haritasi` | Rapor | Karar sorusu → tablo → kaynak |
| `v_veri_turu_ozet` | Rapor | Göstergelerde resmi / tahmin kayıt sayısı |

## Örnek sorgular

```sql
-- Büyükşehirler ile Anadolu'nun karşılaştırması (S1)
SELECT * FROM v_sehir_grubu_ozet;

-- Teslim süresi Türkiye ortalamasını en çok aşan 10 il (S3)
SELECT ad, bolge, ort_teslim_saat, teslim_farki, gelal_100bin FROM v_lojistik_il ORDER BY teslim_farki DESC LIMIT 10;

-- Üretimine göre platformda en az temsil edilen iller (S4)
SELECT ad, uretim_payi, satici_payi, oran FROM v_satici_uretim WHERE uretim_payi >= 0.5 ORDER BY oran DESC;

-- Kasım ayında sezonu en güçlü kategoriler (S5)
SELECT kategori, katsayi FROM v_kategori_sezon WHERE ay = 11 ORDER BY katsayi DESC;

-- S1 sorusunu hangi veriler ve kaynaklar destekliyor?
SELECT veri_seti_adi, tablo_adi, kaynak FROM v_veri_kaynak_haritasi WHERE soru = 'S1';
```
