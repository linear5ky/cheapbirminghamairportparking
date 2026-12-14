import { z } from "zod";

const websiteType = z.enum(["AIRPORT", "PORT"]);

const websiteBodyBase = {
  shortCode: z.string().min(1).max(25).trim(),
  webName: z.string().min(1).max(100).trim(),
  airportName: z.string().max(100).trim().optional().nullable(),
  domain: z.string().min(1).max(100).trim(),
  legalName: z.string().min(1).max(100).trim(),
  email: z.string().email().max(100).trim(),
  type: websiteType,
  code: z.string().max(10).trim().optional().nullable(),
  title: z.string().max(255).trim().optional().nullable(),
  metaDescription: z.string().max(320).trim().optional().nullable(),
  logo: z.string().max(255).trim().optional().nullable(),
  reviews: z.string().max(255).trim().optional().nullable(),
  introduction: z.string().optional().nullable(),
  customerService: z.string().max(25).trim().optional().nullable(),
  footer: z.string().max(255).trim().optional().nullable(),
  termsConditions: z.string().optional().nullable(),
  privacyPolicy: z.string().optional().nullable(),
  contactUs: z.string().optional().nullable(),
  whyChoose: z.string().optional().nullable(),
  headerColor: z.string().min(1).max(255).trim(),
  footerColor: z.string().min(1).max(255).trim(),
  googleAnalyticsId: z.string().max(255).trim().optional().nullable(),
  googleAdwordsId: z.string().max(255).trim().optional().nullable(),
  googleConversionEventId: z.string().max(255).trim().optional().nullable(),
  secretKey: z.string().optional().nullable(),
  publisherKey: z.string().max(255).trim(),
  cur: z.string().min(1).max(100).trim(),
  paymentRedirection: z.string().max(255).trim()
};

export const listWebsitesSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().optional()
  })
});

export const websiteIdParamSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({ id: z.string().regex(/^\d+$/, "id must be numeric") }),
  query: z.object({}).optional()
});

export const createWebsiteSchema = z.object({
  body: z.object(websiteBodyBase),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

const optionalWebsiteBody = z
  .object({
    shortCode: z.string().min(1).max(25).trim().optional(),
    webName: z.string().min(1).max(100).trim().optional(),
    airportName: z.string().max(100).trim().optional().nullable(),
    domain: z.string().min(1).max(100).trim().optional(),
    legalName: z.string().min(1).max(100).trim().optional(),
    email: z.string().email().max(100).trim().optional(),
    type: websiteType.optional(),
    code: z.string().max(10).trim().optional().nullable(),
    title: z.string().max(255).trim().optional().nullable(),
    metaDescription: z.string().max(320).trim().optional().nullable(),
    logo: z.string().max(255).trim().optional().nullable(),
    reviews: z.string().max(255).trim().optional().nullable(),
    introduction: z.string().optional().nullable(),
    customerService: z.string().max(25).trim().optional().nullable(),
    footer: z.string().max(255).trim().optional().nullable(),
    termsConditions: z.string().optional().nullable(),
    privacyPolicy: z.string().optional().nullable(),
    contactUs: z.string().optional().nullable(),
    whyChoose: z.string().optional().nullable(),
    headerColor: z.string().min(1).max(255).trim().optional(),
    footerColor: z.string().min(1).max(255).trim().optional(),
    googleAnalyticsId: z.string().max(255).trim().optional().nullable(),
    googleAdwordsId: z.string().max(255).trim().optional().nullable(),
    googleConversionEventId: z.string().max(255).trim().optional().nullable(),
    secretKey: z.string().optional().nullable(),
    clearSecretKey: z.boolean().optional(),
    publisherKey: z.string().max(255).trim().optional(),
    cur: z.string().min(1).max(100).trim().optional(),
    paymentRedirection: z.string().max(255).trim().optional()
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required"
  });

export const updateWebsiteSchema = z.object({
  body: optionalWebsiteBody,
  params: z.object({ id: z.string().regex(/^\d+$/, "id must be numeric") }),
  query: z.object({}).optional()
});

const optionalPositiveId = z.preprocess((v) => {
  if (v === "" || v === null || v === undefined) return undefined;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}, z.number().int().positive().optional());

/** POST /website/contact-enquiry — legacy `send_contact_us` + `contact.php` form. */
export const contactEnquirySchema = z.object({
  body: z
    .object({
      websiteId: optionalPositiveId,
      code: optionalPositiveId,
      domain: z.string().max(200).optional().nullable(),
      enquiryType: z.enum([
        "General Enquiry",
        "Booking Amendment Needed",
        "Resend My Booking Confirmation",
        "Cancellation"
      ]),
      title: z.enum(["Mr", "Mrs", "Miss", "Ms"]),
      firstName: z.string().min(1).max(100).trim(),
      surname: z.string().min(1).max(100).trim(),
      email: z.string().email().max(120).trim(),
      contactNumber: z.string().min(3).max(40).trim(),
      bookingRef: z.string().max(64).optional().nullable(),
      enquiry: z.string().max(5000).optional().nullable(),
      websiteName: z.string().max(200).optional().nullable()
    })
    .refine(
      (b) =>
        (b.websiteId != null && b.websiteId > 0) ||
        (b.code != null && b.code > 0) ||
        (b.domain != null && String(b.domain).trim() !== ""),
      { message: "Provide websiteId, code, or domain" }
    ),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});
