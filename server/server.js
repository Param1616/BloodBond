import config from './config/env.js';
import { createApp } from './app.js';
import { seedDatabase } from './db/seed.js';

const app = createApp();
seedDatabase(app.locals.db);

app.listen(config.port, () => {
    console.log(`BloodBond server running at http://localhost:${config.port}`);
});
