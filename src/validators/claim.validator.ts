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

const TYPE_LIST = 'incident, major_loss, injuries, liability';

function normalizeClaimType(value: unknown) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === 'major_loss' ? 'majorLoss' : trimmed;
}
const STATUS_LIST = apiClaimStatuses.join(', ');

const emptyToUndefined = (value: unknown) => {
  if (value === '' || value === null) return undefined;
  return value;
};

const reqStr = (label: string) =>
  z
    .string({ error: `${label} is required and must be a string` })
    .trim()
    .min(1, `${label} cannot be empty`)
    .max(500, `${label} must be 500 characters or fewer`);

const optionalString = z.preprocess(
  emptyToUndefined,
  z.string().trim().max(500, 'This field must be 500 characters or fewer').optional()
);
const optionalText = z.preprocess(
  emptyToUndefined,
  z.string().trim().max(8000, 'This field must be 8000 characters or fewer').optional()
);
const optionalBoolean = z.boolean({ error: 'This field must be true or false' }).optional().nullable();

const attachmentSchema = z.object({
  name: reqStr('Attachment name'),
  sizeLabel: optionalString,
  mimeType: optionalString,
  url: z.preprocess(
    emptyToUndefined,
    z.string().url('Attachment url must be a valid URL (for example https://...)').optional()
  ),
  isPhoto: z.boolean({ error: 'isPhoto must be true or false' }).optional().default(false),
});

const dateSchema = z.preprocess((value) => {
  if (value instanceof Date) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed;
  }
  return value;
}, z.date({ error: 'date is required. Use an ISO date such as 2026-11-28' }));

const timeSchema = z
  .string({ error: 'time is required and must be a string' })
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time must be 24-hour HH:mm (for example 14:30)');

export const claimFormBaseSchema = z.object({
  type: z.preprocess(
    normalizeClaimType,
    z.enum(apiClaimTypes, {
      error: `type is required and must be one of: ${TYPE_LIST}`,
    })
  ),
  fullName: reqStr('fullName'),
  airline: reqStr('airline'),
  email: z
    .string({ error: 'email is required and must be a string' })
    .trim()
    .email('email must be a valid address (for example name@airline.com)'),
  phone: reqStr('phone'),
  date: dateSchema,
  time: timeSchema,
  location: reqStr('location'),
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
    requireValue(
      'category',
      'category is required for a majorLoss claim (for example Hull - serious damage, Catastrophe, Total loss, Other)'
    );
    requireValue('registration', 'registration is required for a majorLoss claim (aircraft tail number)');
    requireValue('aircraftType', 'aircraftType is required for a majorLoss claim');
    requireValue(
      'aircraftStatus',
      'aircraftStatus is required for a majorLoss claim (Damaged - not airworthy, Damaged - airworthy, or Unknown)'
    );
    if (!data.description) {
      missing('description', 'description is required for a majorLoss claim. Describe the damage');
    }
    requireBool(
      'thirdPartyInvolved',
      'thirdPartyInvolved is required for a majorLoss claim. Send true or false'
    );
    requireBool(
      'authoritiesNotified',
      'authoritiesNotified is required for a majorLoss claim. Send true or false'
    );
    if (data.thirdPartyInvolved === true) {
      requireValue(
        'thirdPartyName',
        'thirdPartyName is required when thirdPartyInvolved is true'
      );
    }
  }

  if (data.type === 'incident') {
    requireValue(
      'category',
      'category is required for an incident claim (Ground collision, Foreign object damage, Bird strike, Weather, or Other)'
    );
    requireValue('registration', 'registration is required for an incident claim (aircraft tail number)');
    requireValue('aircraftType', 'aircraftType is required for an incident claim');
    if (!data.description) {
      missing('description', 'description is required for an incident claim. Describe what happened');
    }
    requireBool(
      'damageOccurred',
      'damageOccurred is required for an incident claim. Send true or false'
    );
    if (data.damageOccurred === true && !data.damageDescription) {
      missing(
        'damageDescription',
        'damageDescription is required when damageOccurred is true. Describe the damage'
      );
    }
    requireBool(
      'injuriesOccurred',
      'injuriesOccurred is required for an incident claim. Send true or false'
    );
    requireBool(
      'authoritiesNotified',
      'authoritiesNotified is required for an incident claim. Send true or false'
    );
  }

  if (data.type === 'injuries') {
    requireValue(
      'injuredRole',
      'injuredRole is required for an injuries claim (Passenger, Crew, Ground staff, or Third party)'
    );
    requireValue('numberInjured', 'numberInjured is required for an injuries claim');
    requireValue('severity', 'severity is required for an injuries claim (Minor, Serious, or Fatal)');
    if (!data.description) {
      missing('description', 'description is required for an injuries claim. Describe the injuries');
    }
    requireBool(
      'medicalAttention',
      'medicalAttention is required for an injuries claim. Send true or false'
    );
    if (data.medicalAttention === true) {
      requireValue('hospital', 'hospital is required when medicalAttention is true');
    }
    requireBool(
      'authoritiesNotified',
      'authoritiesNotified is required for an injuries claim. Send true or false'
    );
  }

  if (data.type === 'liability') {
    requireValue('thirdPartyName', 'thirdPartyName is required for a liability claim');
    if (!data.claimDamage) {
      missing('claimDamage', 'claimDamage is required for a liability claim. Describe the damage or loss');
    }
    requireBool(
      'writtenClaim',
      'writtenClaim is required for a liability claim. Send true or false (was a written claim received?)'
    );
    requireBool(
      'legalAction',
      'legalAction is required for a liability claim. Send true or false'
    );
    requireBool(
      'authoritiesNotified',
      'authoritiesNotified is required for a liability claim. Send true or false'
    );
  }
});

