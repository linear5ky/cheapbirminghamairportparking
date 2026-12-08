import { z } from "zod";

const numericId = z.string().regex(/^\d+$/);

export const listAgentsSchema = z.object({
  body: z.object({}).optional(),
  params: z.record(z.string()).optional(),
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(500).optional(),
    search: z.string().optional()
  })
});

export const agentIdParamSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({ id: numericId }),
  query: z.object({}).optional()
});

export const createAgentSchema = z.object({
  body: z.object({
    agent: z.string().min(2).max(255).trim()
  }),
  params: z.record(z.string()).optional(),
  query: z.record(z.string()).optional()
});

export const patchAgentSchema = z.object({
  body: z
    .object({
      agent: z.string().min(2).max(255).trim().optional()
    })
    .refine((data) => data.agent !== undefined, { message: "At least one field is required" }),
  params: z.object({ id: numericId }),
  query: z.record(z.string()).optional()
});
