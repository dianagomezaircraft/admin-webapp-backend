import { ClaimStatus, ClaimType, Prisma } from '@prisma/client';
import { ApiClaimStatus, ApiClaimType, ClaimFormInput } from '../validators/claim.validator';

type ClaimWithRelations = Prisma.ClaimGetPayload<{
  include: {
    attachments: true;
    events: true;
    airline: { select: { id: true; name: true; code: true } };
    reporter: { select: { id: true; firstName: true; lastName: true; email: true } };
  };
}>;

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

export function serializeClaim(
  claim: ClaimWithRelations,
  options: { includeInternalEvents?: boolean } = {}
) {
  const events = (claim.events ?? [])
    .filter((event) => options.includeInternalEvents || !event.internal)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((event) => ({
      id: event.id,
      status: event.status ? statusToApi[event.status] : null,
      title: event.title,
      note: event.note,
      internal: event.internal,
      createdAt: event.createdAt.toISOString(),
    }));

  const attachments = (claim.attachments ?? []).map((file) => ({
    id: file.id,
    name: file.name,
    sizeLabel: file.sizeLabel,
    mimeType: file.mimeType,
    url: file.url,
    isPhoto: file.isPhoto,
  }));

  return {
    id: claim.id,
    number: claim.number,
    type: typeToApi[claim.type],
    status: statusToApi[claim.status],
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
    events,
    airline: claim.airline,
    reporter: claim.reporter,
    createdAt: claim.createdAt.toISOString(),
    updatedAt: claim.updatedAt.toISOString(),
  };
}