export const updateClaimSchema = claimFormBaseSchema.partial();

export const assignClaimAgentSchema = z.object({
  agentId: z.string({ error: 'agentId is required' }).uuid('agentId must be a UUID'),
  expectedAgentId: z
    .string()
    .uuid('expectedAgentId must be a UUID or null')
    .nullable(),
});

export const updateClaimStatusSchema = z.object({
  status: z.enum(apiClaimStatuses, {
    error: `status is required and must be one of: ${STATUS_LIST}`,
  }),
  expectedStatus: z.enum(apiClaimStatuses, {
    error: `expectedStatus is required (the current status you last read) and must be one of: ${STATUS_LIST}`,
  }),
  note: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(2000, 'note must be 2000 characters or fewer').optional()
  ),
});

export const listClaimsQuerySchema = z.object({
  status: z
    .enum(apiClaimStatuses, { error: `status must be one of: ${STATUS_LIST}` })
    .optional(),
  estado: z.string().trim().optional(),
  type: z.preprocess(
    normalizeClaimType,
    z.enum(apiClaimTypes, { error: `type must be one of: ${TYPE_LIST}` }).optional()
  ),
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1, 'page must be an integer of 1 or greater').optional().default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1, 'pageSize must be at least 1')
    .max(100, 'pageSize cannot be greater than 100')
    .optional()
    .default(20),
  airlineId: z.string().uuid('airlineId must be a UUID').optional(),
  assignedTo: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .refine(
        (value) => value.toLowerCase() === 'unassigned' || z.string().uuid().safeParse(value).success,
        'assignedTo must be an agent UUID or unassigned'
      )
      .transform((value) => (value.toLowerCase() === 'unassigned' ? 'unassigned' : value))
      .optional()
  ),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  cursor: z.string().trim().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'limit must be at least 1')
    .max(50, 'limit cannot be greater than 50')
    .optional()
    .default(10),
});

export const createClaimMessageSchema = z.object({
  body: z
    .string({ error: 'body is required' })
    .trim()
    .min(1, 'body cannot be empty')
    .max(5000, 'body must be 5000 characters or fewer'),
});

export const listClaimMessagesQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1, 'limit must be at least 1')
    .max(50, 'limit cannot be greater than 50')
    .optional()
    .default(20),
  before: z.string().trim().min(1, 'before cannot be empty').optional(),
});

export const recipientSchema = z.object({
  airlineId: z.string({ error: 'airlineId is required' }).uuid('airlineId must be a UUID'),
  email: z
    .string({ error: 'email is required' })
    .trim()
    .email('email must be a valid address (for example ana@airline.com)'),
  name: optionalString,
  active: z.boolean({ error: 'active must be true or false' }).optional(),
});

export const updateRecipientSchema = recipientSchema.partial().extend({
  email: z.string().trim().email('email must be a valid address (for example ana@airline.com)').optional(),
});

export const authorizedAgentSchema = z.object({
  email: z
    .string({ error: 'email is required' })
    .trim()
    .email('email must be a valid address (for example agent@arts.com)'),
  name: optionalString,
  active: z.boolean({ error: 'active must be true or false' }).optional(),
});

export const updateAuthorizedAgentSchema = authorizedAgentSchema.partial();

export const addAttachmentsSchema = z.object({
  attachments: z
    .array(attachmentSchema, { error: 'attachments must be an array' })
    .min(1, 'Send at least one attachment in the attachments array'),
});

export type ClaimFormInput = z.infer<typeof claimFormSchema>;
export type UpdateClaimInput = z.infer<typeof updateClaimSchema>;
