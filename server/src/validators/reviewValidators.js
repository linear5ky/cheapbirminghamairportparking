import { z } from "zod";

export const publicReviewGetSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    code: z.string().min(1).max(64)
  })
});

export const addReviewSchema = z.object({
  body: z.object({
    reference: z.string().min(2).max(64),
    websiteCode: z.string().min(1).max(64),
    rating: z.number().int().min(1).max(5),
    description: z.string().max(2000).optional().default("")
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const updateReviewStatusSchema = z.object({
  body: z.object({
    status: z.enum(["pending", "published", "hidden", "deleted"])
  }),
  params: z.object({
    id: z.string()
  }),
  query: z.object({}).optional()
});
