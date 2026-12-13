// Giyim mağazaları. Kullanıcı istemediklerini Mağazalar > Düzenle'den gizleyebilir.
// "Sadece link" grubundaki siteler otomatik ziyaretleri engelliyor: fiyat takibi yok,
// kombin önerilerinde arama linki olarak çıkar, parçaları gardıroba elle eklenir.
export const STORE_GROUPS = [
  {
    title: "Giyim mağazaları",
    stores: [
      ["Zara", "https://www.zara.com/tr"],
      ["Mavi", "https://www.mavi.com"],
      ["LC Waikiki", "https://www.lcw.com"],
      ["Pull&Bear", "https://www.pullandbear.com/tr"],
      ["Bershka", "https://www.bershka.com/tr"],
      ["Stradivarius", "https://www.stradivarius.com/tr"],
      ["Massimo Dutti", "https://www.massimodutti.com/tr"],
      ["Lacoste", "https://www.lacoste.com.tr"],
      ["U.S. Polo Assn.", "https://www.uspoloassn.com"],
      ["Boyner", "https://www.boyner.com.tr"],
      ["Beymen", "https://www.beymen.com"],
      ["AVVA", "https://www.avva.com.tr"],
      ["Altınyıldız Classics", "https://www.altinyildizclassics.com"],
      ["Kiğılı", "https://www.kigili.com"],
      ["Trendyol", "https://www.trendyol.com"],
    ],
  },
  {
    title: "Ayakkabı ve spor",
    stores: [
      ["FLO", "https://www.flo.com.tr"],
      ["Derimod", "https://www.derimod.com.tr"],
      ["InStreet", "https://www.instreet.com.tr"],
      ["SuperStep", "https://www.superstep.com.tr"],
      ["Sportive", "https://www.sportive.com.tr"],
      ["Ayakkabı Dünyası", "https://www.ayakkabidunyasi.com.tr"],
      ["New Balance", "https://www.newbalance.com.tr"],
      ["Converse", "https://www.converse.com.tr"],
    ],
  },
  {
    title: "Sadece link (fiyat takibi yok)",
    stores: [
      ["H&M", "https://www2.hm.com/tr_tr/index.html"],
      ["Koton", "https://www.koton.com"],
      ["DeFacto", "https://www.defacto.com.tr"],
      ["Tommy Hilfiger", "https://tr.tommy.com"],
      ["Damat Tween", "https://www.damattween.com"],
      ["adidas", "https://www.adidas.com.tr"],
      ["Nike", "https://www.nike.com/tr"],
      ["Puma", "https://tr.puma.com"],
      ["Skechers", "https://www.skechers.com.tr"],
      ["Vans", "https://www.vans.com.tr"],
    ],
  },
];
