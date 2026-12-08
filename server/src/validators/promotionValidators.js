import { z } from "zod";

function toYmd(v) {
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

const promoBody = z.object({
  code: z.string().min(2).max(48),
  promotionalName: z.string().min(1).max(200),
  amount: z.coerce.number().min(0),
  discountType: z.enum(["percent", "fixed"]),
  validFrom: z.coerce.date(),
  validTo: z.coerce.date(),
  agent: z.string().min(1).max(160),
  agentId: z.string().max(160).optional().default(""),
  website: z.string().min(1).max(160)
});

export const listPromotionsSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    code: z.string().optional(),
    agent: z.string().optional(),
    agentId: z.string().optional(),
    website: z.string().optional(),
    validActive: z.enum(["true", "false"]).optional(),
    createdFrom: z.string().optional(),
    createdTo: z.string().optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional()
  })
});

/** Legacy `tbl_promotions.id` is numeric; API exposes it as `_id` / route param string. */
export const promotionIdSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({
    id: z.string().regex(/^\d+$/, "id must be numeric")
  }),
  query: z.object({}).optional()
});

export const createPromotionSchema = z.object({
  body: promoBody
    .refine((data) => toYmd(data.validTo) >= toYmd(data.validFrom), {
      message: "Valid to must be on or after valid from",
      path: ["validTo"]
    })
    .refine((data) => toYmd(data.validFrom) >= new Date().toISOString().slice(0, 10), {
      message: "Valid from cannot be before today",
      path: ["validFrom"]
    }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const patchPromotionSchema = z.object({
  params: promotionIdSchema.shape.params,
  body: promoBody.partial().refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required"
  }),
  query: z.object({}).optional()
});
