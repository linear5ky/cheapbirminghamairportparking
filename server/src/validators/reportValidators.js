import { z } from "zod";

export const reportFilterSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    fromDate: z.string().datetime().optional(),
    toDate: z.string().datetime().optional(),
    airport: z.string().optional(),
    status: z.string().optional(),
    source: z.string().optional(),
    /** For passenger volume: which date field to bucket */
    anchor: z.enum(["departure", "return"]).optional()
  })
});

/** Legacy promotion report filters (`DateFrom` / `DateTo` as YYYY-MM-DD or ISO). */
export const promotionReportSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    DateFrom: z.coerce.date(),
    DateTo: z.coerce.date(),
    code: z.string().optional(),
    agent: z.string().optional(),
    website: z.string().optional(),
    status: z.string().optional(),
    includeAllPromotions: z.enum(["true", "false"]).optional()
  })
});
