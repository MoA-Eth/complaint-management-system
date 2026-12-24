import type { NotificationKind, ReportKind } from '../../generated/prisma/index.js';

/** One notification in an email: what happened, on which report. */
export interface EmailItem {
  kind: NotificationKind;
  reportKind: ReportKind;
  referenceNumber: string;
  /** The case's page in the app, if APP_URL is set. */
  link: string | null;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

const WORD: Record<ReportKind, string> = { COMPLAINT: 'complaint', TIP: 'tip-off' };

/**
 * What each notification says (staff work in English): a headline and one line on what to do.
 * Never what the report is about: tips are confidential, and email can be forwarded or kept on
 * other servers.
 */
const SAYS: Record<
  NotificationKind,
  (ref: string, word: string) => { title: string; detail: string }
> = {
  NEW_COMPLAINT: (ref, word) => ({
    title: `New ${word} ${ref}`,
    detail: `A new ${word} was submitted and is waiting to be registered.`,
  }),
  ASSIGNED: (ref) => ({
    title: `${ref} was assigned to you`,
    detail: 'You are the investigating officer. Start the investigation when you are ready.',
  }),
  CASE_ASSIGNED: (ref) => ({
    title: `${ref} was assigned for investigation`,
    detail: 'An officer is now handling the case.',
  }),
  RESOLUTION_PROPOSED: (ref) => ({
    title: `Resolution proposed on ${ref}`,
    detail: 'The officer has proposed a resolution for your review.',
  }),
  RESOLUTION_APPROVED: (ref) => ({
    title: `${ref} was resolved`,
    detail: 'The case you investigated has been resolved.',
  }),
  SENT_BACK: (ref) => ({
    title: `${ref} was sent back to you`,
    detail: 'More work is needed before a decision. See the note on the case.',
  }),
  REOPENED: (ref) => ({
    title: `${ref} was reopened`,
    detail: 'The case is open again and needs to be assigned.',
  }),
  AWAITING_DECISION: (ref) => ({
    title: `${ref} is waiting for your decision`,
    detail: 'The investigation is complete. Review the findings and record the decision.',
  }),
  DECISION_MADE: (ref) => ({
    title: `Decision made on ${ref}`,
    detail: 'The senior managers have decided. Carry out the decision and resolve the case.',
  }),
  MORE_INVESTIGATION: (ref) => ({
    title: `More investigation asked on ${ref}`,
    detail: 'The senior managers sent the case back for more investigation.',
  }),
  DUE_SOON: (ref) => ({
    title: `${ref} is close to its target date`,
    detail: 'Please act on it soon to stay within the target time.',
  }),
  OVERDUE: (ref) => ({
    title: `${ref} is past its target date`,
    detail: 'The case is overdue. Please act on it as soon as possible.',
  }),
  INFO_RECEIVED: (ref) => ({
    title: `The reporter answered on ${ref}`,
    detail: 'The answer is on the case, and the investigation can carry on.',
  }),
  COMMITTEE_ADDED: (ref) => ({
    title: `You were added to the committee on ${ref}`,
    detail: 'Review the case and give your opinion.',
  }),
  OPINION_GIVEN: (ref) => ({
    title: `New committee opinion on ${ref}`,
    detail: 'A committee member has given their opinion.',
  }),
  APPEAL_RECEIVED: (ref) => ({
    title: `Appeal received on ${ref}`,
    detail: 'The reporter appealed the outcome. Review it and respond.',
  }),
};

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Ministry colours, as on the website.
const GREEN = '#00703c';
const DARK = '#002d18';
const MUTED = '#55606b';
const PAGE = '#f2f4f7';
const FONT = "'Segoe UI', Arial, Helvetica, sans-serif";

/**
 * The staff notification email: a green Ministry header, one card per update with a button to the
 * case, and a short confidentiality note. Tables and inline styles, so Outlook shows it as meant.
 */
export function renderNotificationEmail(input: {
  name: string;
  items: EmailItem[];
  appUrl: string | null;
}): RenderedEmail {
  const lines = input.items.map((item) => ({
    ...SAYS[item.kind](item.referenceNumber, WORD[item.reportKind]),
    link: item.link,
  }));
  const subject =
    lines.length === 1
      ? `${lines[0].title} | EthicsPoint`
      : `${lines.length} updates in EthicsPoint`;
  const signIn = input.appUrl ? `${input.appUrl}/login` : null;
  const logo = input.appUrl ? `${input.appUrl}/moa-logo.png` : null;

  const text = [
    `Hello ${input.name},`,
    '',
    ...lines.flatMap((line) => [
      line.title,
      line.detail,
      ...(line.link ? [`Open the case: ${line.link}`] : []),
      '',
    ]),
    'For confidentiality, this email does not say what the report is about. Sign in to see the details' +
      (signIn ? `: ${signIn}` : '.'),
    '',
    '--',
    'EthicsPoint and tip-offs, Ministry of Agriculture',
    'You get this email because you have a staff account in the system. Please do not reply to it.',
  ].join('\n');

  const cards = lines
    .map(
      (line) => `
          <tr><td style="padding:0 0 12px 0">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dbe5de;border-left:4px solid ${GREEN};border-radius:6px;background:#ffffff">
              <tr><td style="padding:16px 18px;font-family:${FONT}">
                <div style="font-size:16px;font-weight:700;color:${DARK};line-height:1.35">${escapeHtml(line.title)}</div>
                <div style="font-size:14px;color:${MUTED};line-height:1.5;padding-top:4px">${escapeHtml(line.detail)}</div>
                ${
                  line.link
                    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:14px"><tr><td style="background:${GREEN};border-radius:20px">
                  <a href="${escapeHtml(line.link)}" style="display:inline-block;padding:9px 20px;font-family:${FONT};font-size:14px;font-weight:600;color:#ffffff;text-decoration:none">Open the case</a>
                </td></tr></table>`
                    : ''
                }
              </td></tr>
            </table>
          </td></tr>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${PAGE}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE}">
    <tr><td align="center" style="padding:24px 12px">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
        <tr><td style="background:${GREEN};border-radius:8px 8px 0 0;padding:18px 24px">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            ${logo ? `<td style="padding-right:14px;vertical-align:middle"><img src="${escapeHtml(logo)}" width="44" height="44" alt="" style="display:block;border:0"></td>` : ''}
            <td style="vertical-align:middle;font-family:${FONT}">
              <div style="font-size:17px;font-weight:700;color:#ffffff">Ministry of Agriculture</div>
              <div style="font-size:13px;color:#d6ecdf">EthicsPoint and tip-offs</div>
            </td>
          </tr></table>
        </td></tr>
        <tr><td style="background:#ffffff;padding:24px;border-radius:0 0 8px 8px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="font-family:${FONT};font-size:15px;color:${DARK};padding-bottom:16px">Hello ${escapeHtml(input.name)},</td></tr>
            ${cards}
            <tr><td style="font-family:${FONT};font-size:13px;color:${MUTED};line-height:1.5;padding-top:8px">
              For confidentiality, this email does not say what the report is about.
              ${signIn ? `<a href="${escapeHtml(signIn)}" style="color:${GREEN};font-weight:600">Sign in</a> to see the details.` : 'Sign in to the system to see the details.'}
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:16px 24px;font-family:${FONT};font-size:12px;color:#7a858f;line-height:1.5;text-align:center">
          You get this email because you have a staff account in the EthicsPoint system.<br>Please do not reply to this email.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  return { subject, text, html };
}
