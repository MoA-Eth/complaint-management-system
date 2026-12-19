import i18n from '@/i18n';
import { categoriesFixture } from '@/test/render';
import {
  emptyForm,
  fromServerErrors,
  isEthiopianMobile,
  toRequest,
  validate,
  type ComplaintForm,
} from './form';

const t = i18n.t.bind(i18n);
const valid: ComplaintForm = {
  ...emptyForm,
  categoryId: 'cat-service',
  subcategoryId: 'sub-delay',
  subject: 'Seed delivery delayed',
  description: 'The improved seed we paid for in March has still not been delivered.',
  region: 'OROMIA',
  anonymous: 'yes',
};

describe('complaint form', () => {
  it('accepts a complete anonymous complaint', () => {
    expect(validate(valid, categoriesFixture, t)).toEqual({});
  });

  it('asks for a subcategory only when the category has some', () => {
    expect(validate({ ...valid, subcategoryId: null }, categoriesFixture, t)).toHaveProperty(
      'subcategory',
    );
    expect(
      validate({ ...valid, categoryId: 'cat-other', subcategoryId: null }, categoriesFixture, t),
    ).toEqual({});
  });

  it('requires name, contact choice, phone and consent for SMS contact', () => {
    const errors = validate(
      { ...valid, anonymous: 'no', preferredContact: 'SMS' },
      categoriesFixture,
      t,
    );
    expect(Object.keys(errors).sort()).toEqual([
      'complainantName',
      'complainantPhone',
      'smsConsent',
    ]);
  });

  it('checks length limits after trimming', () => {
    const errors = validate(
      { ...valid, subject: '  Hi  ', description: 'Too short' },
      categoriesFixture,
      t,
    );
    expect(errors.subject).toBe('The title must be between 5 and 200 characters');
    expect(errors.description).toBe('The description must be between 20 and 5,000 characters');
  });

  it('recognises Ethiopian mobile numbers like the API does', () => {
    expect(isEthiopianMobile('0911 23 45 67')).toBe(true);
    expect(isEthiopianMobile('+251711234567')).toBe(true);
    expect(isEthiopianMobile('0111234567')).toBe(false);
  });

  it('sends the subcategory as the category, and no identity when anonymous', () => {
    const request = toRequest({ ...valid, complainantName: 'Left over' }, categoriesFixture, 'en');
    expect(request).toEqual({
      categoryId: 'sub-delay',
      subject: 'Seed delivery delayed',
      description: valid.description,
      region: 'OROMIA',
      locationDetail: undefined,
      relatedOffice: undefined,
      isAnonymous: true,
      preferredLanguage: 'en',
    });
  });

  it('sends only the contact details the chosen method needs', () => {
    const request = toRequest(
      {
        ...valid,
        anonymous: 'no',
        complainantName: ' Abebe Kebede ',
        preferredContact: 'EMAIL',
        complainantEmail: 'abebe@example.com',
        complainantPhone: '0911234567',
        smsConsent: true,
      },
      categoriesFixture,
      'en',
    );
    expect(request).toMatchObject({
      complainantName: 'Abebe Kebede',
      preferredContact: 'EMAIL',
      complainantEmail: 'abebe@example.com',
    });
    expect(request).not.toHaveProperty('complainantPhone');
    expect(request).not.toHaveProperty('smsConsent');
  });

  it('puts a server category error on the subcategory question when it is shown', () => {
    expect(
      fromServerErrors({ categoryId: ['Choose'], unknownField: ['x'] }, valid, categoriesFixture),
    ).toEqual({
      subcategory: 'Choose',
    });
  });
});
