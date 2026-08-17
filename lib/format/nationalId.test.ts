import { describe, expect, it } from 'vitest';
import { maskNationalId } from './nationalId';

describe('maskNationalId', () => {
  it('returns empty string for null, undefined or empty string', () => {
    expect(maskNationalId(null)).toBe('');
    expect(maskNationalId(undefined)).toBe('');
    expect(maskNationalId('')).toBe('');
    expect(maskNationalId('   ')).toBe('');
  });

  it('returns unmasked string if 4 characters or fewer', () => {
    expect(maskNationalId('1234')).toBe('1234');
    expect(maskNationalId('12')).toBe('12');
  });

  it('masks Guatemalan 13-digit DPI showing only the last 4 digits', () => {
    const dpi = '2481029480101';
    const masked = maskNationalId(dpi);
    expect(masked).toBe('•••••••••0101');
    expect(masked.length).toBe(13);
  });

  it('masks other lengths proportionally', () => {
    expect(maskNationalId('12345678')).toBe('••••5678');
  });
});
