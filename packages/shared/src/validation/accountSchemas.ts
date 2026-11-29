import { z } from 'zod';
import { AvatarSchema } from './socketSchemas.js';

export const EmailSchema = z
  .string()
  .trim()
  .min(3, 'Bitte gib eine gültige E-Mail-Adresse ein.')
  .max(254, 'E-Mail-Adresse ist zu lang.')
  .email('Bitte gib eine gültige E-Mail-Adresse ein.')
  .transform((value) => value.toLowerCase());

export const PasswordSchema = z
  .string()
  .min(8, 'Passwort muss mindestens 8 Zeichen lang sein.')
  .max(128, 'Passwort darf maximal 128 Zeichen lang sein.');

export const AccountDisplayNameSchema = z
  .string()
  .trim()
  .min(2, 'Name muss mindestens 2 Zeichen lang sein.')
  .max(20, 'Name darf maximal 20 Zeichen lang sein.')
  .transform((value) => value.replace(/[\r\n\t]/g, ' '));

export const RegisterAccountSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
  name: AccountDisplayNameSchema,
  avatar: AvatarSchema.optional().default({}),
  acceptPrivacy: z.literal(true, {
    message: 'Bitte akzeptiere die Datenschutzhinweise.',
  }),
  clientRole: z.enum(['tv', 'smartphone']).optional(),
});

export const LoginAccountSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1, 'Bitte gib dein Passwort ein.').max(128),
  clientRole: z.enum(['tv', 'smartphone']).optional(),
});

export const UpdateAccountProfileSchema = z.object({
  name: AccountDisplayNameSchema,
  avatar: AvatarSchema.optional().default({}),
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Bitte aktuelles Passwort eingeben.').max(128),
  newPassword: PasswordSchema,
});

export const RequestPasswordResetSchema = z.object({
  email: EmailSchema,
});

export const ConfirmPasswordResetSchema = z.object({
  token: z.string().trim().min(6, 'Ungültiger Code oder Link.').max(200),
  newPassword: PasswordSchema,
});

export const VerifyEmailSchema = z.object({
  token: z.string().trim().min(6, 'Ungültiger Bestätigungscode.').max(200),
});

export const DeleteAccountSchema = z.object({
  password: z.string().min(1, 'Bitte Passwort zur Bestätigung eingeben.').max(128),
});
