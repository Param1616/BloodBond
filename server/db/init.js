import { getDatabase, closeDatabase } from './database.js';
import { runMigrations } from './migrations.js';

const db = getDatabase();
runMigrations(db);
console.log('BloodBond database schema initialized successfully.');
closeDatabase();
