import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { toFieldErrors } from '../../common/validation.js';
import { SubmitComplaintDto } from './submit-complaint.dto.js';

const base = {
  categoryId: '0193f5a2-7c4e-7000-8000-000000000001',
  subject: 'Seed delivery delayed',
  description: 'The improved seed we paid for in March has still not been delivered.',
  region: 'OROMIA',
};

async function errorsFor(body: Record<string, unknown>) {
  const dto = plainToInstance(SubmitComplaintDto, body);
  return { dto, errors: toFieldErrors(await validate(dto, { whitelist: true })) };
}

describe('SubmitComplaintDto', () => {
  it('accepts an anonymous complaint without contact details', async () => {
    const { errors } = await errorsFor({ ...base, isAnonymous: true });
    expect(errors).toEqual({});
  });

  it('requires a name and a contact choice when not anonymous', async () => {
    const { errors } = await errorsFor({ ...base, isAnonymous: false });
    expect(Object.keys(errors).sort()).toEqual(['complainantName', 'preferredContact']);
  });

  it('requires a valid phone and SMS consent for SMS contact, and normalizes the number', async () => {
    const missing = await errorsFor({
      ...base,
      isAnonymous: false,
      complainantName: 'Abebe Kebede',
      preferredContact: 'SMS',
    });
    expect(Object.keys(missing.errors).sort()).toEqual(['complainantPhone', 'smsConsent']);

    const ok = await errorsFor({
      ...base,
      isAnonymous: false,
      complainantName: 'Abebe Kebede',
      preferredContact: 'SMS',
      complainantPhone: '0911 23 45 67',
      smsConsent: true,
    });
    expect(ok.errors).toEqual({});
    expect(ok.dto.complainantPhone).toBe('+251911234567');
  });

  it('requires an email address for email contact', async () => {
    const { errors } = await errorsFor({
      ...base,
      isAnonymous: false,
      complainantName: 'Abebe Kebede',
      preferredContact: 'EMAIL',
      complainantEmail: 'not-an-email',
    });
    expect(Object.keys(errors)).toEqual(['complainantEmail']);
  });

  it('trims answers and treats blank optional answers as missing', async () => {
    const { dto, errors } = await errorsFor({
      ...base,
      subject: '   Seed delivery delayed   ',
      locationDetail: '   ',
      isAnonymous: true,
    });
    expect(errors).toEqual({});
    expect(dto.subject).toBe('Seed delivery delayed');
    expect(dto.locationDetail).toBeUndefined();
  });

  it('reports every problem with a plain-language message', async () => {
    const { errors } = await errorsFor({ subject: 'Hi', region: 'MARS' });
    expect(Object.keys(errors).sort()).toEqual([
      'categoryId',
      'description',
      'isAnonymous',
      'region',
      'subject',
    ]);
    expect(errors.subject).toEqual(['The title must be between 5 and 200 characters']);
  });
});
