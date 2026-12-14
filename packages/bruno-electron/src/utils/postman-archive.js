const fs = require('node:fs/promises');
const AdmZip = require('adm-zip');

const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;
const MAX_JSON_BYTES = 16 * 1024 * 1024;
const MAX_TOTAL_JSON_BYTES = 64 * 1024 * 1024;
const MAX_JSON_FILES = 5000;
const DATA_FOLDER = /(?:^|\/)(collections?|environments?|globals?)\/[^/]+\.json$/i;
const DATA_FILE = /\.postman_(collection|environment|globals)\.json$/i;

const getKind = (name) => {
  const kind = (name.match(DATA_FOLDER)?.[1] || name.match(DATA_FILE)?.[1])?.toLowerCase();
  if (kind?.startsWith('collection')) return 'collection';
  if (kind?.startsWith('environment')) return 'environment';
  if (kind?.startsWith('global')) return 'globals';
  return null;
};

const isPostmanArchive = (zip) => zip.getEntries().some((entry) => !entry.isDirectory && (
  /(?:^|\/)archive\.json$/i.test(entry.entryName) || Boolean(getKind(entry.entryName))
));

const readPostmanArchive = async (filePath) => {
  if (typeof filePath !== 'string' || !/\.zip$/i.test(filePath)) return null;
  const file = await fs.open(filePath, 'r');
  try {
    const stats = await file.stat();
    if (!stats.isFile()) return null;
    if (stats.size > MAX_ARCHIVE_BYTES) throw new Error('Postman ZIP must be no larger than 64 MB');
    const buffer = Buffer.alloc(stats.size);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    let zip;
    try {
      zip = new AdmZip(buffer.subarray(0, bytesRead));
    } catch {
      return null;
    }
    if (!isPostmanArchive(zip)) return null;

    const files = [];
    const skippedFileNames = [];
    let totalBytes = 0;
    for (const entry of zip.getEntries()) {
      if (entry.isDirectory) continue;
      const kind = getKind(entry.entryName);
      if (!kind) continue;
      const { size } = entry.header;
      totalBytes += size;
      if (files.length + skippedFileNames.length >= MAX_JSON_FILES || size > MAX_JSON_BYTES || totalBytes > MAX_TOTAL_JSON_BYTES) {
        throw new Error('Postman ZIP contains too many JSON files or exceeds the unpacked size limit');
      }
      try {
        const data = JSON.parse(entry.getData().toString('utf8').replace(/^\uFEFF/, ''));
        files.push({ name: entry.entryName, kind, data });
      } catch {
        skippedFileNames.push(entry.entryName);
      }
    }
    return { files, skippedFileNames };
  } finally {
    await file.close();
  }
};

module.exports = { isPostmanArchive, readPostmanArchive };
