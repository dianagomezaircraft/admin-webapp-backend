import { ClaimStatus, ClaimType, Prisma } from '@prisma/client';
import { ApiClaimStatus, ApiClaimType, ClaimFormInput } from '../validators/claim.validator';
import { messageStatusToApi } from './message-status';

export type ClaimAudience = 'client' | 'arts';

export const typeToApi: Record<ClaimType, ApiClaimType> = {
  INCIDENT: 'incident',
  MAJOR_LOSS: 'majorLoss',
  INJURIES: 'injuries',
  LIABILITY: 'liability',
};

export const typeFromApi: Record<ApiClaimType, ClaimType> = {
  incident: 'INCIDENT',
  majorLoss: 'MAJOR_LOSS',
  injuries: 'INJURIES',
  liability: 'LIABILITY',
};

export const typePrefix: Record<ClaimType, string> = {
  INCIDENT: 'IN',
  MAJOR_LOSS: 'ML',
  INJURIES: 'IJ',
  LIABILITY: 'LB',
};

export function formatClaimReference(type: ClaimType, year: number, sequence: number) {
  const seq = sequence < 1000 ? String(sequence).padStart(3, '0') : String(sequence);
  return `${typePrefix[type]}-${year}-${seq}`;
}

export const statusToApi: Record<ClaimStatus, ApiClaimStatus> = {
  OPEN: 'open',
  IN_REVIEW: 'inReview',
  AWAITING_YOU: 'awaitingYou',
  SETTLED: 'settled',
  CLOSED: 'closed',
};

export const statusFromApi: Record<ApiClaimStatus, ClaimStatus> = {
  open: 'OPEN',
  inReview: 'IN_REVIEW',
  awaitingYou: 'AWAITING_YOU',
  settled: 'SETTLED',
  closed: 'CLOSED',
};

export const statusLabel: Record<ClaimStatus, string> = {
  OPEN: 'Open',
  IN_REVIEW: 'In review',
  AWAITING_YOU: 'Awaiting you',
  SETTLED: 'Settled',
  CLOSED: 'Closed',
};

export const FALLBACK_VISIBLE: Record<ClaimStatus, { code: string; label: string; sortOrder: number }> = {
  OPEN: { code: 'received', label: 'Recibido', sortOrder: 0 },
  IN_REVIEW: { code: 'in_review', label: 'En revisión', sortOrder: 1 },
  AWAITING_YOU: { code: 'in_review', label: 'En revisión', sortOrder: 1 },
  SETTLED: { code: 'resolved', label: 'Resuelto', sortOrder: 2 },
  CLOSED: { code: 'resolved', label: 'Resuelto', sortOrder: 2 },
};

export const ALLOWED_TRANSITIONS: Record<ClaimStatus, ClaimStatus[]> = {
  OPEN: ['IN_REVIEW'],
  IN_REVIEW: ['AWAITING_YOU', 'SETTLED', 'CLOSED'],
  AWAITING_YOU: ['IN_REVIEW', 'SETTLED', 'CLOSED'],
  SETTLED: ['CLOSED'],
  CLOSED: [],
};

export const INTERNAL_NOTE_MAX_LENGTH = 2000;

export type VisibleStatus = { code: string; label: string };

const mappingCache = new Map<ClaimStatus, VisibleStatus>();

export function setStatusMappingCache(
  rows: Array<{ internalStatus: ClaimStatus; visibleCode: string; visibleLabel: string }>
) {
  mappingCache.clear();
  for (const row of rows) {
    mappingCache.set(row.internalStatus, { code: row.visibleCode, label: row.visibleLabel });
  }
}

export function visibleStatus(internal: ClaimStatus): VisibleStatus {
  return mappingCache.get(internal) ?? FALLBACK_VISIBLE[internal];
}

export function visibleStatusesForCode(code: string): ClaimStatus[] {
  const statuses = (Object.keys(FALLBACK_VISIBLE) as ClaimStatus[]).filter((status) => {
    const mapped = mappingCache.get(status) ?? FALLBACK_VISIBLE[status];
    return mapped.code === code || mapped.label.toLowerCase() === code.toLowerCase();
  });
  return statuses;
}

export function portalClaimUrl(claimId: string) {
  const base = (
    process.env.FRONTEND_URL || 'https://admin-webapp-frontend-five.vercel.app'
  ).replace(/\/$/, '');
  return `${base}/dashboard/claims/${claimId}`;
}

