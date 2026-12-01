import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AmountInput } from '@/components/AmountInput';
import { showDialog } from '@/components/Dialog';
import { Icon, type IconName } from '@/components/Icon';
import { toast } from '@/components/Toast';
import { AppText, Button, Card, Chip, Divider, IconButton, tap } from '@/components/ui';
import { bistName, searchBist, type BistStock } from '@/lib/bist';
import { amountToInput, formatPct, formatSignedTL, formatTL, parseAmount } from '@/lib/format';
import { fetchQuote, MarketError, normalizeSymbol } from '@/lib/market';
import { investCash, positions } from '@/lib/portfolio';
import type { Trade } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { radius, space, type as typeScale, useTheme } from '@/theme';

type TradeSide = Trade['side'];

interface FetchResult {
  symbol: string;
  attempt: number;
  status: 'done' | 'error';
  error: string | null;
}

const SELL_RATIOS: { label: string; ratio: number }[] = [
  { label: '%25', ratio: 0.25 },
  { label: '%50', ratio: 0.5 },
  { label: 'Tümü', ratio: 1 },
];

const DISCLAIMER =
  "Bu bölüm yalnızca takip içindir; gerçek alım satım ya da para transferi yapılmaz. Fiyatlar Yahoo Finance'ten (erişilemezse TradingView ve İş Yatırım'dan) alınır ve ~15 dk gecikmelidir.";

function formatBalance(value: number): string {
  if (value < -0.005) return `−${formatTL(Math.abs(value))}`;
  return formatTL(Math.max(0, value));
}

function ListSeparator() {
  return <Divider inset={space.lg} />;
}

