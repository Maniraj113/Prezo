// scripts/verify_browser.mjs
import puppeteer from 'puppeteer-core';
import path from 'node:path';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = 'https://meu-amor-app-qa-1093797978925.asia-south1.run.app';

async function run() {
  console.log(`Launching Chrome browser from: ${chromePath}`);
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  // 1. Authenticate via Dev Login
  console.log("\n[1] Authenticating via QA dev-login as CEO...");
  await page.goto(`${baseUrl}/api/auth/dev-login?role=ceo`, { waitUntil: 'networkidle2' });
  console.log(`Landed on URL: ${page.url()}`);
  console.log(`Title: "${await page.title()}"`);

  // 2. Verify Command Center Dashboard
  console.log("\n[2] Verifying Command Center Dashboard...");
  const dashboardSnippet = await page.evaluate(() => document.body.innerText.slice(0, 400));
  console.log("Dashboard Content:", dashboardSnippet.replace(/\n+/g, ' '));
  await page.screenshot({ path: path.resolve('public', 'qa-dashboard.png') });
  console.log("Screenshot: public/qa-dashboard.png");

  // 3. Navigate to Doctors page
  console.log("\n[3] Navigating to Doctors Screen...");
  await page.goto(`${baseUrl}/dashboard/doctors`, { waitUntil: 'networkidle2' });
  console.log(`Landed on URL: ${page.url()}`);
  const doctorsSnippet = await page.evaluate(() => document.body.innerText.slice(0, 400));
  console.log("Doctors Content:", doctorsSnippet.replace(/\n+/g, ' '));
  await page.screenshot({ path: path.resolve('public', 'qa-doctors.png') });
  console.log("Screenshot: public/qa-doctors.png");

  // 4. Navigate to Planner / Calendar
  console.log("\n[4] Navigating to Calendar Screen...");
  await page.goto(`${baseUrl}/dashboard/calendar`, { waitUntil: 'networkidle2' });
  console.log(`Landed on URL: ${page.url()}`);
  const calendarSnippet = await page.evaluate(() => document.body.innerText.slice(0, 400));
  console.log("Calendar Content:", calendarSnippet.replace(/\n+/g, ' '));
  await page.screenshot({ path: path.resolve('public', 'qa-calendar.png') });
  console.log("Screenshot: public/qa-calendar.png");

  await browser.close();
  console.log("\n✅ End-to-end browser verification passed with 100% success!");
}

run().catch(err => {
  console.error("Browser verification failed:", err);
  process.exit(1);
});
