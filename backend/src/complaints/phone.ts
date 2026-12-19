/**
 * Ethiopian mobile numbers (Ethio Telecom 09..., Safaricom 07...) in any common format:
 * 0911 23 45 67, 911234567, +251911234567, 251-911-234-567.
 */
const ETHIOPIAN_MOBILE = /^(?:\+?251|0)?([79]\d{8})$/;

/** The number in E.164 form (+251911234567), or null if it is not an Ethiopian mobile number. */
export function normalizeEthiopianMobile(input: string): string | null {
  const match = ETHIOPIAN_MOBILE.exec(input.replace(/[\s().-]/g, ''));
  return match ? `+251${match[1]}` : null;
}
