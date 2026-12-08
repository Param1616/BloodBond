import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import config from '../config/env.js';

let dbInstance = null;

/**
 * Initialize or return the singleton SQLite DatabaseSync connection.
 * Supports passing ':memory:' or a custom path for isolated tests.
 */
export function getDatabase(customPath) {
    if (customPath) {
        if (customPath !== ':memory:') {
            fs.mkdirSync(path.dirname(customPath), { recursive: true });
        }
        const db = new DatabaseSync(customPath);
        db.exec('PRAGMA foreign_keys = ON;');
        db.exec('PRAGMA journal_mode = WAL;');
        return db;
    }

    if (!dbInstance) {
        if (config.dbPath !== ':memory:') {
            fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
        }
        dbInstance = new DatabaseSync(config.dbPath);
        dbInstance.exec('PRAGMA foreign_keys = ON;');
        dbInstance.exec('PRAGMA journal_mode = WAL;');
    }
    return dbInstance;
}

export function closeDatabase() {
    if (dbInstance) {
        dbInstance.close();
        dbInstance = null;
    }
}
