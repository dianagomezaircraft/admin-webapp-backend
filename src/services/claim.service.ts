import { ClaimMessageDirection, ClaimMessageStatus, ClaimStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { emailService } from './email.service';
import { HttpError } from '../utils/http-error';
import {
  ALLOWED_TRANSITIONS,
  formToClaimData,
  formatClaimTimestamp,
  portalClaimUrl,
  serializeClaim,
  serializeMineItem,
  setStatusMappingCache,
  shouldRetryEmail,
  statusFromApi,
  statusLabel,
  typeFromApi,
  typePrefix,
  typeToApi,
  formatClaimReference,
  visibleStatusesForCode,
} from '../utils/claim-mapper';
import { randomUUID } from 'crypto';
import { crearDireccionRespuesta } from '../utils/reply-address';
import { countUnreadMessages } from '../utils/unread-messages';
import { messageStatusToApi } from '../utils/message-status';
import { refreshPendingMessage } from './message-delivery.service';
import { signAttachmentAccess, verifyAttachmentAccess } from '../utils/attachment-token';
import { deleteClaimFile, downloadClaimFile, uploadClaimFile } from './storage.service';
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

function incidentDay(value: string) {
  return new Date(`${value.trim().slice(0, 10)}T00:00:00.000Z`);
}

const claimTypeCatalog = [
  {
    type: 'INCIDENT' as const,
    code: 'incident',
    label: 'Incident',
    description: 'Damage to the aircraft, an engine, spares or ground equipment (including FOD).',
    fields: {
      required: [
        'category',
        'registration',
        'aircraftType',
        'description',
        'damageOccurred',
        'injuriesOccurred',
        'authoritiesNotified',
      ],
    },
  },
  {
    type: 'MAJOR_LOSS' as const,
    code: 'major_loss',
    label: 'Major Loss',
    description: 'Serious aircraft damage and death or serious injury incident.',
    fields: {
      required: [
        'category',
        'registration',
        'aircraftType',
        'aircraftStatus',
        'description',
        'thirdPartyInvolved',
        'authoritiesNotified',
      ],
    },
  },
  {
    type: 'INJURIES' as const,
    code: 'injuries',
    label: 'Injuries',
    description: 'Death or bodily injury to passengers, crew or third parties.',
    fields: {
      required: [
        'injuredRole',
        'numberInjured',
        'severity',
        'description',
        'medicalAttention',
        'authoritiesNotified',
      ],
    },
  },
  {
    type: 'LIABILITY' as const,
    code: 'liability',
    label: 'Liability',
    description: 'Third-party property damage, passenger baggage or cargo.',
    fields: {
      required: ['thirdPartyName', 'claimDamage', 'writtenClaim', 'legalAction', 'authoritiesNotified'],
    },
  },
];

let claimTypesReady = false;

async function ensureClaimTypes() {
  if (claimTypesReady) return;
  for (const type of claimTypeCatalog) {
    await prisma.claimTypeConfig.upsert({
      where: { type: type.type },
      create: type,
      update: {
        code: type.code,
        label: type.label,
        description: type.description,
        fields: type.fields,
        active: true,
      },
    });
  }
  claimTypesReady = true;
}

const claimInclude = {
  attachments: { orderBy: { createdAt: 'asc' as const } },
  events: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
      assignedAgent: { select: { id: true, name: true, email: true } },
    },
  },
  internalNotes: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  },
  messages: { orderBy: { createdAt: 'asc' as const } },
  airline: { select: { id: true, name: true, code: true } },
  reporter: { select: { id: true, firstName: true, lastName: true, email: true } },
  assignedTo: { select: { id: true, name: true, email: true } },
} satisfies Prisma.ClaimInclude;

let mappingsLoaded = false;

export class ClaimService {
  isArts(user: AuthUser) {
    return user.role === Role.SUPER_ADMIN;
  }

  private audience(user: AuthUser) {
    return this.isArts(user) ? 'arts' : 'client';
  }

