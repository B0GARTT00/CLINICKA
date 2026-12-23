import { EvidenceSubmissionStateMachine } from './evidence-state-machine';
import { EvidenceStatus } from './evidence-transitions';

describe('EvidenceSubmissionStateMachine persistence', () => {
  const prisma = {
    requirementSubmission: { findUnique: jest.fn(), update: jest.fn() },
    user: { findFirst: jest.fn() },
    notification: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const audit = { record: jest.fn() };
  const machine = new EvidenceSubmissionStateMachine(prisma as never, audit as never);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((operation: (client: typeof prisma) => unknown) => operation(prisma));
    prisma.requirementSubmission.findUnique.mockResolvedValue({ id: 'submission-1', status: 'SUBMITTED', statusHistory: [] });
    prisma.requirementSubmission.update.mockResolvedValue({ id: 'submission-1', status: 'VERIFIED' });
    audit.record.mockResolvedValue({});
  });

  it('notifies only the linked patient when evidence is rejected', async () => {
    prisma.requirementSubmission.findUnique.mockResolvedValue({ patientId: 'patient-1', status: 'SUBMITTED', statusHistory: [] });
    prisma.requirementSubmission.update.mockResolvedValue({ id: 'submission-1', status: 'REJECTED' });
    prisma.user.findFirst.mockResolvedValue({ id: 'portal-user' });
    await machine.transition('submission-1', EvidenceStatus.REJECTED, 'reviewer-1', { notes: 'Private reason' });
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { patientId: 'patient-1', status: 'ACTIVE', deletedAt: null }, select: { id: true },
    });
    expect(prisma.notification.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      userId: 'portal-user', body: expect.not.stringContaining('Private reason'),
      metadata: { event: 'EVIDENCE_REJECTED', entityId: 'submission-1', href: '/requirements/submissions' },
    }) });
  });

  it('persists reviewer, notes, timestamp, and status history on approval', async () => {
    await machine.transition('submission-1', EvidenceStatus.VERIFIED, 'reviewer-1', { notes: 'Evidence is complete.' });

    expect(prisma.requirementSubmission.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        status: EvidenceStatus.VERIFIED,
        reviewerId: 'reviewer-1',
        notes: 'Evidence is complete.',
        reviewedAt: expect.any(Date),
        statusHistory: [expect.objectContaining({ from: 'SUBMITTED', to: 'VERIFIED', actorId: 'reviewer-1' })],
      }),
    }));
  });
});
