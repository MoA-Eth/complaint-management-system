import { codeFromName } from './category-admin.service.js';

describe('codeFromName', () => {
  it('turns an English name into an upper-case key', () => {
    expect(codeFromName('Delay in fertiliser delivery!')).toBe('DELAY_IN_FERTILISER_DELIVERY');
    expect(codeFromName('  Café & résumé  ')).toBe('CAFE_RESUME');
  });

  it('falls back when nothing usable is left, and stays short', () => {
    expect(codeFromName('ሰላም')).toBe('CATEGORY');
    expect(codeFromName('word '.repeat(30)).length).toBeLessThanOrEqual(40);
  });
});
