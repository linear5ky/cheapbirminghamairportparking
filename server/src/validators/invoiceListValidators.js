import { z } from "zod";

export const invoiceListQuerySchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    invoiceType: z.enum(["admin", "operator"]).optional(),
    airport: z.string().optional(),
    fromDate: z.string().datetime().optional(),
    toDate: z.string().datetime().optional()
  })
});
