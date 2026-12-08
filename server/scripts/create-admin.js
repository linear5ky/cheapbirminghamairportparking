/**
 * Create a staff admin login. There is no default account: run this once after loading the
 * schema, sign in, then add other staff under Admin > Users.
 *
 *   ADMIN_PASSWORD='a long passphrase' npm run create-admin -- you@example.com "First" "Last"
 *
 * Without ADMIN_PASSWORD a random password is generated and printed once.
 */
import { randomBytes } from "crypto";
import { connectDatabase } from "../src/config/database.js";
import { User } from "../src/models/User.js";

const [email, firstName = "Admin", lastName = ""] = process.argv.slice(2);

const run = async () => {
  if (!email || !email.includes("@")) {
    throw new Error("Usage: npm run create-admin -- <email> [first name] [last name]");
  }
  const supplied = process.env.ADMIN_PASSWORD || "";
  if (supplied && supplied.length < 12) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
  }
  const password = supplied || randomBytes(15).toString("base64url");

  await connectDatabase();
  if (await User.findOne({ email: email.toLowerCase().trim() })) {
    throw new Error(`A user with email ${email} already exists.`);
  }
  await User.create({ firstName, lastName, email, password, role: "admin", status: "active" });

  console.log(`Admin created: ${email}`);
  if (!supplied) {
    console.log(`Password (shown once, change it after signing in): ${password}`);
  }
  process.exit(0);
};

run().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
