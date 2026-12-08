import { z } from "zod";

export const listOperatorsSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().optional(),
    activeOnly: z.enum(["true", "false"]).optional()
  })
});

export const operatorIdParamSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({}).optional()
});

export const createOperatorSchema = z.object({
  body: z.object({
    description: z.string().min(2).trim(),
    parked: z.string().max(10).optional().default(""),
    capacity: z.coerce.number().min(0),
    status: z.enum(["active", "inactive"]).optional().default("active"),
    getLimiterTime: z.string().optional().default("")
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const updateOperatorSchema = z.object({
  body: z
    .object({
      description: z.string().min(2).trim().optional(),
      parked: z.string().max(10).optional(),
      capacity: z.coerce.number().min(0).optional(),
      status: z.enum(["active", "inactive"]).optional(),
      getLimiterTime: z.string().optional()
    })
    .refine(
      (data) =>
        [data.description, data.parked, data.capacity, data.status, data.getLimiterTime].some((v) => v !== undefined),
      { message: "At least one field is required" }
    ),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({}).optional()
});
