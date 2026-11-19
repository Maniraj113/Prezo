// .agents/skills/db-validator/scripts/validate.js
// Automated validator for SQL schema files

import fs from 'node:fs';

const filePath = process.argv[2];
if (!filePath) {
  console.error("Usage: node validate.js <path-to-sql-file>");
  process.exit(1);
}

const sql = fs.readFileSync(filePath, 'utf-8');
const lines = sql.split('\n');

let errors = [];
let warnings = [];

// 1. Block DROP TABLE statements
lines.forEach((line, index) => {
  const trimmed = line.trim();
  if (/^DROP\s+TABLE/i.test(trimmed)) {
    errors.push(`Line ${index + 1}: DROP TABLE statements are prohibited: "${trimmed}"`);
  }
});

// 2. Check CREATE TABLE snake_case and id primary key
const createTableRegex = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+([a-zA-Z0-9_]+)\s*\(([\s\S]*?)\);/gi;
let match;
while ((match = createTableRegex.exec(sql)) !== null) {
  const tableName = match[1];
  const tableBody = match[2];

  // Check snake_case
  if (!/^[a-z0-9_]+$/.test(tableName)) {
    errors.push(`Table "${tableName}" is not in snake_case.`);
  }

  // Check primary key id
  const hasIdPrimaryKey = /^\s*id\s+[a-zA-Z0-9_]+(?:\s+PRIMARY\s+KEY|\s+DEFAULT[\s\S]*?PRIMARY\s+KEY)/im.test(tableBody) ||
                          /PRIMARY\s+KEY\s*\(\s*id\s*\)/i.test(tableBody);
  if (!hasIdPrimaryKey) {
    errors.push(`Table "${tableName}" is missing required primary key 'id'.`);
  }
}

if (errors.length > 0) {
  console.error("❌ SQL Schema Validation Failed:");
  errors.forEach(e => console.error(`  - ${e}`));
  process.exit(1);
} else {
  console.log(`✅ SQL Schema Validation Passed for ${filePath}!`);
}
