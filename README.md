# Finans takip

Döviz, altın, gümüş ve Borsa İstanbul fiyatları, portföy ve gelir gider takibi. Kişisel kullanım içindir.

## Bilgisayarda çalıştırma
Node.js 20 veya üstü gerekir; başka paket kurulmaz.

    npm start

Sonra http://localhost:3000 adresini aç.

## İnternete koyma (telefondan da kullanmak için)
Ücretsiz bir Cloudflare hesabı yeterlidir. Komut tarayıcıda giriş ister, sonunda uygulamanın adresini yazar.

    npm run deploy

Telefonda o adresi açıp "Ana ekrana ekle" de.

## Bilmen gerekenler
- Fiyatlar 30 saniyede bir yenilenir. Döviz ve altın: Truncgil. Borsa ve grafikler: Yahoo Finance (yaklaşık 15 dakika gecikmeli olabilir). İkisi de ücretsizdir, kesinti olabilir.
- Kayıtlar yalnızca o cihazın tarayıcısında durur. Tarayıcı verisini silersen kaybolur; ara sıra yedek indir.
- Kâr, ortalama maliyetle ve alış kuruyla hesaplanır; komisyon ve vergi dahil değildir.
- Testler: `npm test`
