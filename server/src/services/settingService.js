import { Setting } from "../models/Setting.js";

/** The SMTP password is write-only: the API only says whether one is saved, and a blank one keeps it. */
const toPublic = (setting) => {
  if (!setting) return setting;
  const { smtpPass, ...rest } = setting;
  return { ...rest, smtpPassConfigured: Boolean(smtpPass) };
};

export const settingService = {
  async getGlobal() {
    const setting = await Setting.findOne({ key: "global" });
    return toPublic(setting || (await Setting.create({ key: "global" })));
  },

  async saveGlobal(payload) {
    const patch = { ...payload };
    if (!String(patch.smtpPass || "").trim()) delete patch.smtpPass;
    return toPublic(await Setting.findOneAndUpdate({ key: "global" }, patch, { upsert: true, new: true }));
  }
};
