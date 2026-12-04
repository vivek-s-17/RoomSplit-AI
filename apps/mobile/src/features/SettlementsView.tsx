import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Amount } from '../components/Amount';
import { Button } from '../components/Button';
import { Avatar, Card, Chip, EmptyState, ListRow, SectionHeader } from '../components/parts';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { formatPaise, parseRupeesToPaise } from '@roomsplit/expense-core';
import type { SettlementDetail, SettlementSummary, SettlementTransfer } from '../data/api';
import { monthName } from '../lib/months';
import { buildUpiLink } from '../lib/upi';

const STATUS: Record<SettlementSummary['status'], string> = {
  draft: 'Draft, not final yet',
  pending: 'Waiting for payments',
  partially_paid: 'Partly paid',
  paid: 'All paid',
  disputed: 'Disputed',
};

const TRANSFER: Record<SettlementTransfer['status'], string> = {
  pending: 'Not paid',
  payer_marked: 'Marked paid, waiting for confirmation',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
};

const METHODS = [
  { id: 'upi', label: 'UPI' }, { id: 'gpay', label: 'GPay' }, { id: 'phonepe', label: 'PhonePe' },
  { id: 'paytm', label: 'Paytm' }, { id: 'cash', label: 'Cash' }, { id: 'other', label: 'Other' },
] as const;

interface Props {
  month: string;
  isCurrentMonth: boolean;
  me: string;
  isAdmin: boolean;
  loading?: boolean;
  error?: string;
  actionError?: string;
  busy?: boolean;
  detail: SettlementDetail | null;
  history: SettlementSummary[];
  onPrev: () => void;
  onNext: () => void;
  onPickMonth: (month: string) => void;
  onGenerate: () => void;
  onFinalize: () => void;
  onOpenUpi: (link: string) => void;
  onMarkPaid: (v: { transactionId: string; amountPaise: number; method: string; upiRef?: string }) => void;
  onConfirm: (paymentId: string) => void;
  onReject: (paymentId: string) => void;
}

const remaining = (t: SettlementTransfer) => t.paise - t.payments.reduce((n, p) => n + p.amountPaise, 0);

