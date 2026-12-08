import { AuditLog } from "../models/AuditLog.js";

export const auditService = {
  async logFromRequest(req, { actorId, action, resource, resourceId = "", metadata = {} }) {
    try {
      await AuditLog.create({
        actor: actorId || req.user?._id,
        action,
        resource,
        resourceId: resourceId ? String(resourceId) : "",
        metadata,
        ip: req.ip || req.socket?.remoteAddress || "",
        userAgent: req.get("user-agent") || ""
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("audit log failed", err.message);
    }
  },

  async list({ page = 1, limit = 50, resource, action }) {
    const query = {};
    if (resource) query.resource = resource;
    if (action) query.action = action;

    const skip = (Number(page) - 1) * Number(limit);
    const [items, total] = await Promise.all([
      AuditLog.find(query)
        .populate("actor", "firstName lastName email role")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Math.min(Number(limit), 100)),
      AuditLog.countDocuments(query)
    ]);

    return { items, total, page: Number(page), limit: Number(limit) };
  }
};
