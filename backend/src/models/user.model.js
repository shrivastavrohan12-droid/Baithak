import mongoose, { Schema } from "mongoose";

const userSchema = new Schema({
  name: { type: String, required: true },
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  tokenHash: { type: String, default: "" },
  tokenExpiresAt: { type: Date, default: null },
});

export const User = mongoose.model("User", userSchema);