export function SettlementsView(p: Props) {
  const d = p.detail;
  const open = d && d.status !== 'draft' && d.status !== 'paid';
  return (
    <Screen tabbed>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Chip label="‹ Earlier" onPress={p.onPrev} />
        <Text variant="title">{monthName(p.month, true)}</Text>
        <Chip label="Later ›" onPress={p.isCurrentMonth ? undefined : p.onNext} />
      </View>

      {p.loading ? <Text tone="inkMuted">Loading…</Text> : null}
      {p.error ? <EmptyState icon="wifi-off" title="Could not load" body={p.error} /> : null}
      {p.actionError ? <Text tone="negative">{p.actionError}</Text> : null}

      {!p.loading && !p.error && !d ? (
        <View style={{ gap: space.md }}>
          <EmptyState icon="handshake-outline" title="No settlement for this month" body="A settlement shows who pays whom so everyone ends up even. An admin prepares it, checks it, and makes it final." />
          {p.isAdmin ? <Button label="Prepare settlement" loading={p.busy} onPress={p.onGenerate} /> : <Text variant="caption" tone="inkMuted">Ask a room admin to prepare it.</Text>}
        </View>
      ) : null}

      {d ? (
        <>
          <View style={{ gap: space.xs }}>
            <Text variant="bodyMedium" tone="inkMuted">{STATUS[d.status]}</Text>
            <Amount paise={d.totalPaise} size="hero" />
            <Text variant="caption" tone="inkMuted">Spent by the room in {monthName(d.month)}</Text>
          </View>

          {d.status === 'draft' && p.isAdmin ? (
            <View style={{ gap: space.sm }}>
              <Text variant="caption" tone="inkMuted">Check the amounts. Final settlements lock this month: expenses in it can no longer change.</Text>
              <Button label="Make final" loading={p.busy} onPress={p.onFinalize} />
              <Button variant="secondary" label="Prepare again" disabled={p.busy} onPress={p.onGenerate} />
            </View>
          ) : null}
          {d.status === 'draft' && !p.isAdmin ? <Text variant="caption" tone="inkMuted">Waiting for an admin to make this final.</Text> : null}

          <View>
            <SectionHeader title="Who pays whom" />
            {d.transfers.length === 0 ? <Text tone="inkMuted" style={{ paddingVertical: space.md }}>Everyone is already even.</Text> : null}
            {d.transfers.map((t) => (
              <TransferCard key={t.id} t={t} me={p.me} isAdmin={p.isAdmin} open={!!open} month={d.month} busy={p.busy} onOpenUpi={p.onOpenUpi} onMarkPaid={p.onMarkPaid} onConfirm={p.onConfirm} onReject={p.onReject} />
            ))}
          </View>

          <Card>
            <SectionHeader title="Balances" />
            {d.balances.map((b) => (
              <ListRow
                key={b.userId}
                leading={<Avatar name={b.name} />}
                title={b.name}
                subtitle={`Paid ${formatPaise(b.paidPaise)}, share ${formatPaise(b.owedPaise)}`}
                trailing={<Amount paise={b.netPaise} size="row" signed tone={b.netPaise > 0 ? 'positive' : b.netPaise < 0 ? 'negative' : 'ink'} />}
              />
            ))}
          </Card>
        </>
      ) : null}

      {p.history.length > 0 ? (
        <>
          <Card>
            <SectionHeader title="History" />
            {p.history.map((h) => (
              <ListRow key={h.id} title={monthName(h.month, true)} subtitle={STATUS[h.status]} trailing={<Amount paise={h.totalPaise} size="row" />} onPress={() => p.onPickMonth(h.month)} />
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function TransferCard(p: {
  t: SettlementTransfer; me: string; isAdmin: boolean; open: boolean; month: string; busy?: boolean;
  onOpenUpi: (link: string) => void;
  onMarkPaid: Props['onMarkPaid'];
  onConfirm: (id: string) => void;
  onReject: (id: string) => void;
}) {
  const { colors } = useTheme();
  const t = p.t;
  const left = remaining(t);
  const mine = t.fromId === p.me;
  const receiver = t.toId === p.me;
  const canConfirm = (receiver || (p.isAdmin && !mine)) && p.open;
  const [paying, setPaying] = useState(false);
  const [method, setMethod] = useState<string>('upi');
  const [ref, setRef] = useState('');
  const [amount, setAmount] = useState(String(left / 100));
  const amountPaise = parseRupeesToPaise(amount);
  const link = buildUpiLink({ vpa: t.toUpi, name: t.to, paise: amountPaise && amountPaise > 0 ? amountPaise : 0, note: `RoomSplit ${monthName(p.month)}` });

  return (
    <Card style={{ gap: space.sm, marginTop: space.sm }}>
      <ListRow
        leading={<Avatar name={t.from} />}
        title={`${t.fromId === p.me ? 'You' : t.from} → ${t.toId === p.me ? 'You' : t.to}`}
        subtitle={TRANSFER[t.status]}
        trailing={<Amount paise={t.paise} size="row" tone={mine ? 'negative' : receiver ? 'positive' : 'ink'} />}
      />
      {t.payments.map((pay) => (
        <View key={pay.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: space.md }}>
          <Text variant="caption" tone={pay.confirmed ? 'positive' : 'inkMuted'} style={{ flex: 1 }}>
            {formatPaise(pay.amountPaise)} by {pay.method.toUpperCase()}{pay.upiRef ? `, ref ${pay.upiRef}` : ''}, {pay.confirmed ? 'confirmed' : 'waiting'}
          </Text>
          {!pay.confirmed && canConfirm ? (
            <>
              <Text variant="caption" tone="primary" accessibilityRole="button" onPress={() => p.onConfirm(pay.id)}>Confirm</Text>
              <Text variant="caption" tone="negative" accessibilityRole="button" onPress={() => p.onReject(pay.id)}>Reject</Text>
            </>
          ) : null}
        </View>
      ))}

      {mine && p.open && left > 0 && !paying ? <Button label={`Pay ${formatPaise(left)}`} onPress={() => { setAmount(String(left / 100)); setPaying(true); }} /> : null}
      {mine && p.open && paying ? (
        <View style={{ gap: space.md }}>
          {link ? <Button variant="secondary" label="Open UPI app" onPress={() => p.onOpenUpi(link)} /> : <Text variant="caption" tone="inkMuted">{t.to} has not added a UPI id. Pay by another method, then mark it paid here.</Text>}
          <Text variant="caption" tone="inkMuted">After you pay, record it here. {t.to} confirms it.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {METHODS.map((m) => <Chip key={m.id} label={m.label} selected={method === m.id} onPress={() => setMethod(m.id)} />)}
          </View>
          <TextInput accessibilityLabel="Amount paid in rupees" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="Amount in rupees" placeholderTextColor={colors.inkMuted} style={inputStyle(colors)} />
          <TextInput accessibilityLabel="Payment reference, optional" value={ref} onChangeText={setRef} maxLength={64} placeholder="Reference (optional)" placeholderTextColor={colors.inkMuted} style={inputStyle(colors)} />
          <Button
            label="I have paid"
            loading={p.busy}
            disabled={!amountPaise || amountPaise <= 0 || amountPaise > left}
            onPress={() => { if (amountPaise) { p.onMarkPaid({ transactionId: t.id, amountPaise, method, upiRef: ref.trim() || undefined }); setPaying(false); setRef(''); } }}
          />
          <Button variant="quiet" label="Cancel" onPress={() => setPaying(false)} />
        </View>
      ) : null}
    </Card>
  );
}

const inputStyle = (colors: ReturnType<typeof useTheme>['colors']) => ({
  minHeight: 52, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.lg,
  color: colors.ink, fontFamily: fonts.body, fontSize: 16, backgroundColor: colors.surface,
});