export default function TradeScreen() {
  const { c } = useTheme();
  const params = useLocalSearchParams<{ symbol?: string; side?: string }>();
  const initialSymbol = params.symbol ? normalizeSymbol(params.symbol) : '';
  const initialSide: TradeSide = params.side === 'sell' ? 'sell' : 'buy';

  const transfers = useStore((s) => s.transfers);
  const trades = useStore((s) => s.trades);
  const quotes = useStore((s) => s.quotes);
  const addTrade = useStore((s) => s.addTrade);
  const upsertQuotes = useStore((s) => s.upsertQuotes);

  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(initialSymbol || null);
  const [side, setSide] = useState<TradeSide>(initialSide);

  // Adım A (arama) durumu
  const [query, setQuery] = useState('');
  const [validating, setValidating] = useState(false);

  // Adım B (emir formu) durumu
  // Lot ve Tutar birbirine bağlı: kullanıcının en son yazdığı alan esas alınır, diğeri ondan hesaplanır.
  const [inputMode, setInputMode] = useState<'lots' | 'amount'>('lots');
  const [lotsText, setLotsText] = useState('1');
  const [amountText, setAmountText] = useState('');
  const [fetchAttempt, setFetchAttempt] = useState(0);
  const [fetchState, setFetchState] = useState<FetchResult | null>(null);

  const prefetchedRef = useRef<{ symbol: string; attempt: number } | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Adım B'ye girildiğinde ya da "Tekrar dene"ye basıldığında fiyatı çek.
  useEffect(() => {
    if (!selectedSymbol) return;
    if (
      prefetchedRef.current &&
      prefetchedRef.current.symbol === selectedSymbol &&
      prefetchedRef.current.attempt === fetchAttempt
    ) {
      prefetchedRef.current = null;
      return;
    }

    let cancelled = false;
    const sym = selectedSymbol;
    const attempt = fetchAttempt;

    fetchQuote(sym)
      .then((q) => {
        if (cancelled) return;
        upsertQuotes([q]);
        setFetchState({ symbol: sym, attempt, status: 'done', error: null });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof MarketError && e.code === 'not_found') {
          showDialog('Hisse bulunamadı', e.message);
          setSelectedSymbol(null);
          setSide('buy');
          setFetchState(null);
          return;
        }
        const message = e instanceof Error ? e.message : 'Fiyat alınamadı.';
        setFetchState({ symbol: sym, attempt, status: 'error', error: message });
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSymbol, fetchAttempt, upsertQuotes]);

  const cash = useMemo(() => investCash(transfers, trades), [transfers, trades]);
  const positionMap = useMemo(() => positions(trades), [trades]);
  const filteredStocks = useMemo(() => searchBist(query), [query]);

  const normalizedQuery = normalizeSymbol(query);
  const showCustomRow =
    normalizedQuery.length >= 3 &&
    normalizedQuery.length <= 6 &&
    !filteredStocks.some((s) => s.symbol === normalizedQuery);

  function selectStock(symbol: string) {
    tap();
    prefetchedRef.current = null;
    setInputMode('lots');
    setLotsText('1');
    setAmountText('');
    setFetchState(null);
    setSide('buy');
    setSelectedSymbol(symbol);
  }

  async function validateAndSelect(symbol: string) {
    if (validating) return;
    tap();
    setValidating(true);
    try {
      const q = await fetchQuote(symbol);
      if (!mountedRef.current) return;
      upsertQuotes([q]);
      prefetchedRef.current = { symbol: q.symbol, attempt: fetchAttempt };
      setInputMode('lots');
      setLotsText('1');
      setAmountText('');
      setFetchState({ symbol: q.symbol, attempt: fetchAttempt, status: 'done', error: null });
      setSide('buy');
      setSelectedSymbol(q.symbol);
    } catch (e: unknown) {
      if (!mountedRef.current) return;
      const title = e instanceof MarketError && e.code === 'not_found' ? 'Hisse bulunamadı' : 'Fiyat alınamadı';
      const message = e instanceof Error ? e.message : 'Fiyat alınamadı.';
      showDialog(title, message);
    } finally {
      if (mountedRef.current) setValidating(false);
    }
  }

  function backToSearch() {
    prefetchedRef.current = null;
    setFetchState(null);
    setSide('buy');
    setSelectedSymbol(null);
  }

  // ------------------------------------------------------------------ Adım A: Hisse seç
  if (!selectedSymbol) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.topBar}>
            <IconButton icon="close" tone="plain" accessibilityLabel="Kapat" onPress={() => router.back()} />
            <AppText variant="headline">Hisse seç</AppText>
            <View style={{ width: 40 }} />
          </View>

          {/* Arama kutusu */}
          <View style={styles.searchWrap}>
            <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Icon name="search" size={18} color={c.textTertiary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                autoFocus
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder="Hisse kodu veya adı (ör. THYAO)"
                placeholderTextColor={c.textTertiary}
                selectionColor={c.accent}
                returnKeyType="search"
                style={[styles.searchInput, { color: c.text }]}
              />
              {query.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Aramayı temizle"
                  hitSlop={14}
                  onPress={() => setQuery('')}
                  style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
                  <Icon name="close" size={16} color={c.textTertiary} />
                </Pressable>
              ) : null}
            </View>
          </View>

          <FlatList<BistStock>
            data={filteredStocks}
            keyExtractor={(item) => item.symbol}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={ListSeparator}
            ListHeaderComponent={
              showCustomRow ? (
                <View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={validating}
                    onPress={() => validateAndSelect(normalizedQuery)}
                    style={({ pressed }) => [
                      styles.stockRow,
                      { opacity: validating ? 0.6 : pressed ? 0.7 : 1 },
                    ]}>
                    <View style={[styles.customBadge, { backgroundColor: c.accentSoft }]}>
                      <Icon name="stock" size={16} color={c.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodyMedium">{`“${normalizedQuery}” kodunu kullan`}</AppText>
                      <AppText variant="caption" tone="secondary">
                        {validating ? 'Doğrulanıyor…' : 'BİST fiyat servisiyle doğrula'}
                      </AppText>
                    </View>
                    <Icon name="chevronRight" size={16} color={c.textTertiary} />
                  </Pressable>
                  {filteredStocks.length > 0 ? <Divider inset={space.lg} /> : null}
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              !showCustomRow ? (
                <View style={styles.emptySearch}>
                  <AppText variant="body" tone="secondary" style={{ textAlign: 'center' }}>
                    Eşleşen hisse bulunamadı. 3–6 harfli BİST kodunu yazabilirsin.
                  </AppText>
                </View>
              ) : undefined
            }
            ListFooterComponent={
              <View style={[styles.disclaimer, styles.listDisclaimer]}>
                <Icon name="info" size={15} color={c.textTertiary} style={{ marginTop: 1 }} />
                <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>
                  {DISCLAIMER}
                </AppText>
              </View>
            }
            renderItem={({ item }) => {
              const q = quotes[item.symbol];
              const pct = q && q.prevClose > 0 ? (q.price - q.prevClose) / q.prevClose : null;
              const pctColor =
                pct === null ? c.textSecondary : pct > 0 ? c.positive : pct < 0 ? c.negative : c.textSecondary;
              return (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => selectStock(item.symbol)}
                  style={({ pressed }) => [styles.stockRow, { opacity: pressed ? 0.7 : 1 }]}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyMedium">{item.symbol}</AppText>
                    <AppText variant="caption" tone="secondary" numberOfLines={1}>
                      {item.name}
                    </AppText>
                  </View>
                  {q ? (
                    <View style={styles.stockQuoteCol}>
                      <AppText variant="bodyMedium" numeric>
                        {formatTL(q.price)}
                      </AppText>
                      {pct !== null ? (
                        <AppText variant="caption" numeric color={pctColor}>
                          {formatPct(pct, { sign: true })}
                        </AppText>
                      ) : null}
                    </View>
                  ) : (
                    <Icon name="chevronRight" size={16} color={c.textTertiary} />
                  )}
                </Pressable>
              );
            }}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ------------------------------------------------------------------ Adım B: Emir formu
  const quote = quotes[selectedSymbol];
  const stockName = bistName(selectedSymbol) ?? quote?.name ?? selectedSymbol;
  const pos = positionMap.get(selectedSymbol);
  const held = pos?.lots ?? 0;
  const avgCost = pos?.avgCost ?? 0;

  const currentFetch =
    fetchState !== null && fetchState.symbol === selectedSymbol && fetchState.attempt === fetchAttempt
      ? fetchState
      : null;
  const quoteLoading = currentFetch === null;
  const quoteError = currentFetch?.status === 'error' ? currentFetch.error : null;

  const dayPct = quote && quote.prevClose > 0 ? (quote.price - quote.prevClose) / quote.prevClose : null;
  const dayColor =
    dayPct === null ? c.textSecondary : dayPct > 0 ? c.positive : dayPct < 0 ? c.negative : c.textSecondary;

  // Pay fiyatı her zaman güncel piyasa fiyatıdır; kullanıcı değiştiremez.
  const price = quote && quote.price > 0 ? quote.price : null;
  const amountValue = parseAmount(amountText);
  const lots =
    inputMode === 'lots'
      ? lotsText.length > 0
        ? Number.parseInt(lotsText, 10)
        : 0
      : price !== null && amountValue !== null
        ? Math.floor((amountValue + 1e-9) / price)
        : 0;
  const validLots = Number.isInteger(lots) && lots >= 1;
  const total = validLots && price !== null ? Math.round(lots * price * 100) / 100 : null;
  // Tutar modunda lotlara bölünemeyen artan kısım
  const leftover =
    inputMode === 'amount' && amountValue !== null && total !== null ? Math.round((amountValue - total) * 100) / 100 : 0;
  const lotsDisplay = inputMode === 'lots' ? lotsText : lots > 0 ? String(lots) : '';
  const amountDisplay = inputMode === 'amount' ? amountText : total !== null ? amountToInput(total) : '';

  const isBuy = side === 'buy';
  const noCashForBuy = isBuy && cash <= 0;
  const maxBuyLots = price !== null && price > 0 ? Math.floor((Math.max(0, cash) + 1e-9) / price) : 0;
  const cashAfter = total !== null ? Math.round((cash - total) * 100) / 100 : cash;
  const buyExceedsCash = isBuy && total !== null && total > cash + 0.005;
  const sellExceedsHeld = !isBuy && lots > held;

  const estPL =
    !isBuy && validLots && price !== null && pos && pos.lots > 0
      ? Math.round((price - avgCost) * lots * 100) / 100
      : null;
  const plColor =
    estPL === null ? c.textSecondary : estPL > 0.005 ? c.positive : estPL < -0.005 ? c.negative : c.textSecondary;

  const canSubmit = validLots && price !== null && !buyExceedsCash && !sellExceedsHeld;

  function changeSide(next: TradeSide) {
    if (next === 'sell' && held <= 0) return;
    setSide(next);
    if (next === 'sell' && held > 0 && (lots > held || lots < 1)) {
      setInputMode('lots');
      setLotsText(String(Math.min(Math.max(1, lots), held)));
    }
  }

  function handleLotsChange(text: string) {
    const digits = text.replace(/\D/g, '');
    setInputMode('lots');
    setLotsText(digits.replace(/^0+(?=\d)/, '').slice(0, 9));
  }

  function handleAmountChange(text: string) {
    setInputMode('amount');
    setAmountText(text);
  }

  /** Alımda nakdin belli bir oranını tutar olarak doldurur. */
  function fillCashRatio(ratio: number) {
    setInputMode('amount');
    setAmountText(amountToInput(Math.floor(Math.max(0, cash) * ratio * 100) / 100));
  }

  function stepLots(delta: number) {
    const next = Math.max(1, (Number.isFinite(lots) ? lots : 0) + delta);
    setInputMode('lots');
    if (!isBuy && held > 0) {
      setLotsText(String(Math.min(held, next)));
    } else {
      setLotsText(String(next));
    }
  }

  function retryQuote() {
    tap();
    setFetchAttempt((n) => n + 1);
  }

  function submitOrder() {
    if (!selectedSymbol || !validLots || price === null) return;
    const res = addTrade({ symbol: selectedSymbol, side, lots, price });
    if (!res.ok) {
      showDialog('İşlem kaydedilemedi', res.error);
      return;
    }
    const orderTotal = Math.round(res.value.lots * res.value.price * 100) / 100;
    toast.show({
      tone: isBuy ? 'income' : 'positive',
      title: `${res.value.lots} lot ${res.value.symbol} ${isBuy ? 'alındı' : 'satıldı'}`,
      message: `Tutar ${formatTL(orderTotal)}`,
    });
    router.back();
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Üst çubuk */}
        <View style={styles.topBar}>
          <IconButton icon="close" tone="plain" accessibilityLabel="Kapat" onPress={() => router.back()} />
          <AppText variant="headline">{`${selectedSymbol} ${isBuy ? 'al' : 'sat'}`}</AppText>
          {!initialSymbol ? (
            <IconButton icon="search" tone="plain" accessibilityLabel="Başka hisse seç" onPress={backToSearch} />
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <SideToggle value={side} sellDisabled={held <= 0} onChange={changeSide} />

          {/* Yatırım hesabında nakit yoksa uyarı kartı */}
          {noCashForBuy ? (
            <Card style={{ gap: space.md }}>
              <View style={styles.infoRow}>
                <View style={[styles.infoIcon, { backgroundColor: c.surfaceAlt }]}>
                  <Icon name="cash" size={18} color={c.textSecondary} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyMedium">Yatırım hesabında nakit yok</AppText>
                  <AppText variant="caption" tone="secondary">
                    Alım kaydı eklemek için önce ana bakiyenden para aktar.
                  </AppText>
                </View>
              </View>
              <Button
                label="Para yatır"
                variant="positive"
                icon="deposit"
                size="md"
                onPress={() => router.replace('/invest/transfer?direction=in')}
              />
            </Card>
          ) : null}

          {/* Fiyat kartı */}
          <Card style={{ gap: space.sm }}>
            <View style={styles.quoteTop}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="bodyMedium" numberOfLines={1}>
                  {stockName}
                </AppText>
                <AppText variant="caption" tone="tertiary">
                  {selectedSymbol} · BİST
                </AppText>
              </View>
              <View style={styles.quotePriceCol}>
                <AppText variant="title2" numeric>
                  {quote ? formatTL(quote.price) : '—'}
                </AppText>
                {dayPct !== null ? (
                  <AppText variant="callout" color={dayColor} numeric>
                    {formatPct(dayPct, { sign: true })}
                  </AppText>
                ) : null}
              </View>
            </View>

            {quoteLoading ? (
              <AppText variant="caption" tone="secondary">
                Fiyat alınıyor…
              </AppText>
            ) : quoteError ? (
              <View style={styles.errorRow}>
                <AppText variant="caption" tone="negative" style={{ flex: 1 }}>
                  {quoteError}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={14}
                  onPress={retryQuote}
                  style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
                  <AppText variant="caption" color={c.accent}>
                    Tekrar dene
                  </AppText>
                </Pressable>
              </View>
            ) : null}

            <AppText variant="caption" tone="tertiary">
              Fiyatlar gecikmeli olabilir
            </AppText>
          </Card>

          {/* Lot ve fiyat alanları */}
          <Card padded={false}>
            {/* Lot satırı */}
            <View style={styles.fieldBlock}>
              <View style={styles.fieldRow}>
                <AppText variant="bodyMedium" style={{ flex: 1 }}>
                  Lot
                </AppText>
                <View style={styles.stepper}>
                  <IconButton
                    icon="sell"
                    size={40}
                    tone="surface"
                    accessibilityLabel="Lot azalt"
                    disabled={lots <= 1}
                    onPress={() => stepLots(-1)}
                  />
                  <TextInput
                    value={lotsDisplay}
                    onChangeText={handleLotsChange}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    placeholder="0"
                    placeholderTextColor={c.textTertiary}
                    selectionColor={c.accent}
                    style={[styles.lotsInput, { color: c.text }]}
                  />
                  <IconButton
                    icon="buy"
                    size={40}
                    tone="surface"
                    accessibilityLabel="Lot artır"
                    disabled={!isBuy && (held <= 0 || lots >= held)}
                    onPress={() => stepLots(1)}
                  />
                </View>
              </View>

              {isBuy ? (
                <View style={{ gap: space.sm }}>
                  <AppText variant="caption" tone="secondary" numeric>
                    {price !== null
                      ? `Nakit ${formatTL(Math.max(0, cash))} · en fazla ${maxBuyLots} lot alabilirsin`
                      : `Yatırım nakdi: ${formatTL(Math.max(0, cash))}`}
                  </AppText>
                  {price !== null && cash > 0 ? (
                    <View style={styles.chipRow}>
                      {SELL_RATIOS.map(({ label, ratio }) => (
                        <Chip
                          key={label}
                          label={label}
                          active={
                            inputMode === 'amount' &&
                            amountValue === Math.floor(Math.max(0, cash) * ratio * 100) / 100
                          }
                          color={c.accent}
                          onPress={() => fillCashRatio(ratio)}
                        />
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={{ gap: space.sm }}>
                  <AppText variant="caption" tone={sellExceedsHeld ? 'negative' : 'secondary'} numeric>
                    {`Elindeki: ${held} lot`}
                  </AppText>
                  {held > 0 ? (
                    <View style={styles.chipRow}>
                      {SELL_RATIOS.map(({ label, ratio }) => {
                        const qty = Math.max(1, Math.floor(held * ratio));
                        const active = ratio === 1 ? lots === held : lots === qty && qty !== held;
                        return (
                          <Chip
                            key={label}
                            label={label}
                            active={active}
                            color={c.accent}
                            onPress={() => {
                              setInputMode('lots');
                              setLotsText(String(qty));
                            }}
                          />
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              )}
            </View>

            <Divider />

            {/* Tutar satırı: yazılan tutara göre lot hesaplanır */}
            <View style={styles.fieldBlock}>
              <View style={styles.fieldRow}>
                <AppText variant="bodyMedium">Tutar (₺)</AppText>
                <AmountInput
                  value={amountDisplay}
                  onChangeValue={handleAmountChange}
                  placeholder="0,00"
                  placeholderTextColor={c.textTertiary}
                  selectionColor={c.accent}
                  editable={price !== null}
                  style={[styles.priceInput, { color: c.text }]}
                />
              </View>
              {inputMode === 'amount' && amountValue !== null && price !== null ? (
                <AppText variant="caption" tone={lots < 1 ? 'negative' : 'tertiary'} numeric>
                  {lots < 1
                    ? `Bu tutar 1 lot için yetmiyor (1 lot ${formatTL(price)})`
                    : `${lots} lot × ${formatTL(price)} = ${formatTL(total ?? 0)}${
                        leftover > 0.005 ? ` · ${formatTL(leftover)} artar, kullanılmaz` : ''
                      }`}
                </AppText>
              ) : (
                <AppText variant="caption" tone="tertiary">
                  Tutar yazarsan lot sayısı otomatik hesaplanır.
                </AppText>
              )}
            </View>

            <Divider />

            {/* Pay fiyatı: güncel piyasa fiyatı, değiştirilemez */}
            <View style={[styles.fieldBlock, styles.fieldRow]}>
              <View style={{ flex: 1 }}>
                <AppText variant="bodyMedium">Pay fiyatı</AppText>
                <AppText variant="caption" tone="tertiary">
                  Güncel piyasa fiyatı · gecikmeli olabilir
                </AppText>
              </View>
              <AppText variant="headline" numeric>
                {price !== null ? formatTL(price) : quoteLoading ? 'Alınıyor…' : '—'}
              </AppText>
            </View>
          </Card>

          {/* Özet satırları */}
          <Card padded={false}>
            <View style={styles.summaryRow}>
              <AppText variant="body" tone="secondary">
                Tutar
              </AppText>
              <AppText variant="headline" numeric>
                {total !== null ? formatTL(total) : '—'}
              </AppText>
            </View>
            <Divider inset={space.lg} />
            {isBuy ? (
              <View style={styles.summaryRow}>
                <AppText variant="body" tone="secondary">
                  İşlem sonrası nakit
                </AppText>
                <AppText variant="headline" numeric color={cashAfter < -0.005 ? c.negative : c.text}>
                  {formatBalance(cashAfter)}
                </AppText>
              </View>
            ) : (
              <>
                <View style={styles.summaryRow}>
                  <AppText variant="body" tone="secondary">
                    Tahmini kâr/zarar
                  </AppText>
                  <AppText variant="headline" numeric color={plColor}>
                    {estPL !== null ? formatSignedTL(estPL) : '—'}
                  </AppText>
                </View>
                {pos && pos.lots > 0 ? (
                  <>
                    <Divider inset={space.lg} />
                    <View style={styles.summaryRow}>
                      <AppText variant="caption" tone="tertiary">
                        Ortalama maliyet
                      </AppText>
                      <AppText variant="caption" tone="secondary" numeric>
                        {formatTL(avgCost)}
                      </AppText>
                    </View>
                  </>
                ) : null}
              </>
            )}
          </Card>

          {buyExceedsCash ? (
            <AppText variant="caption" tone="negative" style={{ paddingHorizontal: space.xs }}>
              Yatırım hesabındaki nakit bu işlem için yetersiz.
            </AppText>
          ) : null}

          {/* Bilgilendirme */}
          <View style={styles.disclaimer}>
            <Icon name="info" size={15} color={c.textTertiary} style={{ marginTop: 1 }} />
            <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>
              {DISCLAIMER}
            </AppText>
          </View>
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: c.border, backgroundColor: c.bg }]}>
          <Button
            label={isBuy ? 'Alış emrini kaydet' : 'Satış emrini kaydet'}
            variant={isBuy ? 'positive' : 'primary'}
            disabled={!canSubmit}
            onPress={submitOrder}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function SideToggle({
  value,
  sellDisabled,
  onChange,
}: {
  value: TradeSide;
  sellDisabled: boolean;
  onChange: (next: TradeSide) => void;
}) {
  const { c } = useTheme();
  const options: { value: TradeSide; label: string; icon: IconName; activeColor: string; disabled: boolean }[] = [
    { value: 'buy', label: 'Al', icon: 'buy', activeColor: c.positive, disabled: false },
    { value: 'sell', label: 'Sat', icon: 'sell', activeColor: c.negative, disabled: sellDisabled },
  ];

  return (
    <View style={[styles.segment, { backgroundColor: c.surfaceAlt }]}>
      {options.map((o) => {
        const active = o.value === value;
        const fg = active ? o.activeColor : c.textSecondary;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active, disabled: o.disabled }}
            disabled={o.disabled}
            onPress={() => {
              if (!active) tap();
              onChange(o.value);
            }}
            style={({ pressed }) => [
              styles.segmentItem,
              active && { backgroundColor: c.surfaceRaised, borderColor: c.border },
              { opacity: o.disabled ? 0.38 : pressed ? 0.7 : 1 },
            ]}>
            <Icon name={o.icon} size={15} color={fg} />
            <AppText variant="callout" color={fg} numberOfLines={1}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  searchWrap: {
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.md,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    ...typeScale.body,
    paddingVertical: 12,
  },
  listContent: {
    paddingBottom: space.xxl,
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 56,
  },
  customBadge: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockQuoteCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  emptySearch: {
    paddingHorizontal: space.xl,
    paddingVertical: space.xxl,
  },
  listDisclaimer: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
  },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  segment: { flexDirection: 'row', borderRadius: radius.md, padding: 3 },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    paddingVertical: 9,
    borderRadius: radius.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  infoIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quoteTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.md,
  },
  quotePriceCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  fieldBlock: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.sm,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    minHeight: 44,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  lotsInput: {
    ...typeScale.headline,
    fontVariant: ['tabular-nums'],
    // Sabit genişlik: web'de <input> varsayılan ~170px gelip düğmeyi kartın dışına taşıyordu.
    width: 72,
    textAlign: 'center',
    paddingVertical: 6,
  },
  priceInput: {
    flex: 1,
    ...typeScale.headline,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    paddingVertical: 8,
  },
  chipRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 48,
  },
  disclaimer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    paddingTop: space.xs,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
