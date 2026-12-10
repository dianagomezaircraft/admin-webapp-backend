import { Prisma, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { emailService } from './email.service';
import { HttpError } from '../utils/http-error';
import {
  formToClaimData,
  serializeClaim,
  statusFromApi,
  statusLabel,
  typeFromApi,
  typeToApi,
} from '../utils/claim-mapper';
import {
  ApiClaimStatus,
  ApiClaimType,
  ClaimFormInput,
  UpdateClaimInput,
} from '../validators/claim.validator';

interface AuthUser {
  id: string;
  email: string;
  role: Role;
  airlineId: string | null;
}

const claimInclude = {
  attachments: { orderBy: { createdAt: 'asc' as const } },
  events: { orderBy: { createdAt: 'asc' as const } },
  airline: { select: { id: true, name: true, code: true } },
  reporter: { select: { id: true, firstName: true, lastName: true, email: true } },
} satisfies Prisma.ClaimInclude;

export class ClaimService {
  private isArts(user: AuthUser) {
    return user.role === Role.SUPER_ADMIN;
  }

  private isAirlineStaff(user: AuthUser) {
    return user.role === Role.ADMIN || user.role === Role.EDITOR;
  }

  private tenantWhere(user: AuthUser, airlineId?: string): Prisma.ClaimWhereInput {
    if (this.isArts(user)) {
      return airlineId ? { airlineId } : {};
    }
    if (!user.airlineId) {
      throw new HttpError('User must have an airline assigned', 400);
    }
    const where: Prisma.ClaimWhereInput = { airlineId: user.airlineId };
    if (!this.isAirlineStaff(user)) {
      where.reporterId = user.id;
    }
    return where;
  }

  private async getAccessibleClaim(id: string, user: AuthUser) {
    const claim = await prisma.claim.findUnique({
      where: { id },
      include: claimInclude,
    });

    if (!claim) {
      throw new HttpError('Claim not found', 404);
    }

    if (!this.isArts(user)) {
      if (!user.airlineId || claim.airlineId !== user.airlineId) {
        throw new HttpError('Access denied to this claim', 403);
      }
      if (!this.isAirlineStaff(user) && claim.reporterId !== user.id) {
        throw new HttpError('Access denied to this claim', 403);
      }
    }

    return claim;
  }

  private serialize(claim: Prisma.ClaimGetPayload<{ include: typeof claimInclude }>, user: AuthUser) {
    return serializeClaim(claim, { includeInternalEvents: this.isArts(user) });
  }

  async list(
    user: AuthUser,
    filters: {
      status?: ApiClaimStatus;
      type?: ApiClaimType;
      q?: string;
      page: number;
      pageSize: number;
      airlineId?: string;
    }
  ) {
    const where: Prisma.ClaimWhereInput = {
      ...this.tenantWhere(user, filters.airlineId),
    };

    if (filters.status) where.status = statusFromApi[filters.status];
    if (filters.type) where.type = typeFromApi[filters.type];
    if (filters.q?.trim()) {
      const q = filters.q.trim();
      where.OR = [
        { number: { contains: q, mode: 'insensitive' } },
        { registration: { contains: q, mode: 'insensitive' } },
        { fullName: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
      ];
    }

    const skip = (filters.page - 1) * filters.pageSize;
    const [total, claims] = await Promise.all([
      prisma.claim.count({ where }),
      prisma.claim.findMany({
        where,
        include: claimInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: filters.pageSize,
      }),
    ]);

    return {
      items: claims.map((claim) => this.serialize(claim, user)),
      page: filters.page,
      pageSize: filters.pageSize,
      total,
      totalPages: Math.ceil(total / filters.pageSize) || 1,
    };
  }

  async getById(id: string, user: AuthUser) {
    const claim = await this.getAccessibleClaim(id, user);
    return this.serialize(claim, user);
  }

  async create(input: ClaimFormInput, user: AuthUser, idempotencyKey?: string) {
    const airlineId = this.isArts(user) ? input.airlineId : user.airlineId;
    if (!airlineId) {
      throw new HttpError(
        this.isArts(user)
          ? 'Airline ID is required for super admin'
          : 'User must have an airline assigned',
        400
      );
    }

    const airline = await prisma.airline.findUnique({ where: { id: airlineId } });
    if (!airline) {
      throw new HttpError('Airline not found', 404);
    }

    const key = idempotencyKey || input.idempotencyKey;
    if (key) {
      const existing = await prisma.claim.findUnique({
        where: { idempotencyKey: key },
        include: claimInclude,
      });
      if (existing) {
        if (existing.reporterId !== user.id) {
          throw new HttpError('Idempotency key already used', 409);
        }
        return this.serialize(existing, user);
      }
    }

    const formData = formToClaimData(input);
    const attachments = input.attachments ?? [];

    const claim = await prisma.$transaction(async (tx) => {
      const year = new Date().getFullYear();
      const sequence = await tx.claimSequence.upsert({
        where: { year },
        create: { year, lastNumber: 1 },
        update: { lastNumber: { increment: 1 } },
      });
      const number = `ARTS-${year}-${String(sequence.lastNumber).padStart(6, '0')}`;

      return tx.claim.create({
        data: {
          ...formData,
          number,
          status: 'OPEN',
          airlineId,
          reporterId: user.id,
          idempotencyKey: key || null,
          attachments: attachments.length
            ? {
                create: attachments.map((file) => ({
                  name: file.name,
                  sizeLabel: file.sizeLabel ?? null,
                  mimeType: file.mimeType ?? null,
                  url: file.url ?? null,
                  isPhoto: file.isPhoto ?? false,
                })),
              }
            : undefined,
          events: {
            create: {
              status: 'OPEN',
              title: 'Claim received',
              note: 'The claim was submitted from the app.',
              createdById: user.id,
            },
          },
        },
        include: claimInclude,
      });
    });

    void this.sendCreateEmails(claim).catch((error) => {
      console.error('Claim email notification failed:', error);
    });

    return this.serialize(claim, user);
  }

  async update(id: string, input: UpdateClaimInput, user: AuthUser) {
    const existing = await this.getAccessibleClaim(id, user);
    const canEditAsReporter =
      existing.reporterId === user.id &&
      (existing.status === 'OPEN' || existing.status === 'AWAITING_YOU');

    if (!this.isArts(user) && !canEditAsReporter) {
      throw new HttpError('This claim can no longer be edited', 403);
    }

    const merged: ClaimFormInput = {
      type: input.type ?? typeToApi[existing.type],
      fullName: input.fullName ?? existing.fullName,
      airline: input.airline ?? existing.airlineLabel,
      email: input.email ?? existing.reporterEmail,
      phone: input.phone ?? existing.reporterPhone,
      date: input.date ?? existing.incidentDate,
      time: input.time ?? existing.incidentTime,
      location: input.location ?? existing.location,
      policyNumber: input.policyNumber ?? existing.policyNumber ?? undefined,
      category: input.category ?? existing.category ?? undefined,
      registration: input.registration ?? existing.registration ?? undefined,
      aircraftType: input.aircraftType ?? existing.aircraftType ?? undefined,
      flightNumber: input.flightNumber ?? existing.flightNumber ?? undefined,
      flightPhase: input.flightPhase ?? existing.flightPhase ?? undefined,
      aircraftStatus: input.aircraftStatus ?? existing.aircraftStatus ?? undefined,
      description: input.description ?? existing.description ?? undefined,
      estimatedAmount: input.estimatedAmount ?? existing.estimatedAmount ?? undefined,
      damageOccurred: input.damageOccurred ?? existing.damageOccurred,
      damageDescription: input.damageDescription ?? existing.damageDescription ?? undefined,
      injuriesOccurred: input.injuriesOccurred ?? existing.injuriesOccurred,
      injuriesText: input.injuriesText ?? existing.injuriesText ?? undefined,
      thirdPartyInvolved: input.thirdPartyInvolved ?? existing.thirdPartyInvolved,
      thirdPartyName: input.thirdPartyName ?? existing.thirdPartyName ?? undefined,
      thirdPartyType: input.thirdPartyType ?? existing.thirdPartyType ?? undefined,
      thirdPartyContact: input.thirdPartyContact ?? existing.thirdPartyContact ?? undefined,
      theirInsurer: input.theirInsurer ?? existing.theirInsurer ?? undefined,
      authoritiesNotified: input.authoritiesNotified ?? existing.authoritiesNotified,
      authorityRef: input.authorityRef ?? existing.authorityRef ?? undefined,
      injuredName: input.injuredName ?? existing.injuredName ?? undefined,
      injuredRole: input.injuredRole ?? existing.injuredRole ?? undefined,
      numberInjured: input.numberInjured ?? existing.numberInjured ?? undefined,
      severity: input.severity ?? existing.severity ?? undefined,
      medicalAttention: input.medicalAttention ?? existing.medicalAttention,
      hospital: input.hospital ?? existing.hospital ?? undefined,
      witnesses: input.witnesses ?? existing.witnesses ?? undefined,
      claimDamage: input.claimDamage ?? existing.claimDamage ?? undefined,
      amountClaimed: input.amountClaimed ?? existing.amountClaimed ?? undefined,
      writtenClaim: input.writtenClaim ?? existing.writtenClaim,
      legalAction: input.legalAction ?? existing.legalAction,
      lawyer: input.lawyer ?? existing.lawyer ?? undefined,
      attachments: [],
    };

    const formData = formToClaimData(merged);
    const nextStatus =
      existing.status === 'AWAITING_YOU' && existing.reporterId === user.id && !this.isArts(user)
        ? 'IN_REVIEW'
        : existing.status;

    const updated = await prisma.claim.update({
      where: { id },
      data: {
        ...formData,
        status: nextStatus,
        events:
          nextStatus !== existing.status
            ? {
                create: {
                  status: nextStatus,
                  title: statusLabel[nextStatus],
                  note: 'Additional information submitted by the claimant.',
                  createdById: user.id,
                },
              }
            : undefined,
      },
      include: claimInclude,
    });

    return this.serialize(updated, user);
  }

  async updateStatus(
    id: string,
    payload: { status: ApiClaimStatus; note?: string; internal?: boolean },
    user: AuthUser
  ) {
    if (!this.isArts(user)) {
      throw new HttpError('Only ARTS can change claim status', 403);
    }

    const existing = await this.getAccessibleClaim(id, user);
    const nextStatus = statusFromApi[payload.status];

    if (existing.status === nextStatus && !payload.note) {
      return this.serialize(existing, user);
    }

    const updated = await prisma.claim.update({
      where: { id },
      data: {
        status: nextStatus,
        events: {
          create: {
            status: nextStatus,
            title: statusLabel[nextStatus],
            note: payload.note ?? null,
            internal: payload.internal ?? false,
            createdById: user.id,
          },
        },
      },
      include: claimInclude,
    });

    return this.serialize(updated, user);
  }

  async addAttachments(
    id: string,
    attachments: Array<{
      name: string;
      sizeLabel?: string;
      mimeType?: string;
      url?: string;
      isPhoto?: boolean;
    }>,
    user: AuthUser
  ) {
    const existing = await this.getAccessibleClaim(id, user);
    const canAdd =
      this.isArts(user) ||
      (existing.reporterId === user.id &&
        (existing.status === 'OPEN' || existing.status === 'AWAITING_YOU'));

    if (!canAdd) {
      throw new HttpError('Attachments cannot be added in the current status', 403);
    }

    await prisma.claimAttachment.createMany({
      data: attachments.map((file) => ({
        claimId: id,
        name: file.name,
        sizeLabel: file.sizeLabel ?? null,
        mimeType: file.mimeType ?? null,
        url: file.url ?? null,
        isPhoto: file.isPhoto ?? false,
      })),
    });

    const claim = await this.getAccessibleClaim(id, user);
    return this.serialize(claim, user);
  }

  async removeAttachment(claimId: string, attachmentId: string, user: AuthUser) {
    const existing = await this.getAccessibleClaim(claimId, user);
    const canRemove =
      this.isArts(user) ||
      (existing.reporterId === user.id && existing.status === 'OPEN');

    if (!canRemove) {
      throw new HttpError('Attachment cannot be removed', 403);
    }

    const attachment = existing.attachments.find((file) => file.id === attachmentId);
    if (!attachment) {
      throw new HttpError('Attachment not found', 404);
    }

    await prisma.claimAttachment.delete({ where: { id: attachmentId } });
    const claim = await this.getAccessibleClaim(claimId, user);
    return this.serialize(claim, user);
  }

  async remove(id: string, user: AuthUser) {
    const existing = await this.getAccessibleClaim(id, user);
    const canDelete =
      this.isArts(user) || (existing.reporterId === user.id && existing.status === 'OPEN');

    if (!canDelete) {
      throw new HttpError('Only open claims can be deleted by the reporter', 403);
    }

    await prisma.claim.delete({ where: { id } });
    return true;
  }

  private async sendCreateEmails(
    claim: Prisma.ClaimGetPayload<{ include: typeof claimInclude }>
  ) {
    await emailService.sendClaimAcknowledgement({
      to: claim.reporterEmail,
      reporterName: claim.fullName,
      claimNumber: claim.number,
      claimType: typeToApi[claim.type],
    });

    const artsInbox = process.env.ARTS_CLAIMS_INBOX;
    if (artsInbox) {
      await emailService.sendClaimArtsNotification({
        to: artsInbox,
        claimNumber: claim.number,
        claimType: typeToApi[claim.type],
        reporterName: claim.fullName,
        reporterEmail: claim.reporterEmail,
        airline: claim.airlineLabel,
        location: claim.location,
        description: claim.description,
      });
    }
  }
}

export const claimService = new ClaimService();
