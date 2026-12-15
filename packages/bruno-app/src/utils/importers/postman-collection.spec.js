import { isPostmanCollection, postmanToBruno } from './postman-collection';

const V21_SCHEMA = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';

describe('isPostmanCollection', () => {
  it('accepts a v2.1 collection', () => {
    expect(isPostmanCollection({ info: { name: 'API', schema: V21_SCHEMA }, item: [] })).toBe(true);
  });

  it('accepts a v2.1 collection wrapped in a collection envelope', () => {
    expect(isPostmanCollection({ collection: { info: { name: 'API', schema: V21_SCHEMA }, item: [] } })).toBe(true);
  });

  it('accepts a v3 collection', () => {
    expect(isPostmanCollection({ name: 'API', $kind: 'collection', items: [] })).toBe(true);
  });

  it('recognizes and normalizes the legacy Postman v2 marker before conversion', async () => {
    const example = [
      'const package1 = pm.require("package1");',
      'console.log("hello", package1);',
      'const response = await pm.execution.runRequest("request-id-1");'
    ];
    const userScript = { listen: 'prerequest', script: { exec: [...example, 'console.log("custom");'] } };
    const collection = {
      info: { name: 'API', _postman_schema: 'https://schema.getpostman.com/#2.0.0' },
      event: [
        { listen: 'prerequest', script: { exec: example } },
        { listen: 'test', script: { exec: example } },
        userScript
      ],
      item: [{ request: 'https://example.com' }, { item: [{ request: { url: 'https://example.com/nested' } }] }]
    };
    const invoke = jest.fn().mockResolvedValue({ collection: {} });
    window.ipcRenderer = { invoke };
    try {
      expect(isPostmanCollection(collection)).toBe(true);
      await postmanToBruno(collection);
      expect(invoke).toHaveBeenCalledWith('renderer:convert-postman-to-bruno', {
        ...collection,
        event: [userScript],
        info: { ...collection.info, schema: 'https://schema.getpostman.com/json/collection/v2.0.0/collection.json' },
        item: [
          { request: { method: 'GET', url: 'https://example.com' } },
          { item: [{ request: { method: 'GET', url: 'https://example.com/nested' } }] }
        ]
      }, {});
      expect(collection.info).not.toHaveProperty('schema');
    } finally {
      delete window.ipcRenderer;
    }
  });

  it('rejects a v3-like object without an items list', () => {
    expect(isPostmanCollection({ name: 'API', $kind: 'collection' })).toBe(false);
  });

  it('rejects an unsupported schema', () => {
    expect(isPostmanCollection({ info: { schema: 'https://schema.getpostman.com/json/collection/v1.0.0/collection.json' } })).toBe(false);
  });

  it('rejects a Bruno collection', () => {
    expect(isPostmanCollection({ name: 'API', version: '1', items: [] })).toBe(false);
  });
});
