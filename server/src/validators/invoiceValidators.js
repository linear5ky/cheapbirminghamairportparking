import { z } from "zod";

export const generateInvoiceSchema = z.object({
  body: z.object({
    invoiceType: z.enum(["admin", "operator"]),
    airport: z.string().optional().default(""),
    operatorName: z.string().optional().default(""),
    fromDate: z.string().datetime(),
    toDate: z.string().datetime(),
    notes: z.string().optional().default(""),
    /** Only include bookings in these statuses (empty = all in date range) */
    statuses: z.array(z.enum(["new", "confirmed", "cancelled", "no_show", "refunded", "completed"])).optional()
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const bookingAccountSchema = z.object({
  body: z.object({
    airport: z.string().min(2),
    fromDate: z.string().datetime(),
    toDate: z.string().datetime(),
    googleCost: z.number().min(0).default(0),
    googleCostRefund: z.number().min(0).default(0),
    disputeAmount: z.number().min(0).default(0),
    officeCost: z.number().min(0).default(0),
    customAdjustments: z.array(
      z.object({
        label: z.string().min(1),
        value: z.number()
      })
    ).optional().default([]),
    screenshotUrl: z.string().url().optional().or(z.literal("")).default("")
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});
