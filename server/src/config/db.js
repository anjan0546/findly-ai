import dns from 'dns';
import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDB() {
  if (!env.mongoUri) {
    throw new Error('Database connection URI (MONGO_URI) is missing');
  }

  mongoose.set('strictQuery', true);

  try {
    const conn = await mongoose.connect(env.mongoUri);
    console.log(
      `MongoDB connected successfully: host=${conn.connection.host} db=${conn.connection.name}`
    );
    return conn;
  } catch (error) {
    if (error.message?.includes('querySrv') && env.mongoUri.startsWith('mongodb+srv://')) {
      try {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        const conn = await mongoose.connect(env.mongoUri);
        console.log(
          `MongoDB connected successfully: host=${conn.connection.host} db=${conn.connection.name}`
        );
        return conn;
      } catch (retryError) {
        console.error(`MongoDB connection failed: ${retryError.message}`);
        throw retryError;
      }
    }

    console.error(`MongoDB connection failed: ${error.message}`);
    throw error;
  }
}
