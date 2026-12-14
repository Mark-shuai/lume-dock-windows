const fs = require('node:fs');
const path = require('node:path');

async function safeCaptureToFile(targetWin, outFile, label = path.basename(outFile)) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      targetWin.webContents?.invalidate?.();
      await new Promise(resolve => setTimeout(resolve, attempt === 0 ? 120 : 300));
      const img = await targetWin.capturePage();
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, img.toPNG());
      return true;
    } catch (err) {
      if (attempt === 2) {
        if (/UnknownVizError/i.test(String(err?.message || err))) {
          console.warn(`Skipped screenshot (${label}) due to transient Viz capture error: ${err.message}`);
          return false;
        }
        throw err;
      }
    }
  }
  return false;
}

module.exports = { safeCaptureToFile };
