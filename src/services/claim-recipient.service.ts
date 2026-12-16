import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { HttpError } from '../utils/http-error';

interface AuthUser {
  id: string;
  role: Role;
}

export class ClaimRecipientService {
  private assertArts(user: AuthUser) {
    if (user.role !== Role.SUPER_ADMIN) {
      throw new HttpError('Only ARTS can manage claim recipients', 403);
    }
  }

  async list(user: AuthUser, airlineId?: string) {
    this.assertArts(user);
    return prisma.claimRecipient.findMany({
      where: airlineId ? { airlineId } : {},
      include: { airline: { select: { id: true, name: true, code: true } } },
      orderBy: [{ airlineId: 'asc' }, { email: 'asc' }],
    });
  }

  async create(
    user: AuthUser,
    data: { airlineId: string; email: string; name?: string; active?: boolean }
  ) {
    this.assertArts(user);
    const email = data.email.trim().toLowerCase();
    const airline = await prisma.airline.findUnique({ where: { id: data.airlineId } });
    if (!airline) throw new HttpError('Airline not found', 404);

    const duplicate = await prisma.claimRecipient.findUnique({
      where: { airlineId_email: { airlineId: data.airlineId, email } },
    });
    if (duplicate) {
      throw new HttpError(
        `The email "${email}" is already a recipient for this airline. Use a different address or edit the existing recipient`,
        400
      );
    }

    return prisma.claimRecipient.create({
      data: {
        airlineId: data.airlineId,
        email,
        name: data.name?.trim() || null,
        active: data.active ?? true,
        isSeed: false,
      },
      include: { airline: { select: { id: true, name: true, code: true } } },
    });
  }

  async update(
    user: AuthUser,
    id: string,
    data: { email?: string; name?: string; active?: boolean; airlineId?: string }
  ) {
    this.assertArts(user);
    const existing = await prisma.claimRecipient.findUnique({ where: { id } });
    if (!existing) throw new HttpError('Recipient not found', 404);

    const email = data.email?.trim().toLowerCase();
    const airlineId = data.airlineId ?? existing.airlineId;
    if (email && email !== existing.email) {
      const duplicate = await prisma.claimRecipient.findUnique({
        where: { airlineId_email: { airlineId, email } },
      });
      if (duplicate) {
        throw new HttpError(
        `The email "${email}" is already a recipient for this airline. Use a different address or edit the existing recipient`,
        400
      );
      }
    }

    return prisma.claimRecipient.update({
      where: { id },
      data: {
        email: email ?? existing.email,
        name: data.name !== undefined ? data.name?.trim() || null : existing.name,
        active: data.active ?? existing.active,
        airlineId,
      },
      include: { airline: { select: { id: true, name: true, code: true } } },
    });
  }

  async remove(user: AuthUser, id: string) {
    this.assertArts(user);
    const existing = await prisma.claimRecipient.findUnique({ where: { id } });
    if (!existing) throw new HttpError('Recipient not found', 404);

    const remaining = await prisma.claimRecipient.count({
      where: { airlineId: existing.airlineId, id: { not: id } },
    });

    await prisma.claimRecipient.delete({ where: { id } });
    return { remaining, lastRecipientRemoved: remaining === 0 };
  }
}

export const claimRecipientService = new ClaimRecipientService();
