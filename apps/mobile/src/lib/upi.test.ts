import { describe, expect, it } from 'vitest';
import { buildUpiLink, isValidVpa, rupeeString } from './upi';

describe('upi', () => {
  it('formats paise without floats', () => {
    expect(rupeeString(150000)).toBe('1500.00');
    expect(rupeeString(5)).toBe('0.05');
    expect(rupeeString(10010)).toBe('100.10');
    expect(() => rupeeString(0)).toThrow();
    expect(() => rupeeString(1.5)).toThrow();
  });
  it('validates ids', () => {
    expect(isValidVpa('rahul@okhdfcbank')).toBe(true);
    expect(isValidVpa('9876543210@ybl')).toBe(true);
    expect(isValidVpa('no-at-sign')).toBe(false);
    expect(isValidVpa('a b@upi')).toBe(false);
    expect(isValidVpa('x@')).toBe(false);
  });
  it('builds an encoded link', () => {
    const l = buildUpiLink({ vpa: 'rahul@okhdfcbank', name: 'Rahul S', paise: 150000, note: 'RoomSplit Nov & rent' })!;
    expect(l).toBe('upi://pay?pa=rahul%40okhdfcbank&pn=Rahul%20S&am=1500.00&cu=INR&tn=RoomSplit%20Nov%20%26%20rent');
  });
  it('refuses without a valid id or amount', () => {
    expect(buildUpiLink({ vpa: null, name: 'A', paise: 100, note: '' })).toBeNull();
    expect(buildUpiLink({ vpa: 'bad', name: 'A', paise: 100, note: '' })).toBeNull();
    expect(buildUpiLink({ vpa: 'a@upi', name: 'A', paise: 0, note: '' })).toBeNull();
  });
});
