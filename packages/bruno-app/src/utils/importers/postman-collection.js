import fileDialog from 'file-dialog';
import { BrunoError } from 'utils/common/error';
import { safeParseJSON } from 'utils/common/index';

const legacySchema = /^https:\/\/schema\.(?:getpostman|postman)\.com\/#(2\.[01]\.0)$/;

const getCollectionSchema = (info) => {
  if (info.schema != null) return info.schema;
  if (typeof info._postman_schema !== 'string') return undefined;
  const version = info._postman_schema.match(legacySchema)?.[1];
  return version ? `https://schema.getpostman.com/json/collection/v${version}/collection.json` : undefined;
};

const normalizeLegacyItem = (item) => {
  if (Array.isArray(item?.item)) return { ...item, item: item.item.map(normalizeLegacyItem) };
  const request = item?.request;
  if (typeof request === 'string' && request.trim()) {
    return { ...item, request: { url: request, method: 'GET' } };
  }
  if (request?.url != null && request.method == null) {
    return { ...item, request: { ...request, method: 'GET' } };
  }
  return item;
};

const readFile = (files) => {
  return new Promise((resolve, reject) => {
    const fileReader = new FileReader();
    fileReader.onload = (e) => resolve(safeParseJSON(e.target.result));
    fileReader.onerror = (err) => reject(err);
    fileReader.readAsText(files[0]);
  });
};

const postmanToBruno = (collection, options = {}) => {
  const wrapped = !collection?.info && Boolean(collection?.collection?.info);
  const contents = wrapped ? collection.collection : collection;
  const schema = contents?.info && getCollectionSchema(contents.info);
  if (schema && contents.info.schema == null) {
    const normalized = { ...contents, info: { ...contents.info, schema } };
    if (Array.isArray(contents.item)) normalized.item = contents.item.map(normalizeLegacyItem);
    collection = wrapped ? { ...collection, collection: normalized } : normalized;
  }
  return new Promise((resolve, reject) => {
    window.ipcRenderer.invoke('renderer:convert-postman-to-bruno', collection, options)
      .then((result) => resolve(result))
      .catch((err) => {
        console.error('Error converting Postman to Bruno via Electron:', err);
        reject(new BrunoError('Conversion failed'));
      });
  });
};

const isPostmanCollection = (data) => {
  if (!data || typeof data !== 'object') return false;
  // Postman v3 collection format
  if (data.$kind === 'collection' && Array.isArray(data.items)) {
    return true;
  }

  // Newer Postman exports wrap the collection in a { collection: { ... } } envelope
  const info = data.info || data?.collection?.info;
  if (!info || typeof info !== 'object') {
    return false;
  }

  const schema = getCollectionSchema(info);
  if (typeof schema !== 'string') {
    return false;
  }

  // Only accept supported Postman v2.0 and v2.1 schemas
  const supportedSchemas = [
    'https://schema.getpostman.com/json/collection/v2.0.0/collection.json',
    'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    'https://schema.postman.com/json/collection/v2.0.0/collection.json',
    'https://schema.postman.com/json/collection/v2.1.0/collection.json'
  ];

  return supportedSchemas.includes(schema);
};

export { postmanToBruno, readFile, isPostmanCollection };
