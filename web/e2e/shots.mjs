// 프로토타입과 Next 앱을 같은 조작으로 찍어 나란히 비교한다. (시스템 Chrome 사용)
// 사용: node e2e/shots.mjs <출력 폴더>
import { chromium } from 'playwright-core';
const OUT = process.argv[2] || '.';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TARGETS = {
  next: 'http://localhost:3100/',
  proto: 'file://' + new URL('../../prototype/ai-log-mockup.html', import.meta.url).pathname,
};
const browser = await chromium.launch({ executablePath: CHROME });
for (const [name, url] of Object.entries(TARGETS)) {
  for (const [vw, vh, tag] of [[1280, 900, 'd'], [390, 844, 'm']]) {
    const page = await browser.newPage({ viewport: { width: vw, height: vh }, reducedMotion: 'reduce' });
    await page.goto(url);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${name}-${tag}-1.png`, fullPage: true });
    await page.getByRole('button', { name: /예시 (파일|대화)로 해 보기 →/ }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${name}-${tag}-2.png`, fullPage: true });
    await page.getByRole('button', { name: '정리하기', exact: true }).click();
    await page.waitForTimeout(300);
    // 첫 후보(존나)를 고르고 순화
    await page.locator('#editor').getByRole('radio', { name: /순화/ }).or(page.locator('#editor').getByRole('button', { name: '순화' })).first().click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/${name}-${tag}-3.png`, fullPage: true });
    // 나머지 후보 모두 처리 → 4단계
    await page.getByRole('button', { name: '욕설: 추천 순화어로 모두 적용' }).click();
    await page.getByRole('button', { name: '학번 추정: 모두 가림' }).click();
    await page.waitForTimeout(200);
    await page.locator('#to4').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${name}-${tag}-4.png`, fullPage: true });
    await page.locator('input[name="o-format"][value="pdf"]').check().catch(() => page.selectOption('#o-format', 'pdf'));
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/${name}-${tag}-4pdf.png`, fullPage: true });
    await page.close();
  }
}
await browser.close();
console.log('done');
