import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Amount } from '../components/Amount';
import { Button } from '../components/Button';
import { Chip, EmptyState, Meter, Rule, SectionHeader } from '../components/parts';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { CATEGORIES, budgetStatus, buildInsights, formatPaise, parseRupeesToPaise, type AnalyticsData } from '@roomsplit/expense-core';
import { monthName } from '../lib/months';
import { CategoryDonut, TrendChart } from './Charts';
import { leaderboardTitles } from '../lib/leaderboard';
import type { LeaderRow } from '../data/api';

type Cat = (typeof CATEGORIES)[number];

interface Props {
  data?: AnalyticsData;
  loading?: boolean;
  error?: string;
  month: string;
  isCurrentMonth: boolean;
  isAdmin: boolean;
  busy?: boolean;
  budgetError?: string;
  onPrev: () => void;
  onNext: () => void;
  onSetBudget: (category: Cat | null, amountPaise: number) => void;
  onClearBudget: (category: Cat | null) => void;
  leaders: LeaderRow[];
  onPdf: () => void;
  onExcel: () => void;
  onWhatsApp: () => void;
  exportError?: string;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function AnalyticsView(p: Props) {
  const { colors } = useTheme();
  const [cat, setCat] = useState<Cat | null>(null);
  const [amount, setAmount] = useState('');
  const d = p.data;

  const palette = [colors.primary, colors.accent, colors.negative, colors.positive, colors.warning, colors.inkMuted, colors.ink, colors.surfaceAlt, colors.line, colors.onPrimary];
  const parsed = parseRupeesToPaise(amount);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Chip label="‹ Earlier" onPress={p.onPrev} />
        <Text variant="title">{monthName(p.month, true)}</Text>
        <Chip label="Later ›" onPress={p.isCurrentMonth ? undefined : p.onNext} />
      </View>

      {p.loading ? <Text tone="inkMuted">Loading…</Text> : null}
      {p.error ? <EmptyState title="Could not load" body={p.error} /> : null}

      {d ? (
        <>
          <View style={{ gap: space.xs }}>
            <Text variant="caption" tone="inkMuted">Room spend, {d.count} {d.count === 1 ? 'expense' : 'expenses'}</Text>
            <Amount paise={d.total_paise} size="hero" />
          </View>

          <View style={{ gap: space.sm }}>
            <SectionHeader title="Insights" />
            {buildInsights(d).map((i) => (
              <Text key={i.id} tone={i.tone === 'warn' ? 'warning' : 'ink'}>{i.text}</Text>
            ))}
          </View>

          <View style={{ gap: space.md }}>
            <SectionHeader title="Last 6 months" />
            <TrendChart points={d.trend.map((t) => ({ label: monthName(t.month), paise: t.total_paise }))} />
          </View>

          {d.categories.length > 0 ? (
            <View style={{ gap: space.md }}>
              <SectionHeader title="By category" />
              <CategoryDonut slices={d.categories.map((c, i) => ({ label: cap(c.category), paise: c.paise, color: palette[i % palette.length] }))} />
              {d.categories.map((c, i) => (
                <View key={c.category} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: palette[i % palette.length] }} />
                  <Text style={{ flex: 1 }}>{cap(c.category)}</Text>
                  <Amount paise={c.paise} size="row" />
                </View>
              ))}
            </View>
          ) : null}

          <View style={{ gap: space.md }}>
            <SectionHeader title="Paid and share" />
            {d.people.map((m) => (
              <View key={m.user_id} style={{ gap: 4 }}>
                <Text variant="bodyMedium">{m.name}</Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text variant="caption" tone="inkMuted">Paid {formatPaise(m.paid_paise)}</Text>
                  <Text variant="caption" tone="inkMuted">Share {formatPaise(m.share_paise)}</Text>
                </View>
                <Meter ratio={d.total_paise ? m.paid_paise / d.total_paise : 0} />
              </View>
            ))}
          </View>

          {leaderboardTitles(p.leaders).length > 0 ? (
            <View style={{ gap: space.sm }}>
              <SectionHeader title="Leaderboard" />
              {leaderboardTitles(p.leaders).map((t) => (
                <View key={t.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text tone="inkMuted">{t.label}</Text>
                  <Text variant="bodyMedium">{t.names.join(', ')}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={{ gap: space.sm }}>
            <SectionHeader title="Share this month" />
            <Button variant="secondary" label="PDF report" onPress={p.onPdf} />
            <Button variant="secondary" label="Excel file" onPress={p.onExcel} />
            <Button variant="secondary" label="Send summary on WhatsApp" onPress={p.onWhatsApp} />
            {p.exportError ? <Text variant="caption" tone="negative">{p.exportError}</Text> : null}
          </View>

          <Rule />
          <View style={{ gap: space.md }}>
            <SectionHeader title="Budgets" />
            {d.budgets.length === 0 ? <Text tone="inkMuted">No budget set for this month.</Text> : null}
            {d.budgets.map((b) => {
              const s = budgetStatus(b.spent_paise, b.amount_paise);
              const tone = s.level === 'over' ? 'negative' : s.level === 'warn' ? 'warning' : 'primary';
              return (
                <View key={b.id} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text variant="bodyMedium">{b.category ? cap(b.category) : 'Whole room'}</Text>
                    <Text variant="caption" tone={tone === 'primary' ? 'inkMuted' : tone}>
                      {formatPaise(b.spent_paise)} of {formatPaise(b.amount_paise)}
                    </Text>
                  </View>
                  <Meter ratio={s.ratio} tone={tone} />
                  {p.isAdmin ? (
                    <Text variant="caption" tone="primary" accessibilityRole="button" onPress={() => p.onClearBudget(b.category as Cat | null)}>Remove</Text>
                  ) : null}
                </View>
              );
            })}

            {p.isAdmin ? (
              <View style={{ gap: space.md }}>
                {d.suggestions.length > 0 ? (
                  <View style={{ gap: space.xs }}>
                    <Text variant="caption" tone="inkMuted">Suggested from the last 3 months (average, rounded up):</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                      {d.suggestions.map((s) => (
                        <Chip key={s.category} label={`${cap(s.category)} ${formatPaise(s.amount_paise)}`} onPress={() => { setCat(s.category as Cat); setAmount(String(s.amount_paise / 100)); }} />
                      ))}
                      {d.suggestion_total_paise > 0 ? (
                        <Chip label={`Whole room ${formatPaise(d.suggestion_total_paise)}`} onPress={() => { setCat(null); setAmount(String(d.suggestion_total_paise / 100)); }} />
                      ) : null}
                    </View>
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  <Chip label="Whole room" selected={cat === null} onPress={() => setCat(null)} />
                  {CATEGORIES.map((c) => (
                    <Chip key={c} label={cap(c)} selected={cat === c} onPress={() => setCat(c)} />
                  ))}
                </View>
                <TextInput
                  accessibilityLabel="Budget amount in rupees"
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  placeholder="Amount in rupees"
                  placeholderTextColor={colors.inkMuted}
                  style={{ minHeight: 52, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.lg, color: colors.ink, fontFamily: fonts.body, fontSize: 16, backgroundColor: colors.surface }}
                />
                {p.budgetError ? <Text variant="caption" tone="negative">{p.budgetError}</Text> : null}
                <Button
                  variant="secondary"
                  label={`Set ${cat ? cap(cat) : 'whole room'} budget`}
                  loading={p.busy}
                  disabled={!parsed || parsed <= 0}
                  onPress={() => { if (parsed) { p.onSetBudget(cat, parsed); setAmount(''); } }}
                />
              </View>
            ) : (
              <Text variant="caption" tone="inkMuted">Only room admins can change budgets.</Text>
            )}
          </View>
        </>
      ) : null}
    </Screen>
  );
}
