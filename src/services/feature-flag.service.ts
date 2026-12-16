import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { HttpError } from '../utils/http-error';

export class FeatureFlagService {
  async getClaimsEnabled() {
    const flag = await prisma.featureFlag.findUnique({ where: { key: 'claims' } });
    return { key: 'claims', enabled: flag?.enabled ?? false };
  }

  async setClaimsEnabled(user: { role: Role }, enabled: boolean) {
    if (user.role !== Role.SUPER_ADMIN) {
      throw new HttpError('Only ARTS can change the claims feature flag', 403);
    }
    const flag = await prisma.featureFlag.upsert({
      where: { key: 'claims' },
      create: { key: 'claims', enabled },
      update: { enabled },
    });
    return { key: flag.key, enabled: flag.enabled };
  }
}

export const featureFlagService = new FeatureFlagService();
