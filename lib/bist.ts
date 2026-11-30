/**
 * Arama için sık işlem gören BİST hisseleri (kod + kısa ad). Liste yalnız öneri içindir;
 * listede olmayan bir kod da yazılabilir, fiyat servisiyle doğrulanır.
 */
export interface BistStock {
  symbol: string;
  name: string;
}

export const BIST_STOCKS: BistStock[] = [
  { symbol: 'AEFES', name: 'Anadolu Efes' },
  { symbol: 'AGHOL', name: 'AG Anadolu Grubu Holding' },
  { symbol: 'AKBNK', name: 'Akbank' },
  { symbol: 'AKSA', name: 'Aksa Akrilik' },
  { symbol: 'AKSEN', name: 'Aksa Enerji' },
  { symbol: 'ALARK', name: 'Alarko Holding' },
  { symbol: 'ALFAS', name: 'Alfa Solar Enerji' },
  { symbol: 'ARCLK', name: 'Arçelik' },
  { symbol: 'ASELS', name: 'Aselsan' },
  { symbol: 'ASTOR', name: 'Astor Enerji' },
  { symbol: 'BERA', name: 'Bera Holding' },
  { symbol: 'BIMAS', name: 'BİM Birleşik Mağazalar' },
  { symbol: 'BRSAN', name: 'Borusan Boru Sanayi' },
  { symbol: 'BRYAT', name: 'Borusan Yatırım' },
  { symbol: 'BTCIM', name: 'Batıçim' },
  { symbol: 'CCOLA', name: 'Coca-Cola İçecek' },
  { symbol: 'CIMSA', name: 'Çimsa' },
  { symbol: 'CWENE', name: 'CW Enerji' },
  { symbol: 'DOAS', name: 'Doğuş Otomotiv' },
  { symbol: 'DOHOL', name: 'Doğan Holding' },
  { symbol: 'ECILC', name: 'EİS Eczacıbaşı İlaç' },
  { symbol: 'EGEEN', name: 'Ege Endüstri' },
  { symbol: 'EKGYO', name: 'Emlak Konut GYO' },
  { symbol: 'ENJSA', name: 'Enerjisa Enerji' },
  { symbol: 'ENKAI', name: 'Enka İnşaat' },
  { symbol: 'EREGL', name: 'Ereğli Demir Çelik' },
  { symbol: 'EUPWR', name: 'Europower Enerji' },
  { symbol: 'FROTO', name: 'Ford Otosan' },
  { symbol: 'GARAN', name: 'Garanti BBVA' },
  { symbol: 'GESAN', name: 'Girişim Elektrik' },
  { symbol: 'GUBRF', name: 'Gübre Fabrikaları' },
  { symbol: 'HALKB', name: 'Halkbank' },
  { symbol: 'HEKTS', name: 'Hektaş' },
  { symbol: 'ISCTR', name: 'İş Bankası (C)' },
  { symbol: 'ISGYO', name: 'İş GYO' },
  { symbol: 'ISMEN', name: 'İş Yatırım Menkul Değerler' },
  { symbol: 'KCHOL', name: 'Koç Holding' },
  { symbol: 'KONTR', name: 'Kontrolmatik Teknoloji' },
  { symbol: 'KRDMD', name: 'Kardemir (D)' },
  { symbol: 'MAVI', name: 'Mavi Giyim' },
  { symbol: 'MGROS', name: 'Migros' },
  { symbol: 'MIATK', name: 'Mia Teknoloji' },
  { symbol: 'ODAS', name: 'Odaş Elektrik' },
  { symbol: 'OTKAR', name: 'Otokar' },
  { symbol: 'OYAKC', name: 'Oyak Çimento' },
  { symbol: 'PETKM', name: 'Petkim' },
  { symbol: 'PGSUS', name: 'Pegasus Hava Taşımacılığı' },
  { symbol: 'REEDR', name: 'Reeder Teknoloji' },
  { symbol: 'SAHOL', name: 'Sabancı Holding' },
  { symbol: 'SASA', name: 'Sasa Polyester' },
  { symbol: 'SISE', name: 'Şişecam' },
  { symbol: 'SKBNK', name: 'Şekerbank' },
  { symbol: 'SMRTG', name: 'Smart Güneş Enerjisi' },
  { symbol: 'SOKM', name: 'Şok Marketler' },
  { symbol: 'TABGD', name: 'TAB Gıda' },
  { symbol: 'TAVHL', name: 'TAV Havalimanları' },
  { symbol: 'TCELL', name: 'Turkcell' },
  { symbol: 'THYAO', name: 'Türk Hava Yolları' },
  { symbol: 'TKFEN', name: 'Tekfen Holding' },
  { symbol: 'TOASO', name: 'Tofaş' },
  { symbol: 'TSKB', name: 'TSKB' },
  { symbol: 'TTKOM', name: 'Türk Telekom' },
  { symbol: 'TTRAK', name: 'Türk Traktör' },
  { symbol: 'TUPRS', name: 'Tüpraş' },
  { symbol: 'TURSG', name: 'Türkiye Sigorta' },
  { symbol: 'ULKER', name: 'Ülker Bisküvi' },
  { symbol: 'VAKBN', name: 'Vakıfbank' },
  { symbol: 'VESBE', name: 'Vestel Beyaz Eşya' },
  { symbol: 'VESTL', name: 'Vestel' },
  { symbol: 'YKBNK', name: 'Yapı Kredi Bankası' },
  { symbol: 'ZOREN', name: 'Zorlu Enerji' },
];

const BY_SYMBOL = new Map(BIST_STOCKS.map((s) => [s.symbol, s]));

/** Listede varsa kısa Türkçe ad. */
export function bistName(symbol: string): string | undefined {
  return BY_SYMBOL.get(symbol)?.name;
}

/** Kod ya da ad ile arama (Türkçe büyük/küçük harf duyarsız). */
export function searchBist(query: string): BistStock[] {
  const q = query.trim().toLocaleLowerCase('tr');
  if (!q) return BIST_STOCKS;
  return BIST_STOCKS.filter(
    (s) => s.symbol.toLocaleLowerCase('tr').includes(q) || s.name.toLocaleLowerCase('tr').includes(q),
  ).sort((a, b) => Number(!a.symbol.toLocaleLowerCase('tr').startsWith(q)) - Number(!b.symbol.toLocaleLowerCase('tr').startsWith(q)));
}
