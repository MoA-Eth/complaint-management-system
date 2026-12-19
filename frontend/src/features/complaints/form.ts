import type { TFunction } from 'i18next';
import type { Category, ContactMethod, RegionCode, SubmitComplaintRequest } from '@/api/complaints';
import { isOneOf } from '@/lib/guards';

/** Form state. Text fields hold what was typed; choices are null until made. */
export interface ComplaintForm {
  categoryId: string | null;
  subcategoryId: string | null;
  subject: string;
  description: string;
  region: RegionCode | null;
  locationDetail: string;
  relatedOffice: string;
  /** 'no' = give details, 'yes' = anonymous. */
  anonymous: 'yes' | 'no' | null;
  complainantName: string;
  preferredContact: ContactMethod | null;
  complainantPhone: string;
  complainantEmail: string;
  smsConsent: boolean;
}

export const emptyForm: ComplaintForm = {
  categoryId: null,
  subcategoryId: null,
  subject: '',
  description: '',
  region: null,
  locationDetail: '',
  relatedOffice: '',
  anonymous: null,
  complainantName: '',
  preferredContact: null,
  complainantPhone: '',
  complainantEmail: '',
  smsConsent: false,
};

/** Field ids in the order they appear on the page; the error summary follows this order. */
export const FIELD_ORDER = [
  'categoryId',
  'subcategory',
  'subject',
  'description',
  'region',
  'locationDetail',
  'relatedOffice',
  'isAnonymous',
  'complainantName',
  'preferredContact',
  'complainantPhone',
  'complainantEmail',
  'smsConsent',
] as const;
export type FieldId = (typeof FIELD_ORDER)[number];
export type FormErrors = Partial<Record<FieldId, string>>;

export const LIMITS = { subject: 200, description: 5000, locationDetail: 300, relatedOffice: 200 };

/** Same rule as the API (backend/src/complaints/phone.ts). */
export const isEthiopianMobile = (value: string) =>
  /^(?:\+?251|0)?[79]\d{8}$/.test(value.replace(/[\s().-]/g, ''));

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/** The category the complaint is filed against: the subcategory when the category has any. */
export function filingCategoryId(form: ComplaintForm, categories: Category[]): string | null {
  const category = categories.find((c) => c.id === form.categoryId);
  if (!category) return null;
  return category.children.length > 0 ? form.subcategoryId : category.id;
}

export function validate(form: ComplaintForm, categories: Category[], t: TFunction): FormErrors {
  const errors: FormErrors = {};
  const subject = form.subject.trim();
  const description = form.description.trim();

  if (!form.categoryId) errors.categoryId = t('errors.categoryId');
  else if (!filingCategoryId(form, categories)) errors.subcategory = t('errors.subcategory');

  if (!subject) errors.subject = t('errors.subjectRequired');
  else if (subject.length < 5 || subject.length > LIMITS.subject)
    errors.subject = t('errors.subjectLength');

  if (!description) errors.description = t('errors.descriptionRequired');
  else if (description.length < 20 || description.length > LIMITS.description)
    errors.description = t('errors.descriptionLength');

  if (!form.region) errors.region = t('errors.region');
  if (form.locationDetail.trim().length > LIMITS.locationDetail)
    errors.locationDetail = t('errors.locationDetail');
  if (form.relatedOffice.trim().length > LIMITS.relatedOffice)
    errors.relatedOffice = t('errors.relatedOffice');

  if (!form.anonymous) errors.isAnonymous = t('errors.isAnonymous');
  if (form.anonymous === 'no') {
    if (form.complainantName.trim().length < 2)
      errors.complainantName = t('errors.complainantName');
    if (!form.preferredContact) errors.preferredContact = t('errors.preferredContact');
    if (form.preferredContact === 'SMS') {
      if (!isEthiopianMobile(form.complainantPhone))
        errors.complainantPhone = t('errors.complainantPhone');
      if (!form.smsConsent) errors.smsConsent = t('errors.smsConsent');
    }
    if (form.preferredContact === 'EMAIL' && !isEmail(form.complainantEmail.trim()))
      errors.complainantEmail = t('errors.complainantEmail');
  }
  return errors;
}

const optional = (value: string) => value.trim() || undefined;

/** The API request for a valid form. Only sends contact details the chosen method needs. */
export function toRequest(
  form: ComplaintForm,
  categories: Category[],
  language: string,
): SubmitComplaintRequest {
  const base: SubmitComplaintRequest = {
    categoryId: filingCategoryId(form, categories) ?? '',
    subject: form.subject.trim(),
    description: form.description.trim(),
    region: form.region!,
    locationDetail: optional(form.locationDetail),
    relatedOffice: optional(form.relatedOffice),
    isAnonymous: form.anonymous === 'yes',
    preferredLanguage: language === 'am' ? 'am' : 'en',
  };
  if (form.anonymous === 'yes') return base;
  return {
    ...base,
    complainantName: form.complainantName.trim(),
    preferredContact: form.preferredContact ?? 'NONE',
    ...(form.preferredContact === 'SMS' && {
      complainantPhone: form.complainantPhone.trim(),
      smsConsent: form.smsConsent,
    }),
    ...(form.preferredContact === 'EMAIL' && { complainantEmail: form.complainantEmail.trim() }),
  };
}

/** Maps API field errors onto form fields (a category error belongs to the subcategory when shown). */
export function fromServerErrors(
  serverErrors: Record<string, string[]>,
  form: ComplaintForm,
  categories: Category[],
): FormErrors {
  const errors: FormErrors = {};
  const hasChildren = Boolean(categories.find((c) => c.id === form.categoryId)?.children.length);
  for (const [field, messages] of Object.entries(serverErrors)) {
    const id = field === 'categoryId' && hasChildren ? 'subcategory' : field;
    if (isOneOf(FIELD_ORDER, id) && messages[0]) errors[id] = messages[0];
  }
  return errors;
}
