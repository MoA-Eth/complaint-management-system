import { describe, expect, it } from 'vitest';
import { mergeSubmissionRecipients } from './notifications.service.js';

describe('NotificationsService.submissionRecipients', () => {
  it('includes leaders and active case officers without duplicates', async () => {
    expect(
      mergeSubmissionRecipients(['team-lead', 'senior-manager'], [
        { id: 'case-officer' },
        { id: 'team-lead' },
      ]),
    ).toEqual([
      'team-lead',
      'senior-manager',
      'case-officer',
    ]);
  });
});
