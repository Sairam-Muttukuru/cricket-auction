import { z } from 'zod';
import { INR_CRORE, INR_LAKH, PLAYER_ROLES, BATTING_STYLES } from './constants.js';

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(24, 'Username must be at most 24 characters')
  .regex(
    /^[a-zA-Z0-9_]+$/,
    'Username may only contain letters, numbers, and underscores'
  );

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(120, 'Email is too long');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, 'Display name must be at least 2 characters')
  .max(50, 'Display name must be at most 50 characters');

export const registerSchema = z.object({
  displayName: displayNameSchema,
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Enter your username or email')
    .max(120),
  password: z.string().min(1, 'Password is required').max(128),
});

export const updateProfileSchema = z.object({
  displayName: displayNameSchema.optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (val) => val === '' || /^https?:\/\//i.test(val) || val.startsWith('/'),
      'Avatar URL must start with http://, https://, or /'
    )
    .optional(),
  soundEnabled: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: passwordSchema,
});

export const auctionConfigSchema = z
  .object({
    format: z.literal('T20').default('T20'),
    homeCountry: z.string().trim().min(2).max(50).default('India'),
    startingPurse: z
      .number()
      .int()
      .min(1 * INR_CRORE)
      .max(500 * INR_CRORE),
    minSquadSize: z.number().int().min(11).max(25),
    maxSquadSize: z.number().int().min(11).max(25),
    playingXiSize: z.literal(11).default(11),
    maxSubstitutes: z.number().int().min(0).max(8),
    maxOverseasInXi: z.number().int().min(0).max(11),
    minDomesticInXi: z.number().int().min(0).max(11),
    minWicketkeepersInXi: z.number().int().min(0).max(3).default(1),
    defaultBasePrice: z
      .number()
      .int()
      .min(1 * INR_LAKH)
      .max(10 * INR_CRORE),
    bidIncrement: z
      .number()
      .int()
      .min(1 * INR_LAKH)
      .max(5 * INR_CRORE),
    bidTimerSeconds: z.number().int().min(5).max(120),
    reserveMinSquadBudget: z.boolean().default(true),
    unsoldReauctionEnabled: z.boolean().default(true),
    maxTeams: z.number().int().min(2).max(16).default(10),
    retentionEnabled: z.boolean().default(false),
    rtmEnabled: z.boolean().default(false),
  })
  .refine((cfg) => cfg.maxSquadSize >= cfg.minSquadSize, {
    message: 'Max squad size must be at least min squad size',
    path: ['maxSquadSize'],
  })
  .refine((cfg) => cfg.minDomesticInXi + cfg.maxOverseasInXi >= cfg.playingXiSize, {
    message: 'Domestic minimum plus overseas maximum must be at least 11',
    path: ['minDomesticInXi'],
  });

export const playerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  country: z.string().trim().min(2).max(50),
  primaryRole: z.enum(PLAYER_ROLES),
  battingStyle: z.enum(BATTING_STYLES).optional(),
  bowlingStyle: z.string().trim().max(60).optional(),
  basePrice: z.number().int().min(1 * INR_LAKH).max(20 * INR_CRORE),
  imageRef: z.string().trim().max(300).optional(),
});

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6,10}$/, 'Invalid room code format');

/**
 * Format Zod validation errors into a compact field map + summary message.
 */
export function formatZodError(error) {
  const fieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  const firstMessage = error.issues[0]?.message || 'Invalid request payload';
  return { message: firstMessage, fieldErrors };
}
