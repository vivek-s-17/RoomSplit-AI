// DEV ONLY. Sample data for the design preview route. Never imported by production screens.
import type { HomeData, ExpenseItem } from '../features/types';

export const sampleExpenses: ExpenseItem[] = [
  { id: '1', name: 'Groceries', merchant: 'D-Mart', category: 'Groceries', paise: 250000, dateLabel: '2 Nov', paidBy: 'Vivek' },
  { id: '2', name: 'Electricity bill', category: 'Electricity', paise: 184050, dateLabel: '1 Nov', paidBy: 'Rahul' },
  { id: '3', name: 'Broadband', category: 'Internet', paise: 79900, dateLabel: '30 Oct', paidBy: 'Vivek' },
  { id: '4', name: 'Cleaning supplies', category: 'Cleaning', paise: 32550, dateLabel: '28 Oct', paidBy: 'Arun' },
];

export const sampleHome: HomeData = {
  roomName: 'Flat 4B',
  monthLabel: 'November',
  totalPaise: 546500,
  myPaidPaise: 329900,
  mySharePaise: 182166,
  netPaise: 147734,
  transactionCount: 4,
  categories: [
    { category: 'Groceries', paise: 250000 },
    { category: 'Electricity', paise: 184050 },
    { category: 'Internet', paise: 79900 },
    { category: 'Cleaning', paise: 32550 },
  ],
  recent: sampleExpenses,
  members: [{ id: '1', name: 'Vivek' }, { id: '2', name: 'Rahul' }, { id: '3', name: 'Arun' }, { id: '4', name: 'Meera' }],
  pending: [
    { id: 'p1', monthLabel: 'October', direction: 'pay', counterparty: 'Rahul', paise: 84250, status: 'Not paid' },
    { id: 'p2', monthLabel: 'October', direction: 'receive', counterparty: 'Arun', paise: 31200, status: 'Waiting for Arun' },
  ],
};
