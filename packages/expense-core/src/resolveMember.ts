export interface Member {
  id: string;
  name: string;
  aliases?: string[];
}

export type Resolution =
  | { kind: 'one'; id: string }
  | { kind: 'group' }
  | { kind: 'none' }
  | { kind: 'ambiguous'; ids: string[] };

const norm = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const SELF = new Set(['i', 'me', 'myself', 'my', 'mine']);
const GROUP = new Set(['we', 'us', 'everyone', 'everybody', 'all', 'all of us', 'everyone else']);

/**
 * Maps spoken text to a room member. Tiers run from strict to loose and the first tier with any
 * hit decides: one hit resolves, several hits are ambiguous. Never guesses between members.
 */
export function resolveMember(text: string, members: Member[], selfId: string): Resolution {
  const t = norm(text);
  if (!t) return { kind: 'none' };
  if (SELF.has(t)) return { kind: 'one', id: selfId };
  if (GROUP.has(t)) return { kind: 'group' };

  const keys = members.map((m) => {
    const full = [m.name, ...(m.aliases ?? [])].map(norm).filter(Boolean);
    return { id: m.id, full, tokens: full.flatMap((f) => f.split(' ')) };
  });
  const tiers: Array<(k: (typeof keys)[number]) => boolean> = [
    (k) => k.full.includes(t),
    (k) => k.tokens.includes(t),
    (k) => t.length >= 3 && k.tokens.some((x) => x.startsWith(t)),
    (k) => t.length >= 3 && k.tokens.some((x) => distance(x, t) <= 1),
  ];
  for (const hit of tiers) {
    const ids = keys.filter(hit).map((k) => k.id);
    if (ids.length === 1) return { kind: 'one', id: ids[0] };
    if (ids.length > 1) return { kind: 'ambiguous', ids };
  }
  return { kind: 'none' };
}
