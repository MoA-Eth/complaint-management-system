import type { TFunction } from 'i18next';
import {
  EVIDENCE_LIMITS,
  limitsText,
  type UploadLimits,
  type EvidenceOption,
  type IncidentStatus,
  type SubmitComplaintRequest,
} from '@/api/complaints';
import { isOneOf } from '@/lib/guards';

type YesNo = 'yes' | 'no' | null;

/** Form state. Text fields hold what was typed; choices are null until made. */
export interface ComplaintForm {
  // 1.1 Basic information
  tipTypeIds: string[];
  otherSelected: boolean;
  otherTipType: string;
  workUnitId: string | null;
  /** YYYY-MM-DD from the date input, or empty. */
  occurredOn: string;
  incidentStatus: IncidentStatus | null;
  // 1.2 Details
  description: string;
  suspectNames: string;
  suspectWorkUnitId: string | null;
  estimatedLoss: string;
  harmToInstitution: boolean;
  harmToPeople: boolean;
  otherHarm: string;
  // 1.3 Evidence and witnesses
  evidence: EvidenceOption | null;
  evidenceNote: string;
  files: File[];
  hasWitnesses: YesNo;
  // 1.4 Earlier reporting and conflict of interest
  reportedElsewhere: YesNo;
  reportedElsewhereTo: string;
  hasConflictOfInterest: YesNo;
  // 1.5 The reporter
  /** 'yes' = anonymous, 'no' = confidential (name and phone, kept confidential). */
  anonymous: YesNo;
  complainantName: string;
  complainantPhone: string;
  complainantEmail: string;
  declaredTruthful: boolean;
}

export const emptyForm: ComplaintForm = {
  tipTypeIds: [],
  otherSelected: false,
  otherTipType: '',
  workUnitId: null,
  occurredOn: '',
  incidentStatus: null,
  description: '',
  suspectNames: '',
  suspectWorkUnitId: null,
  estimatedLoss: '',
  harmToInstitution: false,
  harmToPeople: false,
  otherHarm: '',
  evidence: null,
  evidenceNote: '',
  files: [],
  hasWitnesses: null,
  reportedElsewhere: null,
  reportedElsewhereTo: '',
  hasConflictOfInterest: null,
  anonymous: null,
  complainantName: '',
  complainantPhone: '',
  complainantEmail: '',
  declaredTruthful: false,
};

/**
 * Field ids in the order they appear on the page; the error summary follows this order. They are
 * the API's field names, so its errors land on the right field.
 */
export const FIELD_ORDER = [
  'tipTypeIds',
  'otherTipType',
  'workUnitId',
  'occurredOn',
  'incidentStatus',
  'description',
  'suspectNames',
  'suspectWorkUnitId',
  'estimatedLossBirr',
  'otherHarm',
  'evidence',
  'evidenceNote',
  'files',
  'hasWitnesses',
  'reportedElsewhere',
  'reportedElsewhereTo',
  'hasConflictOfInterest',
  'isAnonymous',
  'complainantName',
  'complainantPhone',
  'complainantEmail',
  'declaredTruthful',
] as const;
export type FieldId = (typeof FIELD_ORDER)[number];
export type FormErrors = Partial<Record<FieldId, string>>;

export const LIMITS = {
  otherTipType: 200,
  description: 5000,
  suspectNames: 500,
  otherHarm: 300,
  evidenceNote: 1000,
  reportedElsewhereTo: 300,
};

/** Same rule as the API (backend/src/complaints/phone.ts). */
export const isEthiopianMobile = (value: string) =>
  /^(?:\+?251|0)?[79]\d{8}$/.test(value.replace(/[\s().-]/g, ''));

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/** "1,250,000 ብር" -> "1250000"; null when it is not an amount (same rule as the API). */
export function birrAmount(value: string): string | null {
  const cleaned = value.replace(/ብር|birr|etb/giu, '').replace(/[\s,]/gu, '');
  return /^\d{1,12}(\.\d{1,2})?$/.test(cleaned) ? cleaned : null;
}

/** Today in Addis Ababa, as YYYY-MM-DD (the API uses the same calendar). */
export function today(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa' }).format(now);
}

const extensionOf = (name: string) => name.slice(name.lastIndexOf('.')).toLowerCase();

/** The first problem with the chosen files, if any. The API checks the content again. */
export function fileProblem(
  files: File[],
  t: TFunction,
  limits: UploadLimits = EVIDENCE_LIMITS,
): string | undefined {
  const text = limitsText(limits);
  if (files.length > limits.files) return t('errors.filesTooMany', text);
  for (const file of files) {
    if (!isOneOf(limits.extensions, extensionOf(file.name)))
      return t('errors.fileType', { ...text, name: file.name });
    if (file.size === 0) return t('errors.fileEmpty', { name: file.name });
    if (file.size > limits.bytes) return t('errors.fileTooBig', { ...text, name: file.name });
  }
  return undefined;
}

const tooLong = (value: string, limit: number) => value.trim().length > limit;

