import { z } from "zod";

const parkingEnum = z.enum([
  "meet-and-greet",
  "park-and-ride",
  "self-park",
  "station",
  "park-and-stroll"
]);

const addonSchema = z.object({
  name: z.string().max(200),
  price: z.coerce.number().min(0),
  description: z.string().max(2000).optional().default("")
});

export const createProductSchema = z.object({
  body: z.object({
    code: z.string().min(2).max(64).trim(),
    supplierCode: z.string().max(64).optional().default(""),
    name: z.string().min(2).max(255).trim(),
    airport: z.string().max(64).optional().default("*"),
    location: z.string().max(2000).optional().default(""),
    addressLine: z.string().max(2000).optional(),
    postcode: z.string().max(32).optional().default(""),
    telephone: z.string().max(64).optional().default(""),
    latitude: z.string().max(32).optional().default(""),
    longitude: z.string().max(32).optional().default(""),
    logo: z.string().max(255).optional().default(""),
    operatorId: z.union([z.string(), z.number()]).optional(),
    parkingType: parkingEnum.default("park-and-ride"),
    distanceMiles: z.union([z.string(), z.number()]).optional(),
    transferTime: z.union([z.string(), z.number()]).optional(),
    noticePeriod: z.union([z.string(), z.number()]).optional(),
    openingTime: z.string().max(16).optional().default(""),
    closingTime: z.string().max(16).optional().default(""),
    commission: z.union([z.string(), z.number()]).optional(),
    exclusiveWebsiteId: z.union([z.string(), z.number()]).optional(),
    linkedProductCode: z.string().max(64).optional().default(""),
    linkedPriceAmount: z.coerce.number().min(0).optional().default(0),
    directions: z.string().max(8000).optional().default(""),
    introduction: z.string().max(8000).optional().default(""),
    information: z.string().max(8000).optional().default(""),
    securityMeasures: z.string().max(8000).optional().default(""),
    arrivalProcedures: z.string().max(8000).optional().default(""),
    departureProcedures: z.string().max(8000).optional().default(""),
    disabledFacilities: z.string().max(8000).optional().default(""),
    transfers: z.string().max(8000).optional().default(""),
    dailyRate: z.coerce.number().min(0),
    scoreAccessibility: z.coerce.number().min(0).max(100).optional().default(0),
    scoreEfficiency: z.coerce.number().min(0).max(100).optional().default(0),
    scoreSecurity: z.coerce.number().min(0).max(100).optional().default(0),
    usefulInformation: z.string().max(8000).optional().default(""),
    driverContact: z.string().max(255).optional().default(""),
    parkingFacilityContact: z.string().max(8000).optional().default(""),
    whatToDoWhenYouArrive: z.string().max(8000).optional().default(""),
    whatToDoWhenYouReturn: z.string().max(8000).optional().default(""),
    securityInformation: z.string().max(8000).optional().default(""),
    getLimiterTime: z.string().max(32).optional().default(""),
    capacity: z.coerce.number().int().min(0).default(0),
    adjustPricesByCapacity: z.coerce.number().int().min(0).max(2).optional().default(0),
    capacityThresholdOne: z.coerce.number().optional(),
    capacityThresholdTwo: z.coerce.number().optional(),
    capacityThresholdOneIncrease: z.coerce.number().optional(),
    capacityThresholdTwoIncrease: z.coerce.number().optional(),
    status: z.enum(["active", "inactive"]).default("active"),
    features: z.array(z.string()).optional(),
    cancellationPolicy: z.string().optional(),
    addons: z.array(addonSchema).optional().default([]),
    rateBands: z.array(z.unknown()).optional(),
    dateRanges: z.array(z.unknown()).optional(),
    closeOuts: z.array(z.unknown()).optional()
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

/** Same field rules as create; product code is immutable; status optional so omitting it does not force "active". */
export const updateProductSchema = z.object({
  // Partial: omitted fields keep their stored values (productService.updateProduct), and the
  // create schema's defaults are not applied to them.
  body: createProductSchema.shape.body
    .omit({ code: true, status: true })
    .extend({
      status: z.enum(["active", "inactive"]).optional()
    })
    .partial(),
  params: z.object({ id: z.string().min(1) }),
  query: z.object({}).optional()
});
