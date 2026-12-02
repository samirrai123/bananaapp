import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';

const required = ['MONGODB_URI', 'JWT_SECRET'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`Banana Challenge API listening on port ${port}`));
} catch (error) {
  console.error('Unable to connect to MongoDB:', error.message);
  process.exit(1);
}
