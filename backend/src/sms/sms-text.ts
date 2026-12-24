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
  | {
      type: 'report';
      kind: ReportKind;
      description: string;
      language: SmsLanguage;
      /** No keyword: the whole message is the report. */
      free?: boolean;
    }
  | { type: 'status'; trackingCode: string; language: SmsLanguage }
  | { type: 'help'; language: SmsLanguage };

const KEYWORDS: Record<string, ReportKind> = {
  tip: 'TIP',
  ጥቆማ: 'TIP',
  // Older keywords still work, and file a tip-off.
  complaint: 'TIP',
  ቅሬታ: 'TIP',
};

/** The letters a tracking code is made of (no 0/O, 1/I/L), as in tracking-code.ts. */
const CODE_LETTERS = /^[2-9A-HJKMNP-Z]+$/;
/** A code typed in its groups of four, with dashes or spaces, even if a letter is mistyped. */
const GROUPED_CODE = /^[0-9A-Z]{4}[\s-]+[0-9A-Z]{4}[\s-]+[0-9A-Z]{4}$/i;
/** Words people put around a code: "Code: ...", "Status ...", "... please". */
const CODE_LABEL =
  /^(?:(?:my\s+)?(?:tracking\s+)?code|status|track|check|(?:የመከታተያ\s+)?ኮድ(?:ዬ)?|ሁኔታ|መከታተያ)[\s:.,፡፣።፦-]+/iu;
const CODE_ENDING = /(?:[\s:.,፡፣።፦!?-]+(?:please|pls|thanks|thank\s+you|እባክዎ|እባካችሁ))?[\s.!?።]*$/iu;

/**
 * The tracking code in a message that asks for a status, or null. A bare 12-character text counts
 * only if every letter can be in a code, so a short tip such as "money bribery" stays a tip.
 */
function statusCode(text: string): string | null {
  // The text as sent first, so a code that happens to start with "STATUS" is not cut short.
  return asCode(text) ?? asCode(text.replace(CODE_LABEL, '').replace(CODE_ENDING, '').trim());
}

function asCode(text: string): string | null {
  if (text.length > 20 || normalizeTrackingCode(text).length !== TRACKING_CODE_LENGTH) return null;
  if (GROUPED_CODE.test(text)) return text;
  const plain = /^[0-9a-z\s-]+$/i.test(text) && CODE_LETTERS.test(normalizeTrackingCode(text));
  return plain ? text : null;
}

const hasEthiopic = (text: string) => /[ሀ-᎟ⶀ-⷟]/.test(text);

/**
 * "ጥቆማ <what happened>" or "TIP ..." sends a tip-off (so do the older "ቅሬታ" and "COMPLAINT"); a
 * tracking code on its own (or with a word such as "code" or "status") asks for the status. Any
 * other text is a tip-off in its own words, so every message reaches the case queue; only an empty
 * one gets the help text.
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
  const trackingCode = statusCode(text);
  if (trackingCode) return { type: 'status', trackingCode, language };
  if (text) {
    const description = text.slice(0, MAX_DESCRIPTION);
    return { type: 'report', kind: 'TIP', description, language, free: true };
  }
  return { type: 'help', language };
}

/** Short, plain status names for SMS, matching the public status page. */
const STATUS: Record<SmsLanguage, Partial<Record<ComplaintStatus, string>>> = {
  en: {
    SUBMITTED: 'Received',
    REGISTERED: 'Classified',
    UNDER_REVIEW: 'Being reviewed',
    ASSIGNED: 'Assigned to an Officer/Committee',
    UNDER_INVESTIGATION: 'Investigation in progress',
    AWAITING_INFORMATION: 'Waiting for information from you',
    RESOLUTION_PROPOSED: 'Being finalised',
    AWAITING_DECISION: 'Awaiting the final decision',
    DECISION_MADE: 'Decision made',
    RESOLVED: 'Resolved',
    CLOSED: 'Closed',
    ESCALATED: 'Escalated',
    REOPENED: 'Reopen',
    REJECTED: 'Not Accepted/Rejected',
    WITHDRAWN: 'Withdrawn',
    DUPLICATE: 'Joined with another report',
    REFERRED: 'Referred to another office',
    APPEALED: 'Under appeal',
  },
  am: {
    SUBMITTED: 'ደርሷል',
    REGISTERED: 'ተለይቷል',
    UNDER_REVIEW: 'በመገምገም ላይ',
    ASSIGNED: 'ለሰራተኛ/ኮሚቴ ተመድቧል',
    UNDER_INVESTIGATION: 'ምርመራ በሂደት ላይ',
    AWAITING_INFORMATION: 'ከእርስዎ መረጃ በመጠበቅ ላይ',
    RESOLUTION_PROPOSED: 'በመጠናቀቅ ላይ',
    AWAITING_DECISION: 'የመጨረሻ ውሳኔ በመጠበቅ ላይ',
    DECISION_MADE: 'ውሳኔ ተሰጥቷል',
    RESOLVED: 'ተፈትቷል',
    CLOSED: 'ተዘግቷል',
    ESCALATED: 'ለበላይ አካል ተላልፏል',
    REOPENED: 'እንደገና ተከፈተ',
    REJECTED: 'አልተቀበለም / ተቀባይነት አላገኘም',
    WITHDRAWN: 'ተነስቷል',
    DUPLICATE: 'ከሌላ ጥቆማ ጋር ተቀላቅሏል',
    REFERRED: 'ለሌላ መሥሪያ ቤት ተመርቷል',
    APPEALED: 'በይግባኝ ላይ',
  },
};

