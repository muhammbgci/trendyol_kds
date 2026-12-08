const mysql = require('mysql2/promise');

const host = process.env.DB_HOST || 'localhost';
const yerel = ['localhost', '127.0.0.1', '::1'].includes(host);

const pool = mysql.createPool({
  host,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'trendyol_kds',
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true, // DECIMAL kolonları sayı olarak gelsin
  // MySQL 8'in varsayılan caching_sha2_password doğrulaması, SSL'siz bağlantıda sunucunun
  // açık anahtarını ister. Yerel geliştirmede buna izin verilir; uzak sunucuda SSL kullanın
  // veya DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true ile bilerek açın.
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL
    ? process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true'
    : yerel,
});

module.exports = pool;
