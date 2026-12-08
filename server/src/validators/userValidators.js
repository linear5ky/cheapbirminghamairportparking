import { z } from "zod";

/** New users may only be admin or affiliate/agent (`agent`). */
const createUserRoleEnum = z.enum(["admin", "operator", "agent", "driver", "supplier"]);
/** Updates may still reference legacy role slugs until those accounts are migrated. */
const updateUserRoleEnum = z.enum(["admin", "agent", "operator", "driver", "supplier"]);
const statusEnum = z.enum(["active", "inactive", "pending"]);

export const listUsersSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().optional()
  })
});

export const userIdParamSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({}).optional()
});

const accountTypeEnum = z.enum(["Staff", "Client"]);

export const createUserSchema = z.object({
  body: z.object({
    firstName: z.string().min(2).trim(),
    lastName: z.string().trim().optional().default(""),
    email: z.string().email().trim(),
    phone: z.string().optional().default(""),
    password: z.string().min(8),
    role: createUserRoleEnum.optional().default("agent"),
    status: statusEnum.optional().default("active"),
    accountType: accountTypeEnum.optional().default("Staff"),
    airport: z.string().max(64).optional().default("*"),
    operatorId: z
      .union([z.string(), z.number()])
      .optional()
      .transform((v) => (v === undefined || v === null || String(v).trim() === "" ? "*" : String(v).trim())),
    permissions: z.array(z.string().trim()).optional().default([])
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const updateUserSchema = z.object({
  body: z
    .object({
      firstName: z.string().min(2).trim().optional(),
      lastName: z.string().trim().optional(),
      email: z.string().email().trim().optional(),
      phone: z.string().optional(),
      role: updateUserRoleEnum.optional(),
      status: statusEnum.optional(),
      accountType: accountTypeEnum.optional(),
      airport: z.string().max(64).optional(),
      operatorId: z
        .union([z.string(), z.number()])
        .optional()
        .transform((v) =>
          v === undefined ? undefined : v === null || String(v).trim() === "" ? "*" : String(v).trim()
        ),
      permissions: z.array(z.string().trim()).optional()
    })
    .refine(
      (data) =>
        [
          data.firstName,
          data.lastName,
          data.email,
          data.phone,
          data.role,
          data.status,
          data.accountType,
          data.airport,
          data.operatorId,
          data.permissions
        ].some((v) => v !== undefined),
      { message: "At least one field is required" }
    ),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({}).optional()
});

export const resetUserPasswordSchema = z.object({
  body: z.object({
    password: z.string().min(8)
  }),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({}).optional()
});
