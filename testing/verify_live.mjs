import puppeteer from 'puppeteer-core';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function testLive() {
  console.log('Launching Chrome from:', chromePath);
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    console.log('1. Signing in as CEO Kavitha Raman (EMP-001)...');
    await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/api/auth/dev-login?id=EMP-001', { waitUntil: 'networkidle2', timeout: 30000 });
    console.log('Current URL after CEO login:', page.url());

    console.log('2. Navigating to visits page with full date range...');
    await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/dashboard/visits?startDate=2026-09-01&endDate=2026-11-20', { waitUntil: 'networkidle2', timeout: 30000 });
    await page.screenshot({ path: 'scripts/ceo_visits.png' });
    console.log('Saved ceo_visits.png');

    const visitsText = await page.evaluate(() => document.body.innerText);
    console.log('Visits sample snippet:', visitsText.slice(0, 700));
    console.log('Contains "DR. ARUN KUMAR":', visitsText.includes('ARUN KUMAR'));
    console.log('Contains "DR. PRIYA SUBRAMANIAN":', visitsText.includes('PRIYA SUBRAMANIAN'));
    console.log('Contains "DR. RAMAN KRISHNAMURTHY":', visitsText.includes('RAMAN KRISHNAMURTHY'));
    console.log('Contains "Lakshmi Priya R":', visitsText.includes('Lakshmi Priya R'));
    console.log('Contains "Ramesh Babu":', visitsText.includes('Ramesh Babu'));

    console.log('3. Navigating to doctors page...');
    await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/dashboard/doctors', { waitUntil: 'networkidle2', timeout: 30000 });
    await page.screenshot({ path: 'scripts/ceo_doctors.png' });
    console.log('Saved ceo_doctors.png');

    const doctorsText = await page.evaluate(() => document.body.innerText);
    console.log('Doctors page snippet:', doctorsText.slice(0, 500));
    console.log('Contains "PRIYA SUBRAMANIAN":', doctorsText.includes('PRIYA SUBRAMANIAN'));
    console.log('Contains "Healing Touch Children Clinic":', doctorsText.includes('Healing Touch Children Clinic'));

  } catch (err) {
    console.error('Test error:', err);
  } finally {
    await browser.close();
  }
}

testLive();
