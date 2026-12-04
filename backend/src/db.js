
const mysql = require('mysql2/promise');

// Determine which database to use
const useCloudDatabase = process.env.DB_MODE === 'cloud';

// Enable SSL only when DB_SSL is set to true
const useSSL = process.env.DB_SSL === 'true';

// Database configuration
const databaseConfig = useCloudDatabase
  ? {
      host: process.env.CLOUD_DB_HOST,
      port: Number(process.env.CLOUD_DB_PORT || 3306),
      user: process.env.CLOUD_DB_USER,
      password: process.env.CLOUD_DB_PASSWORD,
      database: process.env.CLOUD_DB_NAME,

      // Cloud database SSL configuration
      ...(useSSL ? { ssl: {} } : {})
    }
  : {
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'psm_db'
    };

// Create MySQL connection pool
const db = mysql.createPool({
  ...databaseConfig,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true
});

module.exports = db;
