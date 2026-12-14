/**
 * we maintain a cache of request uids to ensure that we
 * preserve the same uid for a request even when the request
 * moves to a different location
 *
 * In the past, we used to generate unique ids based on the
 * pathname of the request, but we faced problems when implementing
 * functionality where the user can move the request to a different
 * location. In that case, the uid would change, and we would
 * lose the request's draft state if the user has made some changes
 */

const path = require('node:path');
const requestUids = new Map();
const exampleUids = new Map();
const { uuid } = require('../utils/common');
let historyUidStore;
let historyUids = new Map();

const initializeHistoryUids = (store) => {
  historyUidStore = store;
  historyUids = new Map(store.get('entries', []));
  for (const [pathname, uid] of historyUids) requestUids.set(pathname, uid);
};

const saveHistoryUids = () => historyUidStore.set('entries', [...historyUids]);

const getHistoryRequestPathname = (uid) => {
  for (const [pathname, requestUid] of historyUids) {
    if (requestUid === uid) return pathname;
  }
  return null;
};

const rememberHistoryUid = (pathname, uid) => {
  if (!historyUidStore || !pathname || requestUids.get(pathname) !== uid || historyUids.get(pathname) === uid) return;
  historyUids.set(pathname, uid);
  saveHistoryUids();
};

const getRequestUid = (pathname) => {
  let uid = requestUids.get(pathname);

  if (!uid) {
    uid = uuid();
    requestUids.set(pathname, uid);
  }

  return uid;
};

const moveRequestUid = (oldPathname, newPathname) => {
  const uid = requestUids.get(oldPathname);

  if (uid) {
    requestUids.delete(oldPathname);
    requestUids.set(newPathname, uid);
    const wasTracked = historyUids.delete(oldPathname);
    const replacedTrackedPath = historyUids.delete(newPathname);
    if (wasTracked) historyUids.set(newPathname, uid);
    if (wasTracked || replacedTrackedPath) saveHistoryUids();
  }
};

const deleteRequestUid = (pathname) => {
  requestUids.delete(pathname);
  if (historyUids.delete(pathname)) saveHistoryUids();
};

/**
 * Purges every cached uid (request + example) that lives under a collection's
 * root path. Called on collection removal so a later re add at the same path
 * (same deterministic collectionUid) starts from a clean slate instead of
 * inheriting uids tied to files that may no longer exist or mean something else.
 */
const clearRequestUidsForCollection = (collectionPath) => {
  const root = path.resolve(collectionPath);
  const prefix = root.endsWith(path.sep) ? root : root + path.sep;

  let historyChanged = false;
  for (const key of requestUids.keys()) {
    if (key === root || key.startsWith(prefix)) {
      requestUids.delete(key);
      historyChanged = historyUids.delete(key) || historyChanged;
    }
  }
  if (historyChanged) saveHistoryUids();

  for (const key of exampleUids.keys()) {
    if (key === root || key.startsWith(prefix)) {
      exampleUids.delete(key);
    }
  }
};

const getExampleUid = (pathname, index) => {
  let uid = exampleUids.get(`${pathname}-${index}`);

  if (!uid) {
    uid = uuid();
    exampleUids.set(`${pathname}-${index}`, uid);
  }

  return uid;
};

/**
 * Syncs the example UID cache with the current state of examples being saved.
 * This ensures the cache stays consistent when examples are added, deleted, or reordered.
 *
 * @param {string} pathname - The file path of the request
 * @param {Array} examples - The examples array being saved (each with a uid property)
 */
const syncExampleUidsCache = (pathname, examples = []) => {
  // Clear all existing cache entries for this pathname
  for (const key of exampleUids.keys()) {
    if (key.startsWith(`${pathname}-`)) {
      exampleUids.delete(key);
    }
  }

  // Rebuild cache with current example UIDs at their new indices
  examples.forEach((example, index) => {
    if (example.uid) {
      exampleUids.set(`${pathname}-${index}`, example.uid);
    }
  });
};

module.exports = {
  getHistoryRequestPathname,
  initializeHistoryUids,
  rememberHistoryUid,
  getRequestUid,
  moveRequestUid,
  deleteRequestUid,
  getExampleUid,
  syncExampleUidsCache,
  clearRequestUidsForCollection
};
