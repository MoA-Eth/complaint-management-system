import i18n from '@/i18n';
import {
  birrAmount,
  emptyForm,
  fileProblem,
  fromServerErrors,
  today,
  toRequest,
  validate,
  type ComplaintForm,
} from './form';

const t = i18n.t.bind(i18n);
const NOW = new Date('2026-12-19T09:00:00Z');

// A tip with "more details" answered, so every question applies.
const valid: ComplaintForm = {
  ...emptyForm('TIP'),
  wantsMore: 'yes',
  tipTypeIds: ['bribery-id'],
  workUnitId: 'finance-id',
  incidentStatus: 'ONGOING',
  description: 'The store keeper asks farmers for money before releasing fertilizer.',
  evidence: 'NO_EVIDENCE',
  hasWitnesses: 'no',
  reportedElsewhere: 'no',
  hasConflictOfInterest: 'no',
  anonymous: 'yes',
  declaredTruthful: true,
};

const file = (name: string, size = 1000) => new File([new Uint8Array(size)], name);

describe('validate', () => {
  it('accepts a complete anonymous report', () => {
    expect(validate(valid, t, NOW)).toEqual({});
  });

  it('needs only the description and declaration for a tip, even with more details opened', () => {
    expect(Object.keys(validate(emptyForm('TIP'), t, NOW)).sort()).toEqual([
      'declaredTruthful',
      'description',
    ]);
    expect(Object.keys(validate({ ...emptyForm('TIP'), wantsMore: 'yes' }, t, NOW)).sort()).toEqual(
      ['declaredTruthful', 'description'],
    );
  });

  it('needs the type, department, description, name and phone for a complaint', () => {
    expect(Object.keys(validate(emptyForm('COMPLAINT'), t, NOW)).sort()).toEqual([
      'complainantName',
      'complainantPhone',
      'declaredTruthful',
      'description',
      'tipTypeIds',
      'workUnitId',
    ]);
  });

  it('accepts "Other" instead of a listed kind, but then needs a description of it', () => {
    const other = { ...valid, tipTypeIds: [], otherSelected: true };
    expect(Object.keys(validate(other, t, NOW))).toEqual(['otherTipType']);
    expect(validate({ ...other, otherTipType: 'Selling donated seed' }, t, NOW)).toEqual({});
  });

  it('refuses a date after today in Addis Ababa', () => {
    expect(validate({ ...valid, occurredOn: '2026-12-19' }, t, NOW)).toEqual({});
    expect(validate({ ...valid, occurredOn: '2026-12-20' }, t, NOW)).toEqual({
      occurredOn: 'The date it happened cannot be in the future',
    });
  });

  it('needs a name and an Ethiopian mobile number in confidence; email is optional', () => {
    const confidential = { ...valid, anonymous: 'no' as const };
    expect(Object.keys(validate(confidential, t, NOW)).sort()).toEqual([
      'complainantName',
      'complainantPhone',
    ]);
    const filled = {
      ...confidential,
      complainantName: 'Abebe Kebede',
      complainantPhone: '0911234567',
    };
    expect(validate(filled, t, NOW)).toEqual({});
    expect(Object.keys(validate({ ...filled, complainantEmail: 'nope' }, t, NOW))).toEqual([
      'complainantEmail',
    ]);
  });

  it('checks the amount and the evidence files', () => {
    expect(Object.keys(validate({ ...valid, estimatedLoss: 'a lot' }, t, NOW))).toEqual([
      'estimatedLossBirr',
    ]);
    const withFiles = { ...valid, evidence: 'HAS_EVIDENCE' as const, files: [file('virus.exe')] };
    expect(validate(withFiles, t, NOW).files).toBe(
      'virus.exe is not one of these types: PDF, JPG, PNG, Word (.docx)',
    );
    // Files chosen before switching to "No" are not checked or sent.
    expect(validate({ ...withFiles, evidence: 'NO_EVIDENCE' }, t, NOW)).toEqual({});
  });
});

describe('fileProblem', () => {
  it('allows up to 5 files of the accepted kinds, each up to 10 MB', () => {
    expect(fileProblem([file('a.pdf'), file('b.JPG'), file('c.docx')], t)).toBeUndefined();
    expect(
      fileProblem(
        Array.from({ length: 6 }, (_, i) => file(`${i}.pdf`)),
        t,
      ),
    ).toBe('Attach up to 5 files');
    expect(fileProblem([file('empty.pdf', 0)], t)).toBe('empty.pdf is empty');
    expect(fileProblem([file('big.pdf', 10 * 1024 * 1024 + 1)], t)).toBe(
      'big.pdf is larger than 10 MB',
    );
  });
});

describe('birrAmount and today', () => {
  it('reads amounts the way people write them', () => {
    expect(birrAmount('1,250,000 ብር')).toBe('1250000');
    expect(birrAmount('50 000 birr')).toBe('50000');
    expect(birrAmount('99.50')).toBe('99.50');
    expect(birrAmount('-5')).toBeNull();
    expect(birrAmount('about 5000')).toBeNull();
  });

  it('uses the Addis Ababa calendar day', () => {
    // 22:30 UTC is already the next day in Addis Ababa (UTC+3).
    expect(today(new Date('2026-12-19T22:30:00Z'))).toBe('2026-12-20');
  });
});

describe('toRequest', () => {
  it('sends only the answers that apply, and never identity for an anonymous report', () => {
    const form: ComplaintForm = {
      ...valid,
      complainantName: 'Typed before choosing anonymous',
      reportedElsewhere: 'no',
      reportedElsewhereTo: 'left over',
      evidence: 'NO_EVIDENCE',
      evidenceNote: 'left over',
      files: [file('a.pdf')],
      estimatedLoss: '50,000',
      harmToPeople: true,
    };
    const { report, files } = toRequest(form, 'en');
    expect(report).toMatchObject({
      tipTypeIds: ['bribery-id'],
      isAnonymous: true,
      estimatedLossBirr: '50000',
      harmToPeople: true,
      harmToInstitution: false,
      declaredTruthful: true,
      preferredLanguage: 'en',
    });
    expect(report.complainantName).toBeUndefined();
    expect(report.reportedElsewhereTo).toBeUndefined();
    expect(report.evidenceNote).toBeUndefined();
    expect(files).toEqual([]);
  });

  it('sends name, phone and optional email for a confidential report, and the files', () => {
    const pdf = file('receipt.pdf');
    const { report, files } = toRequest(
      {
        ...valid,
        anonymous: 'no',
        complainantName: ' Abebe Kebede ',
        complainantPhone: '0911 23 45 67',
        evidence: 'HAS_EVIDENCE',
        files: [pdf],
      },
      'am',
    );
    expect(report).toMatchObject({
      isAnonymous: false,
      complainantName: 'Abebe Kebede',
      complainantPhone: '0911 23 45 67',
      preferredLanguage: 'am',
    });
    expect(report.complainantEmail).toBeUndefined();
    expect(files).toEqual([pdf]);
  });
});

describe('fromServerErrors', () => {
  it('keeps the first message per field, including list items, and drops unknown fields', () => {
    expect(
      fromServerErrors({
        'tipTypeIds.0': ['Choose from the list'],
        workUnitId: ['Choose where it happened from the list', 'second'],
        priority: ['property priority should not exist'],
      }),
    ).toEqual({
      tipTypeIds: 'Choose from the list',
      workUnitId: 'Choose where it happened from the list',
    });
  });
});
