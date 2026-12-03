import { create } from 'zustand';
import type { Category } from '../lib/schemas';
import type { ReceiptItem } from '@roomsplit/expense-core';

/** Suggested values from voice or a receipt. Only ever pre-fills the form; the user confirms before anything is saved. */
export interface Draft {
  source: 'voice' | 'receipt';
  name: string;
  amountPaise: number | null;
  category: Category;
  merchant?: string;
  date: string;
  warnings: string[];
  // receipt only
  items?: ReceiptItem[];
  taxPaise?: number;
  discountPaise?: number;
  imageUri?: string;
  imageHash?: string | null;
  ocrText?: string;
}

export const useDraftStore = create<{ draft: Draft | null; setDraft: (d: Draft | null) => void }>((set) => ({
  draft: null,
  setDraft: (draft) => set({ draft }),
}));
