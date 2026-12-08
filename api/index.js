import { createApp } from '../server/app.js';
import { seedDatabase } from '../server/db/seed.js';

const app = createApp();
seedDatabase(app.locals.db);

export default app;
