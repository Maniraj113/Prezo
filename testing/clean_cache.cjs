// scripts/clean_cache.cjs
// Cross-platform .next cache clearing before dev server starts
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Release stale lock on port 3000 if running on Windows to prevent Turbopack ENOENT race conditions
if (process.platform === 'win32') {
  try {
    const netstat = execSync('netstat -ano | findstr :3000 | findstr LISTENING', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    const lines = netstat.trim().split('\n');
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && pid !== '0' && pid !== String(process.pid)) {
        console.log(`Releasing stale background process ${pid} on port 3000...`);
        execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
      }
    }
  } catch (e) {
    // Port 3000 is clean
  }
}

const nextCachePath = path.resolve(__dirname, '../.next');
if (fs.existsSync(nextCachePath)) {
  try {
    fs.rmSync(nextCachePath, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    console.log('Stale .next cache cleared successfully.');
  } catch (err) {
    console.warn('Notice: Could not clean .next cache:', err.message);
  }
}
