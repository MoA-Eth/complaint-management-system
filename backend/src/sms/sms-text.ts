import type { ComplaintStatus, ReportKind } from '../../generated/prisma/index.js';
import { normalizeTrackingCode, TRACKING_CODE_LENGTH } from '../complaints/tracking-code.js';

export type SmsLanguage = 'en' | 'am';

/** Shortest description accepted by SMS, as on the web form. */
/** Any text after the keyword is enough; a keyword alone gets the "write what happened" reply. */
export const MIN_DESCRIPTION = 1;
/** Longest description kept from one SMS conversation (about 30 parts). */
export const MAX_DESCRIPTION = 2000;

/** What a person asked for, read from their message. */
export type SmsCommand =
  | { type: 'report'; kind: ReportKind; description: string; language: SmsLanguage }
  | { type: 'status'; trackingCode: string; language: SmsLanguage }
  | { type: 'help'; language: SmsLanguage };

const KEYWORDS: Record<string, ReportKind> = {
  tip: 'TIP',
  ጥቆማ: 'TIP',
  complaint: 'COMPLAINT',
  ቅሬታ: 'COMPLAINT',
};

const hasEthiopic = (text: string) => /[ሀ-᎟ⶀ-⷟]/.test(text);

/**
 * "ጥቆማ <what happened>" or "TIP ..." sends a tip; "ቅሬታ ..." or "COMPLAINT ..." a complaint; a
 * tracking code on its own asks for the status. Anything else gets the help text.
 */
export function readCommand(raw: string): SmsCommand {
  const text = raw.replace(/\s+/g, ' ').trim();
  const language: SmsLanguage = hasEthiopic(text) ? 'am' : 'en';
  const [first = '', ...rest] = text.split(' ');
  const keyword = first.replace(/[:.,፡፣።-]+$/u, '').toLowerCase();
  const kind = KEYWORDS[keyword];
  if (kind) {
    const description = rest.join(' ').slice(0, MAX_DESCRIPTION);
    return { type: 'report', kind, description, language: hasEthiopic(keyword) ? 'am' : language };
  }
  if (normalizeTrackingCode(text).length === TRACKING_CODE_LENGTH && text.length <= 20) {
    return { type: 'status', trackingCode: text, language };
  }
  return { type: 'help', language };
}

/** Short, plain status names for SMS, matching the public status page. */
const STATUS: Record<SmsLanguage, Partial<Record<ComplaintStatus, string>>> = {
  en: {
    SUBMITTED: 'Received',
    REGISTERED: 'Registered',
    ASSIGNED: 'Assigned to an Officer/Committee',
    UNDER_INVESTIGATION: 'Investigation in progress',
    AWAITING_DECISION: 'Awaiting the final decision',
    CLOSED: 'Closed',
    REOPENED: 'Reopen',
    REJECTED: 'Not Accepted/Rejected',
    REFERRED: 'Referred to another office',
  },
  am: {
    SUBMITTED: 'ደርሷል',
    REGISTERED: 'ተመዝግቧል',
    ASSIGNED: 'ለሰራተኛ/ኮሚቴ ተመድቧል',
    UNDER_INVESTIGATION: 'ምርመራ በሂደት ላይ',
    AWAITING_DECISION: 'የመጨረሻ ውሳኔ በመጠበቅ ላይ',
    CLOSED: 'ተዘግቷል',
    REOPENED: 'እንደገና ተከፈተ',
    REJECTED: 'አልተቀበለም / ተቀባይነት አላገኘም',
    REFERRED: 'ለሌላ መሥሪያ ቤት ተመርቷል',
  },
};

/** The longest officer's text put in an update; the full text is on the status page. */
const UPDATE_DETAIL = 300;

const clip = (text: string) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= UPDATE_DETAIL ? flat : `${flat.slice(0, UPDATE_DETAIL - 1).trimEnd()}…`;
};

/**
 * An update sent to a complainant who texted in, when their case moves. `detail` is what the
 * officer wrote for them: the information needed, or the response.
 */
export function caseUpdate(
  lang: SmsLanguage,
  reference: string,
  status: ComplaintStatus,
  detail: string | null,
): string {
  const label = STATUS[lang][status] ?? status;
  const text = detail ? clip(detail) : '';
  if (lang === 'am') {
    if (status === 'UNDER_INVESTIGATION' && text) {
      return `${reference}: ተጨማሪ መረጃ ያስፈልገናል፦ ${text} በድረ-ገጹ በመከታተያ ኮድዎ ይመልሱ።`;
    }
    return text ? `${reference}: ${label}። ${text}` : `${reference}: ${label}።`;
  }
  if (status === 'UNDER_INVESTIGATION' && text) {
    return `${reference}: We need more information: ${text} Answer on the website with your tracking code.`;
  }
  return text ? `${reference}: ${label}. ${text}` : `${reference}: ${label}.`;
}

/** Every reply, kept short: Amharic SMS hold 70 characters a part. */
export const replies = {
  received: (lang: SmsLanguage, reference: string, code: string) =>
    lang === 'am'
      ? `ደርሶናል። ቁጥር ${reference}። የመከታተያ ኮድ ${code} - ይያዙት። ሁኔታውን ለማወቅ ኮዱን ብቻ ይላኩ።`
      : `Received. Ref ${reference}. Tracking code ${code} - keep it. Text the code alone to check progress.`,
  tooShort: (lang: SmsLanguage) =>
    lang === 'am'
      ? 'እባክዎ ከቃሉ በኋላ የሆነውን ይጻፉ። ምሳሌ፦ ጥቆማ <የሆነው>'
      : 'Please write what happened after the word. Example: TIP <what happened>',
  status: (lang: SmsLanguage, reference: string, status: ComplaintStatus) =>
    lang === 'am'
      ? `${reference}: ${STATUS.am[status] ?? status}`
      : `${reference}: ${STATUS.en[status] ?? status}`,
  notFound: (lang: SmsLanguage) =>
    lang === 'am'
      ? 'በዚህ የመከታተያ ኮድ ሪፖርት አልተገኘም። ኮዱን አረጋግጠው እንደገና ይላኩ።'
      : 'No report found with that tracking code. Check it and try again.',
  locked: (lang: SmsLanguage) =>
    lang === 'am'
      ? 'ብዙ የተሳሳቱ ኮዶች ስለተላኩ ለጊዜው ቆሟል። ከ15 ደቂቃ በኋላ ይሞክሩ።'
      : 'Too many wrong codes. Try again in 15 minutes.',
  needsMobile: (lang: SmsLanguage) =>
    lang === 'am'
      ? 'ቅሬታ ለማቅረብ ከኢትዮጵያ የሞባይል ቁጥር ይላኩ፤ ወይም በድረ-ገጹ ያቅርቡ።'
      : 'To make a complaint, text from an Ethiopian mobile number, or use the website.',
  failed: (lang: SmsLanguage) =>
    lang === 'am'
      ? 'ይቅርታ፣ አሁን መቀበል አልቻልንም። እባክዎ ከጥቂት ደቂቃዎች በኋላ እንደገና ይላኩ።'
      : 'Sorry, we could not take your message just now. Please send it again in a few minutes.',
  help: () =>
    'ጥቆማ ለመስጠት፦ ጥቆማ <የሆነው>። ቅሬታ፦ ቅሬታ <የሆነው>። ሁኔታ፦ የመከታተያ ኮድ ብቻ። / ' +
    'Tip: TIP <what happened>. Complaint: COMPLAINT <...>. Status: send your tracking code.',
};
