import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { HttpError } from '../utils/http-error';

interface AuthUser {
  role: Role;
}

export class AuthorizedAgentService {
  private assertArts(user: AuthUser) {
    if (user.role !== Role.SUPER_ADMIN) {
      throw new HttpError('Only ARTS can manage authorized agents', 403);
    }
  }

  list(user: AuthUser, activeOnly = false) {
    this.assertArts(user);
    return prisma.authorizedAgent.findMany({
      where: activeOnly ? { active: true } : undefined,
      orderBy: { email: 'asc' },
    });
  }

  async create(user: AuthUser, data: { email: string; name?: string; active?: boolean }) {
    this.assertArts(user);
    const email = data.email.trim().toLowerCase();
    const duplicate = await prisma.authorizedAgent.findUnique({ where: { email } });
    if (duplicate) {
      throw new HttpError(`The email "${email}" is already an authorized agent`, 400);
    }
    return prisma.authorizedAgent.create({
      data: {
        email,
        name: data.name?.trim() || null,
        active: data.active ?? true,
      },
    });
  }

  async update(
    user: AuthUser,
    id: string,
    data: { email?: string; name?: string; active?: boolean }
  ) {
    this.assertArts(user);
    const existing = await prisma.authorizedAgent.findUnique({ where: { id } });
    if (!existing) throw new HttpError('Authorized agent not found', 404);
    const email = data.email?.trim().toLowerCase();
    if (email && email !== existing.email) {
      const duplicate = await prisma.authorizedAgent.findUnique({ where: { email } });
      if (duplicate) {
        throw new HttpError(`The email "${email}" is already an authorized agent`, 400);
      }
    }
    return prisma.authorizedAgent.update({
      where: { id },
      data: {
        email: email ?? existing.email,
        name: data.name !== undefined ? data.name.trim() || null : existing.name,
        active: data.active ?? existing.active,
      },
    });
  }

  async listRejected(user: AuthUser) {
    this.assertArts(user);
    return prisma.inboundRejected.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }
}

export const authorizedAgentService = new AuthorizedAgentService();
