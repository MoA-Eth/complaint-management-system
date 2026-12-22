import type { StaffPrincipal } from '../auth/auth.decorators.js';
import { ACTION_RULES, canTake, type CaseState } from './workflow.js';

const actor = (role: StaffPrincipal['role'], id = 'staff'): StaffPrincipal => ({
  id,
  email: `${id}@moa.test`,
  fullName: id,
  role,
  permissions: [],
  workUnitId: null,
  mustChangePassword: false,
  sessionId: 'session',
  sessionExpiresAt: new Date(),
});

const state = (overrides: Partial<CaseState> = {}): CaseState => ({
  status: 'UNDER_INVESTIGATION',
  assigneeId: 'caseOfficer',
  responsibleUnitId: null,
  infoRequest: null,
  decidedAt: null,
  appealedAt: null,
  appealResponse: null,
  ...overrides,
});

describe('nine-status case workflow', () => {
  it('tracks information requests without changing the investigation status', () => {
    const caseOfficer = actor('CASE_OFFICER', 'caseOfficer');

    expect(ACTION_RULES.await_info.to).toBe('UNDER_INVESTIGATION');
    expect(canTake(caseOfficer, state(), 'await_info')).toBe(true);
    expect(canTake(caseOfficer, state({ infoRequest: 'Send the receipt' }), 'await_info')).toBe(
      false,
    );
    expect(canTake(caseOfficer, state(), 'resume')).toBe(false);
    expect(canTake(caseOfficer, state({ infoRequest: 'Send the receipt' }), 'resume')).toBe(true);
  });

  it('sends proposals directly to senior managers and requires a recorded decision to resolve', () => {
    const seniorManager = actor('SENIOR_MANAGER');
    const manager = actor('TEAM_LEAD');

    expect(ACTION_RULES.propose.to).toBe('AWAITING_DECISION');
    expect(canTake(manager, state({ status: 'AWAITING_DECISION' }), 'forward')).toBe(false);
    expect(canTake(seniorManager, state({ status: 'AWAITING_DECISION' }), 'decide')).toBe(true);
    expect(
      canTake(
        seniorManager,
        state({ status: 'AWAITING_DECISION', decidedAt: new Date() }),
        'decide',
      ),
    ).toBe(false);
    expect(canTake(manager, state({ status: 'AWAITING_DECISION' }), 'resolve')).toBe(false);
    expect(
      canTake(manager, state({ status: 'AWAITING_DECISION', decidedAt: new Date() }), 'resolve'),
    ).toBe(true);
  });

  it('allows an appeal response only while an appeal is pending', () => {
    const manager = actor('TEAM_LEAD');
    const pendingAppeal = state({ status: 'CLOSED', appealedAt: new Date() });

    expect(canTake(manager, pendingAppeal, 'uphold_appeal')).toBe(true);
    expect(
      canTake(
        manager,
        state({ ...pendingAppeal, appealResponse: 'Outcome upheld' }),
        'uphold_appeal',
      ),
    ).toBe(false);
    expect(canTake(manager, state({ status: 'CLOSED' }), 'uphold_appeal')).toBe(false);
  });
});
