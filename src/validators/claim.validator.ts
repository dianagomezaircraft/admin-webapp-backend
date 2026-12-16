import { z } from 'zod';

export const apiClaimTypes = ['incident', 'majorLoss', 'injuries', 'liability'] as const;
export const apiClaimStatuses = [
  'open',
  'inReview',
  'awaitingYou',
  'settled',
  'closed',
] as const;

export type ApiClaimType = (typeof apiClaimTypes)[number];
export type ApiClaimStatus = (typeof apiClaimStatuses)[number];

const emptyToUndefined = (value: unknown) => {
  if (value === '' || value === null) return undefined;
  return value;
};

const optionalString = z.preprocess(emptyToUndefined, z.string().trim().max(500).optional());
const optionalText = z.preprocess(emptyToUndefined, z.string().trim().max(8000).optional());
const requiredString = z.string().trim().min(1).max(500);
const optionalBoolean = z.boolean().optional().nullable();

const attachmentSchema = z.object({
  name: requiredString,
  sizeLabel: optionalString,
  mimeType: optionalString,
  url: z.preprocess(emptyToUndefined, z.string().url().optional()),
  isPhoto: z.boolean().optional().default(false),
});

const dateSchema = z.preprocess((value) => {
  if (value instanceof Date) return value;
  if (typeof value === 'string' && value.trim()) return new Date(value);
  return value;
}, z.date());

const timeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm');

export const claimFormBaseSchema = z.object({
  type: z.enum(apiClaimTypes),
  fullName: requiredString,
  airline: requiredString,
  email: z.string().trim().email(),
  phone: requiredString,
  date: dateSchema,
  time: timeSchema,
  location: requiredString,
  policyNumber: optionalString,
  category: optionalString,
  registration: optionalString,
  aircraftType: optionalString,
  flightNumber: optionalString,
  flightPhase: optionalString,
  aircraftStatus: optionalString,
  description: optionalText,
  estimatedAmount: optionalString,
  damageOccurred: optionalBoolean,
  damageDescription: optionalText,
  injuriesOccurred: optionalBoolean,
  injuriesText: optionalText,
  thirdPartyInvolved: optionalBoolean,
  thirdPartyName: optionalString,
  thirdPartyType: optionalString,
  thirdPartyContact: optionalString,
  theirInsurer: optionalString,
  authoritiesNotified: optionalBoolean,
  authorityRef: optionalString,
  injuredName: optionalString,
  injuredRole: optionalString,
  numberInjured: optionalString,
  severity: optionalString,
  medicalAttention: optionalBoolean,
  hospital: optionalString,
  witnesses: optionalText,
  claimDamage: optionalText,
  amountClaimed: optionalString,
  writtenClaim: optionalBoolean,
  legalAction: optionalBoolean,
  lawyer: optionalString,
  attachments: z.array(attachmentSchema).optional().default([]),
  idempotencyKey: optionalString,
  airlineId: optionalString,
});

export const claimFormSchema = claimFormBaseSchema.superRefine((data, ctx) => {
    const missing = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });

    const requireValue = (path: keyof typeof data, message: string) => {
      const value = data[path];
      if (value === undefined || value === null || value === '') {
        missing(path, message);
      }
    };

    const requireBool = (path: keyof typeof data, message: string) => {
      if (typeof data[path] !== 'boolean') {
        missing(path, message);
      }
    };

    if (data.type === 'majorLoss') {
      requireValue('category', 'Category is required');
      requireValue('registration', 'Registration is required');
      requireValue('aircraftType', 'Aircraft type is required');
      requireValue('aircraftStatus', 'Aircraft status is required');
      if (!data.description) missing('description', 'Describe the damage');
      requireBool('thirdPartyInvolved', 'Answer whether a third party was involved');
      requireBool('authoritiesNotified', 'Answer whether authorities were notified');
      if (data.thirdPartyInvolved === true) {
        requireValue('thirdPartyName', 'Third party name is required');
      }
    }

    if (data.type === 'incident') {
      requireValue('category', 'Category is required');
      requireValue('registration', 'Registration is required');
      requireValue('aircraftType', 'Aircraft type is required');
      if (!data.description) missing('description', 'Describe what happened');
      requireBool('damageOccurred', 'Answer whether there was damage');
      if (data.damageOccurred === true && !data.damageDescription) {
        missing('damageDescription', 'Describe the damage');
      }
      requireBool('injuriesOccurred', 'Answer whether there were injuries');
      requireBool('authoritiesNotified', 'Answer whether authorities were notified');
    }

    if (data.type === 'injuries') {
      requireValue('injuredRole', 'Injured person role is required');
      requireValue('numberInjured', 'Number of injured people is required');
      requireValue('severity', 'Severity is required');
      if (!data.description) missing('description', 'Describe the injuries');
      requireBool('medicalAttention', 'Answer whether medical attention was given');
      if (data.medicalAttention === true) {
        requireValue('hospital', 'Hospital is required');
      }
      requireBool('authoritiesNotified', 'Answer whether authorities were notified');
    }

    if (data.type === 'liability') {
      requireValue('thirdPartyName', 'Third party name is required');
      if (!data.claimDamage) missing('claimDamage', 'Describe the damage or loss');
      requireBool('writtenClaim', 'Answer whether a written claim was received');
      requireBool('legalAction', 'Answer whether legal action was taken');
      requireBool('authoritiesNotified', 'Answer whether authorities were notified');
    }
  });

export const updateClaimSchema = claimFormBaseSchema.partial();

export const updateClaimStatusSchema = z.object({
  status: z.enum(apiClaimStatuses),
  expectedStatus: z.enum(apiClaimStatuses),
  note: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(2000).optional()
  ),
});

export const listClaimsQuerySchema = z.object({
  status: z.enum(apiClaimStatuses).optional(),
  estado: z.string().trim().optional(),
  type: z.enum(apiClaimTypes).optional(),
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
  airlineId: z.string().uuid().optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  cursor: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export const recipientSchema = z.object({
  airlineId: z.string().uuid(),
  email: z.string().trim().email(),
  name: optionalString,
  active: z.boolean().optional(),
});

export const updateRecipientSchema = recipientSchema.partial().extend({
  email: z.string().trim().email().optional(),
});

export const addAttachmentsSchema = z.object({
  attachments: z.array(attachmentSchema).min(1),
});

export type ClaimFormInput = z.infer<typeof claimFormSchema>;
export type UpdateClaimInput = z.infer<typeof updateClaimSchema>;
