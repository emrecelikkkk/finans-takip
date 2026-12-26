# Finans takip

**Uygulamayı aç: https://emrecelikkkk.github.io/finans-takip/**

Döviz, altın, gümüş ve Borsa İstanbul fiyatları, portföy ve gelir gider takibi. Kişisel kullanım içindir. Telefonda adresi açıp "Ana ekrana ekle" diyebilirsin.

## Fiyatlar nereden geliyor
- **Döviz ve altın:** Truncgil'den doğrudan, 30 saniyede bir.
- **Borsa ve grafikler:** Yahoo Finance'tan. `.github/workflows/veri.yml` görevi seans boyunca yaklaşık 15 dakikada bir toplayıp `veri` dalına yazar. GitHub görevleri geciktirebilir.
- **Listede olmayan hisse:** Kodunu `stocks.json` dosyasına ekle; görev birkaç dakika içinde verisini getirir.
- GitHub, depoda 60 gün hareket olmazsa zamanlanmış görevi durdurabilir. Actions sekmesinden "Fiyat verisi" görevini yeniden etkinleştir.

## Kayıtların
Portföy ve gelir gider kayıtları yalnızca o cihazın tarayıcısında durur, GitHub'a gitmez. Tarayıcı verisini silersen kaybolur; ara sıra yedek indir. Kâr, ortalama maliyetle ve alış kuruyla hesaplanır; komisyon ve vergi dahil değildir.

## Bilgisayarda çalıştırma (isteğe bağlı)
Node.js 20 veya üstüyle `npm start`, sonra http://localhost:3000. Testler: `npm test`.
