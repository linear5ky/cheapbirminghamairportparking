import { z } from "zod";

export const saveSettingSchema = z.object({
  body: z.object({
    // Lengths match the tbl_settings columns.
    smtpHost: z.string().max(100).optional().default(""),
    smtpUser: z.string().max(50).optional().default(""),
    smtpPass: z.string().max(100).optional(),
    smtpPort: z.number().int().min(1).max(65535).default(587),
    bccEmail: z.string().email().max(50).optional().or(z.literal("")).default(""),
    fromEmail: z.string().email().max(100).optional().or(z.literal("")).default(""),
    capacityLimit: z.number().int().min(0).default(0)
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});
