import { describe, expect, it } from 'vitest';
import { summarizeMonth } from './summary';

describe('summarizeMonth', () => {
  const rows = [
    { amount_paise: 300000, category: 'groceries', paid_by: 'v', participants: [{ user_id: 'v', share_paise: 100000 }, { user_id: 'r', share_paise: 100000 }, { user_id: 'a', share_paise: 100000 }] },
    { amount_paise: 150000, category: 'rent', paid_by: 'r', participants: [{ user_id: 'v', share_paise: 50000 }, { user_id: 'r', share_paise: 50000 }, { user_id: 'a', share_paise: 50000 }] },
  ];

  it('matches the brief example: Vivek paid 3000, Rahul 1500, Arun 0', () => {
    expect(summarizeMonth(rows, 'v')).toMatchObject({ total: 450000, paid: 300000, share: 150000, net: 150000 });
    expect(summarizeMonth(rows, 'r')).toMatchObject({ paid: 150000, share: 150000, net: 0 });
    expect(summarizeMonth(rows, 'a')).toMatchObject({ paid: 0, share: 150000, net: -150000 });
  });

  it('sorts categories by spend', () => expect(summarizeMonth(rows, 'v').categories.map((c) => c.category)).toEqual(['groceries', 'rent']));
  it('handles an empty month', () => expect(summarizeMonth([], 'v')).toMatchObject({ total: 0, paid: 0, share: 0, net: 0, categories: [] }));
});
