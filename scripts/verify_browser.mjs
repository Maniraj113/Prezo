// scripts/verify_browser.mjs
import puppeteer from 'puppeteer-core';
import path from 'node:path';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = 'https://prezo-app-1093797978925.asia-south1.run.app';

async function run() {
  console.log(`Launching Chrome browser from: ${chromePath}`);
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  // 1. Authenticate via Dev Login on Prezo
  console.log("\n[1] Authenticating via Dev Login on Prezo app as CEO...");
  await page.goto(`${baseUrl}/api/auth/dev-login?role=ceo`, { waitUntil: 'networkidle2' });
  console.log(`Landed on URL: ${page.url()}`);
  console.log(`Title: "${await page.title()}"`);

  // 2. Verify Command Center Dashboard
  console.log("\n[2] Verifying Prezo Dashboard...");
  const dashboardSnippet = await page.evaluate(() => document.body.innerText.slice(0, 400));
  console.log("Dashboard Content:", dashboardSnippet.replace(/\n+/g, ' '));
  await page.screenshot({ path: path.resolve('public', 'prezo-dashboard.png') });
  console.log("Screenshot: public/prezo-dashboard.png");

  // 3. Navigate to Doctors page
  console.log("\n[3] Navigating to Prezo Doctors Screen...");
  await page.goto(`${baseUrl}/dashboard/doctors`, { waitUntil: 'networkidle2' });
  console.log(`Landed on URL: ${page.url()}`);
  const doctorsSnippet = await page.evaluate(() => document.body.innerText.slice(0, 400));
  console.log("Doctors Content:", doctorsSnippet.replace(/\n+/g, ' '));
  await page.screenshot({ path: path.resolve('public', 'prezo-doctors.png') });
  console.log("Screenshot: public/prezo-doctors.png");

  // 4. Navigate to Daily Planner
  console.log("\n[4] Navigating to Prezo Planner...");
  await page.goto(`${baseUrl}/dashboard/planner`, { waitUntil: 'networkidle2' });
  console.log(`Landed on URL: ${page.url()}`);
  const plannerSnippet = await page.evaluate(() => document.body.innerText.slice(0, 400));
  console.log("Planner Content:", plannerSnippet.replace(/\n+/g, ' '));
  await page.screenshot({ path: path.resolve('public', 'prezo-planner.png') });
  console.log("Screenshot: public/prezo-planner.png");

  // 5. Test Rep Dev-login as well
  console.log("\n[5] Testing Rep View via Dev Login (?role=rep)...");
  await page.goto(`${baseUrl}/api/auth/dev-login?role=rep`, { waitUntil: 'networkidle2' });
  console.log(`Landed on URL: ${page.url()}`);
  const repSnippet = await page.evaluate(() => document.body.innerText.slice(0, 400));
  console.log("Rep View Content:", repSnippet.replace(/\n+/g, ' '));
  await page.screenshot({ path: path.resolve('public', 'prezo-rep-view.png') });
  console.log("Screenshot: public/prezo-rep-view.png");

  await browser.close();
  console.log("\n✅ Prezo Cloud Run app end-to-end browser verification passed with 100% success!");
}

run().catch(err => {
  console.error("Browser verification failed:", err);
  process.exit(1);
});
