import { normalizeEthiopianMobile } from './phone.js';

describe('normalizeEthiopianMobile', () => {
  it.each([
    ['0911234567', '+251911234567'],
    ['0911 23 45 67', '+251911234567'],
    ['911234567', '+251911234567'],
    ['+251911234567', '+251911234567'],
    ['251-911-234-567', '+251911234567'],
    ['0711234567', '+251711234567'],
  ])('accepts %s', (input, expected) => {
    expect(normalizeEthiopianMobile(input)).toBe(expected);
  });

  it.each(['0111234567', '091123456', '09112345678', '+254711234567', 'phone', ''])(
    'rejects %s',
    (input) => {
      expect(normalizeEthiopianMobile(input)).toBeNull();
    },
  );
});
