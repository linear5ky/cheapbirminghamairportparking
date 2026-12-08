import crypto from "crypto";
import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { RefreshToken, hashRefreshToken } from "../models/RefreshToken.js";
import { AppError } from "../utils/AppError.js";
import { getEffectivePermissions } from "../config/permissions.js";

const issueAccessToken = (userId) =>
  jwt.sign({ sub: userId, typ: "access" }, env.jwtSecret, {
    expiresIn: env.jwtAccessExpiresIn
  });

const refreshExpiresAt = () => {
  const days = env.jwtRefreshExpiresDays;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
};

const issueRefreshToken = async (userId) => {
  const plain = crypto.randomBytes(48).toString("hex");
  const tokenHash = hashRefreshToken(plain);
  await RefreshToken.create({
    user: userId,
    tokenHash,
    expiresAt: refreshExpiresAt()
  });
  return plain;
};

const buildUserDto = (user) => ({
  id: user._id,
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  phone: user.phone || "",
  role: user.role,
  status: user.status,
  permissions: getEffectivePermissions(user)
});

const tokensPayload = async (user) => {
  const accessToken = issueAccessToken(user._id.toString());
  const refreshToken = await issueRefreshToken(user._id);
  return {
    accessToken,
    refreshToken,
    token: accessToken,
    user: buildUserDto(user)
  };
};

export const authService = {
  async register(payload) {
    const email = payload.email.toLowerCase().trim();
    const existing = await User.findOne({ email });
    if (existing) {
      throw new AppError("Email already in use", StatusCodes.CONFLICT);
    }

    const user = await User.create({
      ...payload,
      email,
      phone: payload.phone ?? ""
    });
    return tokensPayload(user);
  },

  async login(email, password) {
    const user = await User.findOne({ email });
    if (!user) {
      throw new AppError("Invalid email or password", StatusCodes.UNAUTHORIZED);
    }

    const validPassword = await user.comparePassword(password);
    if (!validPassword) {
      throw new AppError("Invalid email or password", StatusCodes.UNAUTHORIZED);
    }
    if (user.status !== "active") {
      throw new AppError("User account is not active", StatusCodes.FORBIDDEN);
    }

    return tokensPayload(user);
  },

  async refresh(plainRefreshToken) {
    if (!plainRefreshToken) {
      throw new AppError("Refresh token is required", StatusCodes.BAD_REQUEST);
    }
    const tokenHash = hashRefreshToken(plainRefreshToken);
    const record = await RefreshToken.findOne({ tokenHash });
    if (!record || record.expiresAt < new Date()) {
      throw new AppError("Invalid or expired refresh token", StatusCodes.UNAUTHORIZED);
    }

    await RefreshToken.deleteOne({ _id: record._id });

    const user = await User.findById(record.user);
    if (!user || user.status !== "active") {
      throw new AppError("User is not authorized", StatusCodes.UNAUTHORIZED);
    }

    return tokensPayload(user);
  },

  async logout(plainRefreshToken) {
    if (!plainRefreshToken) {
      return;
    }
    const tokenHash = hashRefreshToken(plainRefreshToken);
    await RefreshToken.deleteOne({ tokenHash });
  },

  async updateProfile(userId, body) {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError("User not found", StatusCodes.NOT_FOUND);
    }
    if (body.email) {
      const nextEmail = body.email.toLowerCase().trim();
      const clash = await User.findOne({ email: nextEmail, _id: { $ne: user._id } });
      if (clash) {
        throw new AppError("Email already in use", StatusCodes.CONFLICT);
      }
      user.email = nextEmail;
    }
    if (body.firstName !== undefined) user.firstName = body.firstName;
    if (body.lastName !== undefined) user.lastName = body.lastName;
    if (body.phone !== undefined) user.phone = body.phone;
    await user.save();
    const fresh = await User.findById(userId);
    return buildUserDto(fresh);
  },

  async changePassword(userId, currentPassword, newPassword) {
    if (currentPassword === newPassword) {
      throw new AppError("New password must be different from the current password", StatusCodes.BAD_REQUEST);
    }
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError("User not found", StatusCodes.NOT_FOUND);
    }
    const valid = await user.comparePassword(currentPassword);
    if (!valid) {
      throw new AppError("Current password is incorrect", StatusCodes.UNAUTHORIZED);
    }
    user.password = newPassword;
    await user.save();
    // Anyone holding an older session must sign in again with the new password.
    await RefreshToken.deleteForUser(userId);
  }
};
