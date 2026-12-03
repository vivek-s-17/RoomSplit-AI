import { z } from 'zod';
import { CATEGORIES, parseRupeesToPaise } from '@roomsplit/expense-core';
export { CATEGORIES, type Category } from '@roomsplit/expense-core';

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));
export const passwordSchema = z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters');

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') });
export const registerSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter your name').max(100),
  email: emailSchema,
  password: passwordSchema,
});
export const forgotSchema = z.object({ email: emailSchema });
export const resetSchema = z.object({ password: passwordSchema });

export const roomSchema = z.object({
  name: z.string().trim().min(1, 'Enter a room name').max(80),
  description: z.string().trim().max(500).optional(),
});
export const joinSchema = z.object({
  code: z.string().trim().min(1, 'Enter the invite code').max(40),
});


function isRealDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export const expenseFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(120),
  amount: z.string().refine((v) => parseRupeesToPaise(v) !== null, 'Enter an amount like 2500 or 99.50 (up to ₹10 crore)'),
  category: z.enum(CATEGORIES),
  merchant: z.string().trim().max(120).optional(),
  date: z.string().refine(isRealDate, 'Use the format YYYY-MM-DD'),
  paidBy: z.string().min(1, 'Choose who paid'),
  participants: z.array(z.string()).min(1, 'Pick at least one person'),
  notes: z.string().trim().max(1000).optional(),
});
export type ExpenseForm = z.infer<typeof expenseFormSchema>;
