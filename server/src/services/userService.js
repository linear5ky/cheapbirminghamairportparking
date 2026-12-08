import { StatusCodes } from "http-status-codes";
import { User } from "../models/User.js";
import { AppError } from "../utils/AppError.js";
import { RefreshToken } from "../models/RefreshToken.js";

export const userService = {
  async list({ page = 1, limit = 10, search = "" }) {
    const q = {};
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      q.$or = [{ firstName: rx }, { lastName: rx }, { email: rx }, { phone: rx }];
    }
    const skip = (Number(page) - 1) * Number(limit);
    const take = Math.min(Number(limit) || 10, 100);
    const [items, total] = await Promise.all([
      User.find(q).select("-password").sort({ createdAt: -1 }).skip(skip).limit(take),
      User.countDocuments(q)
    ]);
    return { items, total, page: Number(page), limit: take };
  },

  async getById(id) {
    const user = await User.findById(id).select("-password");
    if (!user) {
      throw new AppError("User not found", StatusCodes.NOT_FOUND);
    }
    return user;
  },

  async create(payload) {
    const email = payload.email.toLowerCase().trim();
    const existing = await User.findOne({ email });
    if (existing) {
      throw new AppError("Email already in use", StatusCodes.CONFLICT);
    }
    const created = await User.create({
      firstName: payload.firstName,
      lastName: payload.lastName ?? "",
      email,
      phone: payload.phone ?? "",
      password: payload.password,
      role: payload.role,
      status: payload.status,
      accountType: payload.accountType ?? "Staff",
      airport: payload.airport ?? "*",
      operatorId: payload.operatorId ?? "*",
      permissions: payload.permissions ?? []
    });
    return User.findById(created._id).select("-password");
  },

  async update(id, payload) {
    const user = await User.findById(id);
    if (!user) {
      throw new AppError("User not found", StatusCodes.NOT_FOUND);
    }
    if (payload.email) {
      const nextEmail = payload.email.toLowerCase().trim();
      const clash = await User.findOne({ email: nextEmail, _id: { $ne: user._id } });
      if (clash) {
        throw new AppError("Email already in use", StatusCodes.CONFLICT);
      }
      user.email = nextEmail;
    }
    if (payload.firstName !== undefined) user.firstName = payload.firstName;
    if (payload.lastName !== undefined) user.lastName = payload.lastName;
    if (payload.phone !== undefined) user.phone = payload.phone;
    if (payload.role !== undefined) user.role = payload.role;
    if (payload.status !== undefined) user.status = payload.status;
    if (payload.permissions !== undefined) user.permissions = payload.permissions;
    if (payload.accountType !== undefined) user.accountType = payload.accountType;
    if (payload.airport !== undefined) user.airport = payload.airport;
    if (payload.operatorId !== undefined) user.operatorId = payload.operatorId;
    await user.save();
    return User.findById(id).select("-password");
  },

  async remove(id, actorId) {
    if (String(id) === String(actorId)) {
      throw new AppError("You cannot delete your own account", StatusCodes.BAD_REQUEST);
    }
    const user = await User.findById(id);
    if (!user) {
      throw new AppError("User not found", StatusCodes.NOT_FOUND);
    }
    if (user.role === "admin") {
      const adminCount = await User.countDocuments({ role: "admin", status: "active" });
      if (adminCount <= 1) {
        throw new AppError("Cannot delete the last admin user", StatusCodes.BAD_REQUEST);
      }
    }
    await User.deleteOne({ _id: id });
  },

  async resetPassword(id, newPassword) {
    const user = await User.findById(id);
    if (!user) {
      throw new AppError("User not found", StatusCodes.NOT_FOUND);
    }
    user.password = newPassword;
    await user.save();
    await RefreshToken.deleteForUser(id);
  }
};
