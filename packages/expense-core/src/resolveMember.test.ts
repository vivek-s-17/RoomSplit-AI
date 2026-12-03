import { describe, expect, it } from 'vitest';
import { resolveMember, type Member } from './resolveMember.ts';

const members: Member[] = [
  { id: 'a', name: 'Alice Test' },
  { id: 'b', name: 'Bob Test', aliases: ['Bobby'] },
  { id: 'r1', name: 'Ravi Kumar' },
  { id: 'r2', name: 'Ravi Shah' },
  { id: 'j', name: 'José Álvarez' },
];

describe('resolveMember', () => {
  it.each(['i', 'me', 'My'])('%s is the caller', (t) => expect(resolveMember(t, members, 'a')).toEqual({ kind: 'one', id: 'a' }));
  it.each(['we', 'everyone', 'all of us'])('%s is the group', (t) => expect(resolveMember(t, members, 'a')).toEqual({ kind: 'group' }));
  it('matches first name, any case', () => expect(resolveMember('BOB', members, 'a')).toEqual({ kind: 'one', id: 'b' }));
  it('matches an alias', () => expect(resolveMember('bobby', members, 'a')).toEqual({ kind: 'one', id: 'b' }));
  it('matches a full name', () => expect(resolveMember('ravi shah', members, 'a')).toEqual({ kind: 'one', id: 'r2' }));
  it('ignores accents', () => expect(resolveMember('jose', members, 'a')).toEqual({ kind: 'one', id: 'j' }));
  it('matches a unique prefix', () => expect(resolveMember('ali', members, 'a')).toEqual({ kind: 'one', id: 'a' }));
  it('tolerates one speech error', () => expect(resolveMember('rob', members, 'a')).toEqual({ kind: 'one', id: 'b' }));
  it('is ambiguous for two Ravis', () => expect(resolveMember('ravi', members, 'a')).toEqual({ kind: 'ambiguous', ids: ['r1', 'r2'] }));
  it('returns none for a stranger', () => expect(resolveMember('priya', members, 'a')).toEqual({ kind: 'none' }));
  it('does not fuzzy match very short text', () => expect(resolveMember('bo', members, 'a')).toEqual({ kind: 'none' }));
  it('returns none for empty text', () => expect(resolveMember('  ', members, 'a')).toEqual({ kind: 'none' }));
});
