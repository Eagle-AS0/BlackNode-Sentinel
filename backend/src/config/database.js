const mongoose = require('mongoose');
const logger = require('./logger');
const { isProduction } = require('./env');

const connectDB = async () => {
  const mongoURI = process.env.MONGODB_URI || (isProduction() ? null : 'mongodb://localhost:27017/blacknode-sentinel');
  if (!mongoURI) throw new Error('MONGODB_URI is required');
  const connection = await mongoose.connect(mongoURI, { serverSelectionTimeoutMS: 5000 });
  logger.info(`MongoDB connected: ${connection.connection.host}`);
  return connection;
};
module.exports = connectDB;
