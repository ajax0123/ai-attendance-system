import mongoose from "mongoose";

if (!process.env.MONGODB_URL) {
  throw new Error(
    "MONGODB_URL must be set. Did you forget to provision a database?",
  );
}

let isConnected = false;

export async function connectDB() {
  if (isConnected) {
    return;
  }
  try {
    await mongoose.connect(process.env.MONGODB_URL!);
    isConnected = true;
    console.log("Connected to MongoDB");
  } catch (error) {
    console.error("Failed to connect to MongoDB:", error);
    throw error;
  }
}

export async function disconnectDB() {
  if (isConnected) {
    await mongoose.disconnect();
    isConnected = false;
  }
}

export * from "./schema";