  private async ensureMappings() {
    if (mappingsLoaded) return;
    const rows = await prisma.claimStatusMapping.findMany();
    if (rows.length) setStatusMappingCache(rows);
    mappingsLoaded = true;
  }

  private serialize(claim: Prisma.ClaimGetPayload<{ include: typeof claimInclude }>, user: AuthUser) {
    return serializeClaim(claim, { audience: this.audience(user) });
  }

  private tenantWhere(user: AuthUser, airlineId?: string): Prisma.ClaimWhereInput {
    if (this.isArts(user)) {
      return airlineId ? { airlineId } : {};
    }
    if (!user.airlineId) {
      throw new HttpError('User must have an airline assigned', 400);
    }
    return { airlineId: user.airlineId, reporterId: user.id };
  }

  private async getAccessibleClaim(idOrNumber: string, user: AuthUser) {
    await this.ensureMappings();
    const normalized = idOrNumber.trim().toUpperCase();
    const claim = await prisma.claim.findFirst({
      where: {
        OR: [{ id: idOrNumber }, { number: { equals: normalized, mode: 'insensitive' } }],
      },
      include: claimInclude,
    });

    if (!claim) {
      throw new HttpError(`Claim not found for id or number "${idOrNumber}"`, 404);
    }

    if (!this.isArts(user)) {
      if (!user.airlineId || claim.airlineId !== user.airlineId || claim.reporterId !== user.id) {
        throw new HttpError(
          'Access denied: airline users can only open claims they submitted for their own airline',
          403
        );
      }
    }

    return claim;
  }

