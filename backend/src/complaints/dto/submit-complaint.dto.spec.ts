import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { toFieldErrors } from '../../common/validation.js';
import { SubmitComplaintDto } from './submit-complaint.dto.js';

const base = {
  tipTypeIds: ['0193f5a2-7c4e-7000-8000-000000000001'],
  workUnitId: '0193f5a2-7c4e-7000-8000-000000000002',
  incidentStatus: 'ONGOING',
  description: 'Fertilizer meant for farmers is being sold privately from the depot.',
  evidence: 'NO_EVIDENCE',
  hasWitnesses: false,
  reportedElsewhere: false,
  hasConflictOfInterest: false,
  declaredTruthful: true,
};

async function errorsFor(body: Record<string, unknown>) {
  const dto = plainToInstance(SubmitComplaintDto, body);
  return { dto, errors: toFieldErrors(await validate(dto, { whitelist: true })) };
}

describe('SubmitComplaintDto', () => {
  it('accepts an anonymous report without identity', async () => {
    const { errors } = await errorsFor({ ...base, isAnonymous: true });
    expect(errors).toEqual({});
  });

  it('requires a name and phone for a confidential report; email is optional', async () => {
    const missing = await errorsFor({ ...base, isAnonymous: false });
    expect(Object.keys(missing.errors).sort()).toEqual(['complainantName', 'complainantPhone']);

    const ok = await errorsFor({
      ...base,
      isAnonymous: false,
      complainantName: 'Abebe Kebede',
      complainantPhone: '0911 23 45 67',
    });
    expect(ok.errors).toEqual({});
    expect(ok.dto.complainantPhone).toBe('+251911234567');

    const badEmail = await errorsFor({
      ...base,
      isAnonymous: false,
      complainantName: 'Abebe Kebede',
      complainantPhone: '0911234567',
      complainantEmail: 'not-an-email',
    });
    expect(Object.keys(badEmail.errors)).toEqual(['complainantEmail']);
  });

  it('requires the declaration to be confirmed', async () => {
    const { errors } = await errorsFor({ ...base, isAnonymous: true, declaredTruthful: false });
    expect(errors.declaredTruthful).toEqual([
      'Confirm that the information you have given is true',
    ]);
  });

  it('reads amounts written with birr and thousands separators', async () => {
    const { dto, errors } = await errorsFor({
      ...base,
      isAnonymous: true,
      estimatedLossBirr: '1,250,000 ብር',
    });
    expect(errors).toEqual({});
    expect(dto.estimatedLossBirr).toBe(1250000);

    const bad = await errorsFor({ ...base, isAnonymous: true, estimatedLossBirr: 'a lot' });
    expect(Object.keys(bad.errors)).toEqual(['estimatedLossBirr']);
  });

  it('accepts only real calendar dates', async () => {
    const bad = await errorsFor({ ...base, isAnonymous: true, occurredOn: '2026-02-30' });
    expect(Object.keys(bad.errors)).toEqual(['occurredOn']);
    const ok = await errorsFor({ ...base, isAnonymous: true, occurredOn: '2026-02-28' });
    expect(ok.errors).toEqual({});
  });

  it('trims answers and treats blank optional answers as missing', async () => {
    const { dto, errors } = await errorsFor({
      ...base,
      description: `   ${base.description}   `,
      suspectNames: '   ',
      isAnonymous: true,
    });
    expect(errors).toEqual({});
    expect(dto.description).toBe(base.description);
    expect(dto.suspectNames).toBeUndefined();
  });

  it('reports every missing answer with a plain-language message', async () => {
    const { errors } = await errorsFor({ description: 'Too short' });
    expect(Object.keys(errors).sort()).toEqual([
      'declaredTruthful',
      'description',
      'evidence',
      'hasConflictOfInterest',
      'hasWitnesses',
      'incidentStatus',
      'isAnonymous',
      'reportedElsewhere',
      'tipTypeIds',
      'workUnitId',
    ]);
    expect(errors.description).toEqual(['The description must be between 20 and 5,000 characters']);
  });
});
