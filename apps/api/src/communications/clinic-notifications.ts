import { NotificationType, Prisma } from '@prisma/client';

const patientNotices = {
  APPOINTMENT_APPROVED: [NotificationType.APPOINTMENT, 'Appointment approved', 'The clinic approved your appointment.'],
  APPOINTMENT_CANCELLED: [NotificationType.APPOINTMENT, 'Appointment cancelled', 'The clinic cancelled your appointment.'],
  APPOINTMENT_RESCHEDULED: [NotificationType.APPOINTMENT, 'Appointment rescheduled', 'The clinic changed your appointment time.'],
  CLEARANCE_CLEARED: [NotificationType.CLEARANCE, 'Medical clearance approved', 'Your medical clearance has been approved.', '/clearances'],
  CLEARANCE_REJECTED: [NotificationType.CLEARANCE, 'Clearance application rejected', 'Open Clearances to view the clinic’s decision.', '/clearances'],
  EVIDENCE_REJECTED: [NotificationType.REQUIREMENT, 'Requirement evidence rejected', 'Open Requirement submissions to view the reason and submit replacement evidence.', '/requirements/submissions'],
  MEDICAL_CERTIFICATE_ISSUED: [NotificationType.OTHER, 'Medical certificate issued', 'The clinic issued your certificate. It will appear in your portal once the clinic sends it.'],
} as const;

export async function notifyPatient(
  client: Prisma.TransactionClient,
  patientId: string,
  event: keyof typeof patientNotices,
  entityId: string,
  scheduledAt?: Date,
) {
  const user = await client.user.findFirst({
    where: { patientId, status: 'ACTIVE', deletedAt: null },
    select: { id: true },
  });
  if (!user) return;
  const [type, title, body, href] = patientNotices[event];
  const appointmentTime = scheduledAt?.toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
  await client.notification.create({ data: {
    userId: user.id, type, title,
    body: appointmentTime ? `${body} Appointment time: ${appointmentTime} (Philippine time).` : body,
    metadata: {
      event, entityId,
      ...(href ? { href } : {}),
      ...(scheduledAt ? { scheduledAt: scheduledAt.toISOString() } : {}),
    },
  } });
}

export function notifyAccount(client: Prisma.TransactionClient, userId: string, event: 'EMAIL_VERIFIED' | 'PASSWORD_RESET') {
  const verified = event === 'EMAIL_VERIFIED';
  return client.notification.create({ data: {
    userId, type: NotificationType.SYSTEM, metadata: { event },
    title: verified ? 'Account verified' : 'Password reset',
    body: verified
      ? 'Your account has been verified.'
      : 'Your password was reset. Contact the clinic administrator if you did not make this change.',
  } });
}
