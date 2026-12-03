import { useMemo, useState } from 'react';
import { Linking } from 'react-native';
import { SettlementsView } from '../../features/SettlementsView';
import { ApiError, useCurrentRoom, useSettlement, useSettlementActions, useSettlementHistory } from '../../data/api';
import { useUserId } from '../../auth/AuthProvider';
import { monthStart, shiftMonth } from '../../lib/months';

export default function Settlements() {
  const me = useUserId();
  const { room } = useCurrentRoom();
  const thisMonth = useMemo(() => monthStart(new Date()), []);
  // Settlements are for months that have ended, so start on last month.
  const [month, setMonth] = useState(() => shiftMonth(thisMonth, -1));
  const [linkError, setLinkError] = useState<string>();
  const detail = useSettlement(room?.id, month);
  const history = useSettlementHistory(room?.id);
  const act = useSettlementActions(room?.id ?? '');
  const err = [act.generate, act.finalize, act.markPaid, act.confirm, act.reject].map((m) => m.error).find(Boolean);
  const busy = [act.generate, act.finalize, act.markPaid, act.confirm, act.reject].some((m) => m.isPending);

  return (
    <SettlementsView
      month={month}
      isCurrentMonth={month >= thisMonth}
      me={me}
      isAdmin={room?.role === 'admin'}
      loading={detail.isLoading}
      error={detail.error ? 'Check your connection and try again.' : undefined}
      actionError={linkError ?? (err ? (err instanceof ApiError ? err.userMessage : 'Something went wrong. Try again.') : undefined)}
      busy={busy}
      detail={detail.data ?? null}
      history={history.data ?? []}
      onPrev={() => setMonth((m) => shiftMonth(m, -1))}
      onNext={() => setMonth((m) => (m >= thisMonth ? m : shiftMonth(m, 1)))}
      onPickMonth={setMonth}
      onGenerate={() => act.generate.mutate(month)}
      onFinalize={() => detail.data && act.finalize.mutate(detail.data.id)}
      onOpenUpi={async (link) => {
        setLinkError(undefined);
        try {
          await Linking.openURL(link);
        } catch {
          setLinkError('No UPI app could be opened. Pay another way, then mark it paid.');
        }
      }}
      onMarkPaid={(v) => act.markPaid.mutate(v)}
      onConfirm={(id) => act.confirm.mutate(id)}
      onReject={(id) => act.reject.mutate(id)}
    />
  );
}