export function formatClaimTimestamp(date: Date, timeZone = 'America/Bogota') {
  const parts = new Intl.DateTimeFormat('es-CO', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')} (${timeZone})`;
}

export function shouldRetryEmail(attempts: number, maxAttempts = 3) {
  return attempts < maxAttempts;
}

export function emailRetryDelayMs(attempt: number) {
  return 1000 * 2 ** Math.max(0, attempt - 1);
}

export function formToClaimData(input: ClaimFormInput) {
  return {
    type: typeFromApi[input.type],
    fullName: input.fullName,
    airlineLabel: input.airline,
    reporterEmail: input.email,
    reporterPhone: input.phone,
    incidentDate: input.date,
    incidentTime: input.time,
    location: input.location,
    policyNumber: input.policyNumber ?? null,
    category: input.category ?? null,
    registration: input.registration ?? null,
    aircraftType: input.aircraftType ?? null,
    flightNumber: input.flightNumber ?? null,
    flightPhase: input.flightPhase ?? null,
    aircraftStatus: input.aircraftStatus ?? null,
    description: input.description ?? null,
    estimatedAmount: input.estimatedAmount ?? null,
    damageOccurred: input.damageOccurred ?? null,
    damageDescription: input.damageDescription ?? null,
    injuriesOccurred: input.injuriesOccurred ?? null,
    injuriesText: input.injuriesText ?? null,
    thirdPartyInvolved: input.thirdPartyInvolved ?? null,
    thirdPartyName: input.thirdPartyName ?? null,
    thirdPartyType: input.thirdPartyType ?? null,
    thirdPartyContact: input.thirdPartyContact ?? null,
    theirInsurer: input.theirInsurer ?? null,
    authoritiesNotified: input.authoritiesNotified ?? null,
    authorityRef: input.authorityRef ?? null,
    injuredName: input.injuredName ?? null,
    injuredRole: input.injuredRole ?? null,
    numberInjured: input.numberInjured ?? null,
    severity: input.severity ?? null,
    medicalAttention: input.medicalAttention ?? null,
    hospital: input.hospital ?? null,
    witnesses: input.witnesses ?? null,
    claimDamage: input.claimDamage ?? null,
    amountClaimed: input.amountClaimed ?? null,
    writtenClaim: input.writtenClaim ?? null,
    legalAction: input.legalAction ?? null,
    lawyer: input.lawyer ?? null,
  };
}

type EventRow = {
  id: string;
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus;
  status: ClaimStatus | null;
  title: string;
  createdAt: Date;
  createdBy?: { id: string; firstName: string; lastName: string; email: string } | null;
  assignedAgent?: { id: string; name: string | null; email: string } | null;
};

type NoteRow = {
  id: string;
  eventId: string | null;
  body: string;
  createdAt: Date;
  createdBy?: { id: string; firstName: string; lastName: string; email: string } | null;
};

export type ClaimWithRelations = Prisma.ClaimGetPayload<{
  include: {
    attachments: true;
    events: {
      include: {
        createdBy: { select: { id: true; firstName: true; lastName: true; email: true } };
        assignedAgent: { select: { id: true; name: true; email: true } };
      };
    };
    internalNotes: { include: { createdBy: { select: { id: true; firstName: true; lastName: true; email: true } } } };
    messages: true;
    airline: { select: { id: true; name: true; code: true } };
    reporter: { select: { id: true; firstName: true; lastName: true; email: true } };
    assignedTo: { select: { id: true; name: true; email: true } };
  };
}>;

function actorName(user?: { firstName: string; lastName: string; email: string } | null) {
  if (!user) return null;
  return `${user.firstName} ${user.lastName}`.trim() || user.email;
}

export function serializeClaim(
  claim: ClaimWithRelations,
  options: { audience: ClaimAudience } = { audience: 'client' }
) {
  const arts = options.audience === 'arts';
  const visible = visibleStatus(claim.status);

  const events = ([...(claim.events ?? [])] as EventRow[])
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .filter((event) => {
      if (arts) return true;
      if (event.title === 'Agent assigned') return false;
      const fromVisible = event.fromStatus ? visibleStatus(event.fromStatus).code : null;
      const toVisible = visibleStatus(event.toStatus).code;
      return fromVisible !== toVisible;
    })
    .map((event) => {
      const toVisible = visibleStatus(event.toStatus);
      const fromVisible = event.fromStatus ? visibleStatus(event.fromStatus) : null;
      const note = arts
        ? (claim.internalNotes ?? []).find((item) => item.eventId === event.id)
        : undefined;
      return {
        id: event.id,
        fromVisibleStatus: fromVisible,
        toVisibleStatus: toVisible,
        createdAt: event.createdAt.toISOString(),
        createdBy: actorName(event.createdBy),
        ...(arts
          ? {
              fromStatus: event.fromStatus ? statusToApi[event.fromStatus] : null,
              toStatus: statusToApi[event.toStatus],
              title: event.title,
              createdByUser: event.createdBy ?? null,
              ...(event.assignedAgent
                ? {
                    assignedAgent: {
                      id: event.assignedAgent.id,
                      name: event.assignedAgent.name || event.assignedAgent.email,
                    },
                  }
                : {}),
              internalNote: note
                ? {
                    id: note.id,
                    body: note.body,
                    createdAt: note.createdAt.toISOString(),
                    createdBy: actorName(note.createdBy),
                  }
                : null,
            }
          : {}),
      };
    });

  const attachments = (claim.attachments ?? []).map((file) => ({
    id: file.id,
    name: file.name,
    sizeLabel: file.sizeLabel,
    mimeType: file.mimeType,
    isPhoto: file.isPhoto,
  }));

  return {
    id: claim.id,
    number: claim.number,
    claimReference: claim.number,
    type: typeToApi[claim.type],
    visibleStatus: visible,
    reportedAt: claim.createdAt.toISOString(),
    lossDate: claim.incidentDate.toISOString(),
    registration: claim.registration,
    aircraftType: claim.aircraftType,
    location: claim.location,
    cause: claim.description,
    damage: claim.damageDescription || claim.claimDamage,
    reporterName: claim.fullName,
    reporterEmail: claim.reporterEmail,
    fields: {
      airline: claim.airlineLabel,
      phone: claim.reporterPhone,
      time: claim.incidentTime,
      policyNumber: claim.policyNumber ?? '',
      category: claim.category ?? '',
      flightNumber: claim.flightNumber ?? '',
      flightPhase: claim.flightPhase ?? '',
      aircraftStatus: claim.aircraftStatus ?? '',
      estimatedAmount: claim.estimatedAmount ?? '',
      injuredName: claim.injuredName ?? '',
      injuredRole: claim.injuredRole ?? '',
      numberInjured: claim.numberInjured ?? '',
      severity: claim.severity ?? '',
      hospital: claim.hospital ?? '',
      witnesses: claim.witnesses ?? '',
      thirdPartyName: claim.thirdPartyName ?? '',
      thirdPartyType: claim.thirdPartyType ?? '',
      thirdPartyContact: claim.thirdPartyContact ?? '',
      theirInsurer: claim.theirInsurer ?? '',
      amountClaimed: claim.amountClaimed ?? '',
      lawyer: claim.lawyer ?? '',
      authorityRef: claim.authorityRef ?? '',
    },
    form: {
      fullName: claim.fullName,
      airline: claim.airlineLabel,
      email: claim.reporterEmail,
      phone: claim.reporterPhone,
      date: claim.incidentDate.toISOString(),
      time: claim.incidentTime,
      location: claim.location,
      policyNumber: claim.policyNumber,
      category: claim.category,
      registration: claim.registration,
      aircraftType: claim.aircraftType,
      flightNumber: claim.flightNumber,
      flightPhase: claim.flightPhase,
      aircraftStatus: claim.aircraftStatus,
      description: claim.description,
      estimatedAmount: claim.estimatedAmount,
      damageOccurred: claim.damageOccurred,
      damageDescription: claim.damageDescription,
      injuriesOccurred: claim.injuriesOccurred,
      injuriesText: claim.injuriesText,
      thirdPartyInvolved: claim.thirdPartyInvolved,
      thirdPartyName: claim.thirdPartyName,
      thirdPartyType: claim.thirdPartyType,
      thirdPartyContact: claim.thirdPartyContact,
      theirInsurer: claim.theirInsurer,
      authoritiesNotified: claim.authoritiesNotified,
      authorityRef: claim.authorityRef,
      injuredName: claim.injuredName,
      injuredRole: claim.injuredRole,
      numberInjured: claim.numberInjured,
      severity: claim.severity,
      medicalAttention: claim.medicalAttention,
      hospital: claim.hospital,
      witnesses: claim.witnesses,
      claimDamage: claim.claimDamage,
      amountClaimed: claim.amountClaimed,
      writtenClaim: claim.writtenClaim,
      legalAction: claim.legalAction,
      lawyer: claim.lawyer,
    },
    attachments,
    messages: (claim.messages ?? []).map((message) => ({
      id: message.id,
      direction: message.direction === 'INBOUND' ? 'inbound' : 'outbound',
      status: messageStatusToApi(message.status),
      senderEmail: message.senderEmail,
      body: message.body,
      createdAt: message.createdAt.toISOString(),
    })),
    events,
    airline: claim.airline,
    reporter: claim.reporter,
    createdAt: claim.createdAt.toISOString(),
    updatedAt: claim.updatedAt.toISOString(),
    ...(arts
      ? {
          status: statusToApi[claim.status],
          allowedTransitions: ALLOWED_TRANSITIONS[claim.status].map((status) => statusToApi[status]),
          assignedTo: claim.assignedTo
            ? {
                id: claim.assignedTo.id,
                name: claim.assignedTo.name || claim.assignedTo.email,
                email: claim.assignedTo.email,
              }
            : null,
          externalRefs: claim.externalRefs,
          internalNotes: ((claim.internalNotes ?? []) as NoteRow[]).map((note) => ({
            id: note.id,
            eventId: note.eventId,
            body: note.body,
            createdAt: note.createdAt.toISOString(),
            createdBy: actorName(note.createdBy),
          })),
        }
      : {}),
  };
}

export function serializeMineItem(claim: ClaimWithRelations) {
  return {
    id: claim.id,
    number: claim.number,
    claimReference: claim.number,
    type: typeToApi[claim.type],
    visibleStatus: visibleStatus(claim.status),
    reportedAt: claim.createdAt.toISOString(),
  };
}