  async list(
    user: AuthUser,
    filters: {
      status?: ApiClaimStatus;
      estado?: string;
      type?: ApiClaimType;
      q?: string;
      page: number;
      pageSize: number;
      airlineId?: string;
      assignedTo?: string;
      dateFrom?: string;
      dateTo?: string;
      cursor?: string;
      limit: number;
    },
    mode: 'arts' | 'mine' = 'mine'
  ) {
    await this.ensureMappings();
    if (mode === 'arts' && !this.isArts(user)) {
      throw new HttpError('Only ARTS can list claims across airlines', 403);
    }
    if (filters.assignedTo && !this.isArts(user)) {
      throw new HttpError('Only ARTS can filter claims by assigned agent', 403);
    }

    const where: Prisma.ClaimWhereInput =
      mode === 'arts' ? this.tenantWhere(user, filters.airlineId) : this.tenantWhere(user);

    if (filters.status) where.status = statusFromApi[filters.status];
    if (filters.estado) {
      const mapped = visibleStatusesForCode(filters.estado.trim().toLowerCase());
      where.status = mapped.length ? { in: mapped } : { in: [] };
    }
    if (filters.type) where.type = typeFromApi[filters.type];
    if (filters.assignedTo === 'unassigned') {
      where.assignedToId = null;
    } else if (filters.assignedTo) {
      where.assignedToId = filters.assignedTo;
    }
    if (filters.dateFrom || filters.dateTo) {
      where.incidentDate = {};
      if (filters.dateFrom) where.incidentDate.gte = incidentDay(filters.dateFrom);
      if (filters.dateTo) where.incidentDate.lte = incidentDay(filters.dateTo);
    }
    if (filters.q?.trim()) {
      const q = filters.q.trim().toUpperCase();
      where.OR = [
        { number: { equals: q, mode: 'insensitive' } },
        { number: { contains: q, mode: 'insensitive' } },
      ];
    }

    if (mode === 'mine') {
      const limit = filters.limit;
      const cursorWhere: Prisma.ClaimWhereInput = { ...where };
      if (filters.cursor) {
        const [iso, id] = filters.cursor.split('|');
        const cursorDate = new Date(iso);
        cursorWhere.AND = [
          {
            OR: [
              { createdAt: { lt: cursorDate } },
              { AND: [{ createdAt: cursorDate }, { id: { lt: id } }] },
            ],
          },
        ];
      }
      const rows = await prisma.claim.findMany({
        where: cursorWhere,
        include: claimInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const hasMore = rows.length > limit;
      const pageRows = hasMore ? rows.slice(0, limit) : rows;
      const last = pageRows[pageRows.length - 1];
      return {
        kind: 'mine' as const,
        items: pageRows.map((claim) => serializeMineItem(claim)),
        nextCursor: hasMore && last ? `${last.createdAt.toISOString()}|${last.id}` : null,
      };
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
      kind: 'arts' as const,
      items: claims.map((claim) => this.serialize(claim, user)),
      page: filters.page,
      pageSize: filters.pageSize,
      total,
      totalPages: Math.ceil(total / filters.pageSize) || 1,
    };
  }

  async getById(id: string, user: AuthUser) {
    const claim = await this.getAccessibleClaim(id, user);
    return {
      ...this.serialize(claim, user),
      unreadMessages: await this.countUnreadForUser(claim.id, claim.messages, user),
    };
  }

  private async countUnreadForUser(
    claimId: string,
    messages: Array<{ id: string; senderEmail: string }>,
    user: AuthUser
  ) {
    const reads = await prisma.claimMessageRead.findMany({
      where: { userId: user.id, message: { claimId } },
      select: { messageId: true },
    });
    return countUnreadMessages(
      messages,
      user.email,
      reads.map((read) => read.messageId)
    );
  }

  private async markMessagesRead(
    messages: Array<{ id: string }>,
    user: AuthUser
  ) {
    if (!messages.length) return;
    await prisma.claimMessageRead.createMany({
      data: messages.map((message) => ({
        messageId: message.id,
        userId: user.id,
      })),
      skipDuplicates: true,
    });
  }

  async listTypes() {
    await ensureClaimTypes();
    const types = await prisma.claimTypeConfig.findMany({
      where: { active: true },
    });
    const rank = new Map(claimTypeCatalog.map((type, index) => [type.type, index]));
    return types
      .sort((a, b) => (rank.get(a.type) ?? 99) - (rank.get(b.type) ?? 99))
      .map((type) => ({
        type: type.code,
        code: type.code,
        label: type.label,
        description: type.description,
        fields: type.fields,
      }));
  }

  async create(input: ClaimFormInput, user: AuthUser, idempotencyKey?: string) {
    await this.ensureMappings();
    const airlineId = this.isArts(user) ? input.airlineId : user.airlineId;
    if (!airlineId) {
      throw new HttpError(
        this.isArts(user)
          ? 'airlineId is required in the body when SUPER_ADMIN creates a claim'
          : 'The authenticated user has no airline assigned, so a claim cannot be created',
        400
      );
    }

    const airline = await prisma.airline.findUnique({ where: { id: airlineId } });
    if (!airline) {
      throw new HttpError('Airline not found', 404);
    }

    await ensureClaimTypes();
    const typeExists = await prisma.claimTypeConfig.findUnique({
      where: { type: typeFromApi[input.type] },
    });
    if (!typeExists) {
      throw new HttpError(
        `Claim type "${input.type}" is not configured. Use GET /api/claims/types for the allowed values`,
        400
      );
    }

    const key = idempotencyKey || input.idempotencyKey;
    if (key) {
      const existing = await prisma.claim.findFirst({
        where: { airlineId, idempotencyKey: key },
        include: claimInclude,
      });
      if (existing) {
        if (existing.reporterId !== user.id) {
          throw new HttpError(
            'Idempotency key already used by another user for this airline. Send a new Idempotency-Key',
            409
          );
        }
        return this.serialize(existing, user);
      }
    }

    const formData = formToClaimData(input);
    const attachments = input.attachments ?? [];

    let claim;
    try {
      claim = await prisma.$transaction(async (tx) => {
        const prefix = typePrefix[formData.type];
        const year = new Date().getUTCFullYear();
        const sequence = await tx.claimSequence.upsert({
          where: { prefix_year: { prefix, year } },
          create: { prefix, year, lastNumber: 1 },
          update: { lastNumber: { increment: 1 } },
        });
        const number = formatClaimReference(formData.type, year, sequence.lastNumber);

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
                    storagePath: null,
                    isPhoto: file.isPhoto ?? false,
                  })),
                }
              : undefined,
            events: {
              create: {
                fromStatus: null,
                toStatus: 'OPEN',
                status: 'OPEN',
                title: 'Claim received',
                createdById: user.id,
              },
            },
          },
          include: claimInclude,
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' && key) {
        const existing = await prisma.claim.findFirst({
          where: { airlineId, idempotencyKey: key },
          include: claimInclude,
        });
        if (existing) return this.serialize(existing, user);
      }
      throw error;
    }

    void this.sendCreateEmails(claim).catch(() => undefined);

    return this.serialize(claim, user);
  }

  async update(id: string, input: UpdateClaimInput, user: AuthUser) {
    const existing = await this.getAccessibleClaim(id, user);
    const canEditAsReporter =
      existing.reporterId === user.id &&
      (existing.status === 'OPEN' || existing.status === 'AWAITING_YOU');

    if (!this.isArts(user) && !canEditAsReporter) {
      throw new HttpError(
        `This claim cannot be edited in status "${existing.status}". The reporter may edit only while status is OPEN or AWAITING_YOU`,
        403
      );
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
    const nextStatus: ClaimStatus =
      existing.status === 'AWAITING_YOU' && existing.reporterId === user.id && !this.isArts(user)
        ? 'IN_REVIEW'
        : existing.status;

    const updated = await prisma.claim.update({
      where: { id: existing.id },
      data: {
        ...formData,
        status: nextStatus,
        events:
          nextStatus !== existing.status
            ? {
                create: {
                  fromStatus: existing.status,
                  toStatus: nextStatus,
                  status: nextStatus,
                  title: statusLabel[nextStatus],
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
    payload: { status: ApiClaimStatus; expectedStatus: ApiClaimStatus; note?: string },
    user: AuthUser
  ) {
    if (!this.isArts(user)) {
      throw new HttpError('Only ARTS can change claim status', 403);
    }

    const existing = await this.getAccessibleClaim(id, user);
    const expected = statusFromApi[payload.expectedStatus];
    const nextStatus = statusFromApi[payload.status];

    if (existing.status !== expected) {
      throw new HttpError(
        `Status conflict: the claim is currently "${existing.status}", but expectedStatus was "${expected}". Reload the claim and retry with the current status`,
        409,
        {
          currentStatus: existing.status,
          expectedStatus: expected,
          claim: this.serialize(existing, user),
        }
      );
    }

    if (existing.status === nextStatus) {
      return this.serialize(existing, user);
    }

    if (!ALLOWED_TRANSITIONS[existing.status].includes(nextStatus)) {
      throw new HttpError(
        `Status transition is not allowed: cannot change from "${existing.status}" to "${nextStatus}". Allowed next statuses: ${
          ALLOWED_TRANSITIONS[existing.status].join(', ') || '(none; this status is final)'
        }`,
        400,
        {
          from: existing.status,
          to: nextStatus,
          allowed: ALLOWED_TRANSITIONS[existing.status],
        }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const event = await tx.claimEvent.create({
        data: {
          claimId: existing.id,
          fromStatus: existing.status,
          toStatus: nextStatus,
          status: nextStatus,
          title: statusLabel[nextStatus],
          createdById: user.id,
        },
      });

      if (payload.note?.trim()) {
        await tx.claimInternalNote.create({
          data: {
            claimId: existing.id,
            eventId: event.id,
            body: payload.note.trim(),
            createdById: user.id,
          },
        });
      }

      return tx.claim.update({
        where: { id: existing.id },
        data: { status: nextStatus },
        include: claimInclude,
      });
    });

    return this.serialize(updated, user);
  }

  private agentSummary(agent: { id: string; name: string | null; email: string } | null) {
    if (!agent) return null;
    return {
      id: agent.id,
      name: agent.name || agent.email,
      email: agent.email,
    };
  }

  async assignAgent(
    id: string,
    payload: { agentId: string; expectedAgentId: string | null },
    user: AuthUser
  ) {
    if (!this.isArts(user)) {
      throw new HttpError('Only ARTS can assign a claim agent', 403);
    }

    const existing = await this.getAccessibleClaim(id, user);
    const currentAgent = this.agentSummary(existing.assignedTo);

    if ((existing.assignedToId ?? null) !== payload.expectedAgentId) {
      throw new HttpError(
        'Agent conflict: the claim agent changed. Reload the claim and retry with the current agent',
        409,
        undefined,
        { currentAgent }
      );
    }

    const agent = await prisma.authorizedAgent.findUnique({
      where: { id: payload.agentId },
      select: { id: true, name: true, email: true, active: true },
    });
    if (!agent) {
      throw new HttpError('Agent not found', 422, undefined, { code: 'AGENT_NOT_FOUND' });
    }
    if (!agent.active) {
      throw new HttpError('Agent is inactive', 422, undefined, { code: 'AGENT_INACTIVE' });
    }

    if (existing.assignedToId === agent.id) {
      return this.getById(existing.id, user);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const written = await tx.claim.updateMany({
        where: { id: existing.id, assignedToId: payload.expectedAgentId },
        data: { assignedToId: agent.id },
      });
      if (written.count !== 1) {
        const latest = await tx.claim.findUnique({
          where: { id: existing.id },
          include: { assignedTo: { select: { id: true, name: true, email: true } } },
        });
        throw new HttpError(
          'Agent conflict: the claim agent changed. Reload the claim and retry with the current agent',
          409,
          undefined,
          { currentAgent: this.agentSummary(latest?.assignedTo ?? null) }
        );
      }

      await tx.claimEvent.create({
        data: {
          claimId: existing.id,
          fromStatus: existing.status,
          toStatus: existing.status,
          status: existing.status,
          title: 'Agent assigned',
          createdById: user.id,
          assignedAgentId: agent.id,
        },
      });

      return tx.claim.findUniqueOrThrow({
        where: { id: existing.id },
        include: claimInclude,
      });
    });

    return {
      ...this.serialize(updated, user),
      unreadMessages: await this.countUnreadForUser(updated.id, updated.messages, user),
    };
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
    this.assertCanAddAttachments(existing, user);

    await prisma.claimAttachment.createMany({
      data: attachments.map((file) => ({
        claimId: existing.id,
        name: file.name,
        sizeLabel: file.sizeLabel ?? null,
        mimeType: file.mimeType ?? null,
        url: file.url ?? null,
        isPhoto: file.isPhoto ?? false,
      })),
    });

    const claim = await this.getAccessibleClaim(existing.id, user);
    return this.serialize(claim, user);
  }

  async addUploadedFiles(
    id: string,
    files: Array<{ originalname: string; mimetype: string; size: number; buffer: Buffer }>,
    user: AuthUser
  ) {
    const existing = await this.getAccessibleClaim(id, user);
    this.assertCanAddAttachments(existing, user);
    if (!files.length) {
      throw new HttpError('Send at least one file in the files field', 400);
    }

    const prepared = files.map((file) => {
      const mimeType = normalizeMime(file.mimetype, file.originalname);
      if (!ALLOWED_ATTACHMENT_TYPES.has(mimeType)) {
        throw new HttpError(
          `File "${file.originalname}" is not allowed. Send a JPEG, PNG, WEBP, HEIC, GIF, or PDF`,
          400
        );
      }
      const attachmentId = randomUUID();
      const storagePath = `claims/${existing.id}/${attachmentId}/${safeFileName(file.originalname)}`;
      return { file, mimeType, attachmentId, storagePath };
    });

    const stored: string[] = [];
    try {
      for (const item of prepared) {
        await uploadClaimFile(item.storagePath, item.file.buffer, item.mimeType);
        stored.push(item.storagePath);
      }
      await prisma.claimAttachment.createMany({
        data: prepared.map((item) => ({
          id: item.attachmentId,
          claimId: existing.id,
          name: item.file.originalname,
          sizeLabel: formatByteSize(item.file.size),
          mimeType: item.mimeType,
          url: null,
          storagePath: item.storagePath,
          isPhoto: item.mimeType.startsWith('image/'),
        })),
      });
    } catch (error) {
      await Promise.all(stored.map((path) => deleteClaimFile(path).catch(() => undefined)));
      throw error;
    }

    const claim = await this.getAccessibleClaim(existing.id, user);
    return this.serialize(claim, user);
  }

  async signedAttachmentUrl(claimId: string, attachmentId: string, user: AuthUser, requestHost: string) {
    const claim = await this.getAccessibleClaim(claimId, user);
    const attachment = claim.attachments.find((file) => file.id === attachmentId);
    if (!attachment) {
      throw new HttpError('Attachment not found', 404);
    }
    const { token, expiresAt } = signAttachmentAccess({ attachmentId, userId: user.id });
    const url = `${requestHost}/api/claims/attachments/${attachmentId}/download?token=${token}`;
    return { url, expiresAt: expiresAt.toISOString() };
  }

  async downloadAttachment(attachmentId: string, token: string) {
    const payload = verifyAttachmentAccess(token);
    if (!payload || payload.attachmentId !== attachmentId) {
      throw new HttpError(
        'Signed URL is invalid or expired. Request a new URL with GET /api/claims/{id}/attachments/{attachmentId}/url',
        403
      );
    }
    const attachment = await prisma.claimAttachment.findUnique({
      where: { id: attachmentId },
      include: { claim: { select: { id: true, airlineId: true, reporterId: true } } },
    });
    if (!attachment) {
      throw new HttpError('Attachment not found', 404);
    }
    return attachment;
  }

  async readAttachment(attachmentId: string, token: string) {
    const attachment = await this.downloadAttachment(attachmentId, token);
    if (!attachment.storagePath) return { attachment, file: null };
    const file = await downloadClaimFile(attachment.storagePath);
    return { attachment, file };
  }

  private assertCanAddAttachments(
    existing: { reporterId: string; status: string },
    user: AuthUser
  ) {
    const canAdd =
      this.isArts(user) ||
      (existing.reporterId === user.id &&
        (existing.status === 'OPEN' || existing.status === 'AWAITING_YOU'));
    if (!canAdd) {
      throw new HttpError(
        `Attachments cannot be added while the claim status is "${existing.status}". The reporter may add files only while OPEN or AWAITING_YOU`,
        403
      );
    }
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

    if (attachment.storagePath) {
      await deleteClaimFile(attachment.storagePath);
    }
    await prisma.claimAttachment.delete({ where: { id: attachmentId } });
    const claim = await this.getAccessibleClaim(existing.id, user);
    return this.serialize(claim, user);
  }

  async remove(id: string, user: AuthUser) {
    const existing = await this.getAccessibleClaim(id, user);
    const canDelete =
      this.isArts(user) || (existing.reporterId === user.id && existing.status === 'OPEN');

    if (!canDelete) {
      throw new HttpError('Only open claims can be deleted by the reporter', 403);
    }

    await prisma.claim.delete({ where: { id: existing.id } });
    return true;
  }

  async listMessages(
    idOrNumber: string,
    user: AuthUser,
    query: { limit: number; before?: string }
  ) {
    const claim = await this.getAccessibleClaim(idOrNumber, user);
    await this.markMessagesRead(claim.messages, user);

    const cursor = await this.resolveMessageCursor(claim.id, query.before);
    const rows = await prisma.claimMessage.findMany({
      where: {
        claimId: claim.id,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });

    const hasMore = rows.length > query.limit;
    const page = hasMore ? rows.slice(0, query.limit) : rows;
    const refreshed = await Promise.all(page.map((message) => refreshPendingMessage(message)));
    const oldest = refreshed[refreshed.length - 1];

    return {
      items: refreshed.map((message) => this.serializeMessage(message)),
      hasMore,
      nextCursor: hasMore && oldest ? `${oldest.createdAt.toISOString()}|${oldest.id}` : null,
    };
  }

  async sendMessage(idOrNumber: string, user: AuthUser, body: string) {
    const claim = await this.getAccessibleClaim(idOrNumber, user);
    const text = body.trim();
    const arts = this.isArts(user);
    const recipients = arts
      ? [claim.reporterEmail]
      : (
          await prisma.claimRecipient.findMany({
            where: { airlineId: claim.airlineId, active: true },
            select: { email: true },
          })
        ).map((recipient) => recipient.email);

    const sender = user.email.trim().toLowerCase();
    const to = Array.from(
      new Set(recipients.map((email) => email.trim().toLowerCase()).filter((email) => email && email !== sender))
    );

    const created = await prisma.claimMessage.create({
      data: {
        claimId: claim.id,
        direction: arts ? ClaimMessageDirection.INBOUND : ClaimMessageDirection.OUTBOUND,
        status: ClaimMessageStatus.SENDING,
        senderEmail: user.email,
        body: text,
        providerEmailId: `pending-${randomUUID()}`,
      },
    });

    if (!to.length) {
      const failed = await prisma.claimMessage.update({
        where: { id: created.id },
        data: { status: ClaimMessageStatus.FAILED, providerEmailId: `failed-${created.id}` },
      });
      return this.serializeMessage(failed);
    }

    let replyTo: string | undefined;
    try {
      if (process.env.REPLY_ADDRESS_SECRET && process.env.REPLY_DOMAIN) {
        replyTo = crearDireccionRespuesta(claim.id);
      }
    } catch (error) {
      console.warn('Claim reply-to address was not added:', error);
    }

    const result = await emailService.sendClaimMessage({
      to,
      claimNumber: claim.number,
      senderEmail: user.email,
      body: text,
      replyTo,
    });

    if (!result.ok || !result.id) {
      console.error('Claim message send failed:', result.error);
      const failed = await prisma.claimMessage.update({
        where: { id: created.id },
        data: { status: ClaimMessageStatus.FAILED, providerEmailId: `failed-${created.id}` },
      });
      return this.serializeMessage(failed);
    }

    const sent = await prisma.claimMessage.update({
      where: { id: created.id },
      data: {
        status: ClaimMessageStatus.SENT,
        providerEmailId: result.id,
      },
    });
    const refreshed = await refreshPendingMessage(sent);
    return this.serializeMessage(refreshed);
  }

  private serializeMessage(message: {
    id: string;
    direction: string;
    status: string;
    senderEmail: string;
    body: string;
    createdAt: Date;
  }) {
    return {
      id: message.id,
      direction: message.direction === 'INBOUND' ? 'inbound' : 'outbound',
      status: messageStatusToApi(message.status),
      senderEmail: message.senderEmail,
      body: message.body,
      createdAt: message.createdAt.toISOString(),
    };
  }

  private async resolveMessageCursor(claimId: string, before?: string) {
    if (!before) return null;

    if (before.includes('|')) {
      const [iso, id] = before.split('|');
      const createdAt = new Date(iso);
      if (!id || Number.isNaN(createdAt.getTime())) {
        throw new HttpError('before must be a message id or a cursor returned by this endpoint', 400);
      }
      return { createdAt, id };
    }

    const message = await prisma.claimMessage.findFirst({
      where: { id: before, claimId },
      select: { id: true, createdAt: true },
    });
    if (!message) {
      throw new HttpError('before does not match a message on this claim', 400);
    }
    return message;
  }

  private async deliverEmail(params: {
    claimId: string;
    recipient: string;
    kind: string;
    send: () => Promise<{ ok: boolean; error?: string; id?: string }>;
  }) {
    const maxAttempts = 3;
    let attempts = 0;
    let lastError: string | undefined;
    let success = false;
    let messageId: string | undefined;

    while (shouldRetryEmail(attempts, maxAttempts) && !success) {
      attempts += 1;
      const result = await params.send();
      success = result.ok;
      lastError = result.error;
      messageId = result.id;
      if (!success && shouldRetryEmail(attempts, maxAttempts)) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** (attempts - 1)));
      }
    }

    await prisma.claimEmailDelivery.create({
      data: {
        claimId: params.claimId,
        recipient: params.recipient,
        kind: params.kind,
        success,
        error: success ? null : lastError ?? 'Unknown error',
        attempts,
        messageId: success ? messageId ?? null : null,
      },
    });
  }

  private async sendCreateEmails(
    claim: Prisma.ClaimGetPayload<{ include: typeof claimInclude }>
  ) {
    await this.deliverEmail({
      claimId: claim.id,
      recipient: claim.reporterEmail,
      kind: 'acknowledgement',
      send: () =>
        emailService.sendClaimAcknowledgement({
          to: claim.reporterEmail,
          reporterName: claim.fullName,
          claimNumber: claim.number,
          claimType: typeToApi[claim.type],
          submittedAtLabel: formatClaimTimestamp(claim.createdAt),
        }),
    });

    const recipients = await prisma.claimRecipient.findMany({
      where: { airlineId: claim.airlineId, active: true },
    });

    if (!recipients.length) {
      await prisma.claimEmailDelivery.create({
        data: {
          claimId: claim.id,
          recipient: '(none)',
          kind: 'arts_notification',
          success: false,
          error: `No claim recipients configured for airline ${claim.airlineId}`,
          attempts: 0,
        },
      });
      return;
    }

    const portalUrl = portalClaimUrl(claim.id);
    let replyTo: string | undefined;
    try {
      if (process.env.REPLY_ADDRESS_SECRET && process.env.REPLY_DOMAIN) {
        replyTo = crearDireccionRespuesta(claim.id);
      }
    } catch (error) {
      console.warn('Claim reply-to address was not added:', error);
    }

    for (const recipient of recipients) {
      await this.deliverEmail({
        claimId: claim.id,
        recipient: recipient.email,
        kind: 'arts_notification',
        send: () =>
          emailService.sendClaimArtsNotification({
            to: recipient.email,
            claimNumber: claim.number,
            claimType: typeToApi[claim.type],
            reporterName: claim.fullName,
            reporterEmail: claim.reporterEmail,
            airline: claim.airlineLabel,
            location: claim.location,
            description: claim.description,
            portalUrl,
            replyTo,
          }),
      });
    }
  }
}

export const claimService = new ClaimService();

const ALLOWED_ATTACHMENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/gif',
  'application/pdf',
]);

function normalizeMime(mime: string, fileName: string) {
  const value = mime.toLowerCase().split(';')[0].trim();
  if (value === 'image/jpg') return 'image/jpeg';
  if (value === 'application/octet-stream' || value === '') {
    const ext = fileName.toLowerCase().split('.').pop();
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'png') return 'image/png';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'heic') return 'image/heic';
    if (ext === 'heif') return 'image/heif';
    if (ext === 'gif') return 'image/gif';
    if (ext === 'pdf') return 'application/pdf';
  }
  return value;
}

function safeFileName(name: string) {
  const base = name.split(/[/\\]/).pop()?.trim() || 'file';
  const cleaned = base.replace(/[^\w.\- ()]+/g, '_').replace(/^\.+/, '');
  return cleaned.slice(0, 120) || 'file';
}

function formatByteSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