/** The longest staff text put in an update; the full text is on the status page. */
const UPDATE_DETAIL = 300;

const clip = (text: string) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= UPDATE_DETAIL ? flat : `${flat.slice(0, UPDATE_DETAIL - 1).trimEnd()}…`;
};

/**
 * An update sent to a complainant who texted in, when their case moves. `detail` is what the
 * staff wrote for them: the information needed, or the response.
 */
export function caseUpdate(
  lang: SmsLanguage,
  reference: string,
  status: ComplaintStatus,
  detail: string | null,
  /** The update asks the complainant for information. */
  asking = status === 'AWAITING_INFORMATION',
): string {
  const label = STATUS[lang][status] ?? status;
  const text = detail ? clip(detail) : '';
  if (lang === 'am') {
    if (asking) {
      return `${reference}: ተጨማሪ መረጃ ያስፈልገናል፦ ${text} በድረ-ገጹ በመከታተያ ኮድዎ ይመልሱ።`;
    }
    return text ? `${reference}: ${label}። ${text}` : `${reference}: ${label}።`;
  }
  if (asking) {
    return `${reference}: We need more information: ${text} Answer on the website with your tracking code.`;
  }
  return text ? `${reference}: ${label}. ${text}` : `${reference}: ${label}.`;
}

/** Every reply, kept short: Amharic SMS hold 70 characters a part. */
export const replies = {
  // The code on a line of its own, so it stands out and is easy to copy. Only the tracking code,
  // no reference number: Amharic stays within one 70-character part, English within 160.
  received: (lang: SmsLanguage, code: string) =>
    lang === 'am'
      ? `እናመሰግናለን፤ ጥቆማዎ ደርሶናል።\nየመከታተያ ኮድ፦\n${code}\nሁኔታውን ለማወቅ ኮዱን ይላኩ።`
      : `Thank you, your tip has been received.\nTracking code:\n${code}\nKeep it safe. Text it here anytime to check the status.`,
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
      ? 'ጥቆማ ለመስጠት ከኢትዮጵያ የሞባይል ቁጥር ይላኩ፤ ወይም በድረ-ገጹ ይጠቁሙ።'
      : 'To send a tip-off, text from an Ethiopian mobile number, or use the website.',
  failed: (lang: SmsLanguage) =>
    lang === 'am'
      ? 'ይቅርታ፣ አሁን መቀበል አልቻልንም። እባክዎ ከጥቂት ደቂቃዎች በኋላ እንደገና ይላኩ።'
      : 'Sorry, we could not take your message just now. Please send it again in a few minutes.',
  help: () =>
    'ጥቆማ ለመስጠት የሆነውን ይጻፉ። ሁኔታ ለማወቅ የመከታተያ ኮዱን ብቻ ይላኩ። / ' +
    'Tip-off: text what happened. Status: send your tracking code alone.',
};
