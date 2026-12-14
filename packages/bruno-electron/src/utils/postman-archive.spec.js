const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { readPostmanArchive } = require('./postman-archive');

describe('readPostmanArchive', () => {
  let directory;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'postman-archive-'));
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const writeZip = (entries) => {
    const zip = new AdmZip();
    for (const [name, content] of Object.entries(entries)) {
      zip.addFile(name, Buffer.from(content));
    }
    const file = path.join(directory, 'export.zip');
    zip.writeZip(file);
    return file;
  };

  it('reads only the supported JSON files in a nested Postman export', async () => {
    const archive = writeZip({
      'export/archive.json': '{}',
      'export/collection/one.json': '{"info":{"name":"One"}}',
      'export/postman/collections/two.json': '{"info":{"name":"Two"}}',
      'export/environment/dev.json': '{"values":[]}',
      'export/postman/globals/default.json': '{"values":[]}',
      'export/collections/invalid.json': 'invalid',
      'export/flows/flow.json': '{}'
    });
    const result = await readPostmanArchive(archive);

    expect(result.files.map((file) => file.kind).sort()).toEqual(['collection', 'collection', 'environment', 'globals']);
    expect(result.files[0].data).toEqual({ info: { name: 'One' } });
    expect(result.skippedFileNames).toEqual(['export/collections/invalid.json']);
    expect(fs.readdirSync(directory)).toEqual(['export.zip']);
  });

  it('leaves ZIP files without a Postman export structure to other importers', async () => {
    await expect(readPostmanArchive(writeZip({ 'opencollection.yml': 'opencollection: 1.0.0' }))).resolves.toBeNull();
  });
});
