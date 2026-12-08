import { z } from "zod";

const tierSchema = z.object({
  /** Day slot is numeric in DB; clients may send JSON numbers after round-trip. */
  name: z.coerce.string().min(1).trim(),
  dailyRate: z.number().min(0),
  dayRate: z.number().min(0)
});

const rateBandSchema = z.object({
  /** Legacy `tbl_product_band_master.id` before save; used to remap range weekday columns after masters are re-inserted. */
  _id: z.union([z.string(), z.number()]).optional(),
  name: z.string().min(1).trim(),
  dailyRate: z.number().min(0),
  dayRate: z.number().min(0),
  tiers: z.array(tierSchema).default([])
});

const dateRangeSchema = z.object({
  dateFrom: z.string().datetime(),
  dateTo: z.string().datetime(),
  monday: z.string().optional().default(""),
  tuesday: z.string().optional().default(""),
  wednesday: z.string().optional().default(""),
  thursday: z.string().optional().default(""),
  friday: z.string().optional().default(""),
  saturday: z.string().optional().default(""),
  sunday: z.string().optional().default("")
});

const closeOutSchema = z.object({
  closeOutType: z.union([z.literal(1), z.literal(2)]),
  dateFrom: z.string().datetime(),
  dateTo: z.string().datetime()
});

const addonSchema = z.object({
  name: z.string().min(1).trim(),
  price: z.number().min(0),
  description: z.string().optional().default(""),
  active: z.boolean().optional().default(true)
});

export const productIdParamSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({}).optional()
});

export const productQuoteSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({
    departureAt: z.string().datetime(),
    returnAt: z.string().datetime(),
    addonIds: z.string().optional()
  })
});

export const updateProductPricingSchema = z.object({
  body: z.object({
    rateBands: z.array(rateBandSchema).default([]),
    dateRanges: z.array(dateRangeSchema).default([]),
    closeOuts: z.array(closeOutSchema).default([]),
    addons: z.array(addonSchema).default([]),
    adjustPricesByCapacity: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
    capacityThresholdOne: z.number().nullable().optional(),
    capacityThresholdTwo: z.number().nullable().optional(),
    capacityThresholdOneIncrease: z.number().nullable().optional(),
    capacityThresholdTwoIncrease: z.number().nullable().optional(),
    linkedOperator: z.string().nullable().optional(),
    linkedProductCode: z.string().optional(),
    linkedPriceAmount: z.number().min(0).optional()
  }),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({}).optional()
});
