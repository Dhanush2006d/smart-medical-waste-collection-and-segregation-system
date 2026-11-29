import mongoose from 'mongoose';
import { env } from './env';
import { logger } from '../utils/logger';

export const connectDatabase = async (uri?: string): Promise<typeof mongoose> => {
  const targetUri = uri || env.mongoUri;
  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(targetUri);
  logger.info('MongoDB connected', { host: conn.connection.host, db: conn.connection.name });
  return conn;
};

export const disconnectDatabase = async (): Promise<void> => {
  await mongoose.disconnect();
};
