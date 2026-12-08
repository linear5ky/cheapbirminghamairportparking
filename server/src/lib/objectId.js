import { randomBytes } from "crypto";

/** 24-char hex id (opaque string, API-compatible with prior Mongo ObjectId strings). */
export const newObjectId = () => randomBytes(12).toString("hex");
