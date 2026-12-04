// View-model shapes. Screens render these; data fetching (Phase 4+) maps DB rows into them.
export interface ExpenseItem {
  id: string;
  name: string;
  merchant?: string;
  category: string;
  paise: number;
  dateLabel: string;
  paidBy: string;
}

export interface CategoryTotal {
  category: string;
  paise: number;
}

export interface HomeData {
  roomName: string;
  monthLabel: string;
  totalPaise: number;
  myPaidPaise: number;
  mySharePaise: number;
  /** Server-computed running balance: positive = owed to me, negative = I owe. */
  netPaise: number;
  transactionCount: number;
  categories: CategoryTotal[];
  recent: ExpenseItem[];
  members?: { id: string; name: string }[];
  /** Settlement transfers the signed-in user is part of and that are not confirmed yet. */
  pending?: PendingTransfer[];
}

export interface PendingTransfer {
  id: string;
  monthLabel: string;
  /** pay: I owe them. receive: they owe me. */
  direction: 'pay' | 'receive';
  counterparty: string;
  paise: number;
  status: string;
}
