import { z } from "zod";

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(8)
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const registerSchema = z.object({
  body: z.object({
    firstName: z.string().min(2),
    lastName: z.string().min(2),
    email: z.string().email(),
    phone: z.string().optional().default(""),
    password: z.string().min(8),
    role: z.enum(["admin", "agent"]).optional()
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const updateProfileSchema = z.object({
  body: z
    .object({
      firstName: z.string().min(2).trim().optional(),
      lastName: z.string().min(2).trim().optional(),
      email: z.string().email().trim().optional(),
      phone: z.string().optional()
    })
    .refine(
      (data) =>
        [data.firstName, data.lastName, data.email, data.phone].some((v) => v !== undefined),
      { message: "At least one field is required" }
    ),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(8),
    newPassword: z.string().min(8)
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const refreshSchema = z.object({
  body: z.record(z.unknown()).optional().default({}),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const logoutSchema = z.object({
  body: z.record(z.unknown()).optional().default({}),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});
