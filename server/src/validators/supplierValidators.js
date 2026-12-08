import { z } from "zod";

export const listSuppliersSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().optional()
  })
});

export const supplierIdParamSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({}).optional()
});

export const createSupplierSchema = z.object({
  body: z.object({
    name: z.string().min(2).trim(),
    code: z.string().min(1).trim(),
    status: z.enum(["active", "inactive"]).optional().default("active")
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const updateSupplierSchema = z.object({
  body: z
    .object({
      name: z.string().min(2).trim().optional(),
      code: z.string().min(1).trim().optional(),
      status: z.enum(["active", "inactive"]).optional()
    })
    .refine(
      (data) => [data.name, data.code, data.status].some((v) => v !== undefined),
      { message: "At least one field is required" }
    ),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({}).optional()
});