export function validate(
  form: ComplaintForm,
  t: TFunction,
  now = new Date(),
  limits: UploadLimits = EVIDENCE_LIMITS,
): FormErrors {
  const errors: FormErrors = {};

  if (form.tipTypeIds.length === 0 && !form.otherSelected) errors.tipTypeIds = t('errors.tipTypes');
  if (form.otherSelected) {
    const other = form.otherTipType.trim();
    if (other.length < 2 || other.length > LIMITS.otherTipType)
      errors.otherTipType = t('errors.otherTipType');
  }
  if (!form.workUnitId) errors.workUnitId = t('errors.workUnit');
  if (form.occurredOn) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.occurredOn)) errors.occurredOn = t('errors.occurredOn');
    else if (form.occurredOn > today(now)) errors.occurredOn = t('errors.occurredOnFuture');
  }
  if (!form.incidentStatus) errors.incidentStatus = t('errors.incidentStatus');

  const description = form.description.trim();
  if (!description) errors.description = t('errors.descriptionRequired');
  else if (description.length < 20 || description.length > LIMITS.description)
    errors.description = t('errors.descriptionLength');
  if (tooLong(form.suspectNames, LIMITS.suspectNames))
    errors.suspectNames = t('errors.suspectNames');
  if (form.estimatedLoss.trim() && birrAmount(form.estimatedLoss) === null)
    errors.estimatedLossBirr = t('errors.estimatedLoss');
  if (tooLong(form.otherHarm, LIMITS.otherHarm)) errors.otherHarm = t('errors.otherHarm');

  if (!form.evidence) errors.evidence = t('errors.evidence');
  if (form.evidence !== 'NO_EVIDENCE' && tooLong(form.evidenceNote, LIMITS.evidenceNote))
    errors.evidenceNote = t('errors.evidenceNote');
  if (form.evidence === 'HAS_EVIDENCE') {
    const problem = fileProblem(form.files, t, limits);
    if (problem) errors.files = problem;
  }
  if (!form.hasWitnesses) errors.hasWitnesses = t('errors.hasWitnesses');

  if (!form.reportedElsewhere) errors.reportedElsewhere = t('errors.reportedElsewhere');
  if (
    form.reportedElsewhere === 'yes' &&
    tooLong(form.reportedElsewhereTo, LIMITS.reportedElsewhereTo)
  )
    errors.reportedElsewhereTo = t('errors.reportedElsewhereTo');
  if (!form.hasConflictOfInterest) errors.hasConflictOfInterest = t('errors.hasConflictOfInterest');

  if (!form.anonymous) errors.isAnonymous = t('errors.isAnonymous');
  if (form.anonymous === 'no') {
    const name = form.complainantName.trim();
    if (name.length < 2 || name.length > 150) errors.complainantName = t('errors.complainantName');
    if (!isEthiopianMobile(form.complainantPhone))
      errors.complainantPhone = t('errors.complainantPhone');
    const email = form.complainantEmail.trim();
    if (email && !isEmail(email)) errors.complainantEmail = t('errors.complainantEmail');
  }
  if (!form.declaredTruthful) errors.declaredTruthful = t('errors.declaredTruthful');
  return errors;
}

const optional = (value: string) => value.trim() || undefined;

/**
 * The API request for a valid form, and the files to send with it. Answers to follow-up questions
 * that no longer apply (and identity, for an anonymous report) are left out.
 */
export function toRequest(
  form: ComplaintForm,
  language: string,
): { report: SubmitComplaintRequest; files: File[] } {
  const hasEvidence = form.evidence === 'HAS_EVIDENCE';
  const report: SubmitComplaintRequest = {
    tipTypeIds: form.tipTypeIds,
    otherTipType: form.otherSelected ? optional(form.otherTipType) : undefined,
    workUnitId: form.workUnitId ?? '',
    occurredOn: form.occurredOn || undefined,
    incidentStatus: form.incidentStatus ?? 'COMPLETED',
    description: form.description.trim(),
    suspectNames: optional(form.suspectNames),
    suspectWorkUnitId: form.suspectWorkUnitId ?? undefined,
    estimatedLossBirr: birrAmount(form.estimatedLoss) ?? undefined,
    harmToInstitution: form.harmToInstitution,
    harmToPeople: form.harmToPeople,
    otherHarm: optional(form.otherHarm),
    evidence: form.evidence ?? 'NO_EVIDENCE',
    evidenceNote: form.evidence === 'NO_EVIDENCE' ? undefined : optional(form.evidenceNote),
    hasWitnesses: form.hasWitnesses === 'yes',
    reportedElsewhere: form.reportedElsewhere === 'yes',
    reportedElsewhereTo:
      form.reportedElsewhere === 'yes' ? optional(form.reportedElsewhereTo) : undefined,
    hasConflictOfInterest: form.hasConflictOfInterest === 'yes',
    isAnonymous: form.anonymous === 'yes',
    declaredTruthful: true,
    preferredLanguage: language === 'am' ? 'am' : 'en',
  };
  if (form.anonymous === 'no') {
    report.complainantName = form.complainantName.trim();
    report.complainantPhone = form.complainantPhone.trim();
    report.complainantEmail = optional(form.complainantEmail);
  }
  return { report, files: hasEvidence ? form.files : [] };
}

/** Maps API field errors onto form fields; "tipTypeIds.0" style keys go to their list. */
export function fromServerErrors(serverErrors: Record<string, string[]>): FormErrors {
  const errors: FormErrors = {};
  for (const [field, messages] of Object.entries(serverErrors)) {
    const id = field.split('.')[0];
    if (isOneOf(FIELD_ORDER, id) && messages[0] && !errors[id]) errors[id] = messages[0];
  }
  return errors;
}
