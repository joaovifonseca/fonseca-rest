import { useEffect, useState } from 'react';
import { getStoredExchange, subscribeToStore } from 'utils/request-exchanges';

const NO_EXCHANGE = {};

const useStoredExchange = ({ requestUid, live = false, enabled = true }) => {
  const [stored, setStored] = useState({ requestUid: null, exchange: NO_EXCHANGE });
  const isEnabled = enabled && Boolean(requestUid);

  useEffect(() => {
    if (!isEnabled) return;
    const subscription = subscribeToStore(
      () => getStoredExchange(requestUid),
      (exchange) => setStored({ requestUid, exchange: exchange || NO_EXCHANGE }),
      { live }
    );
    return subscription.stop;
  }, [requestUid, live, isEnabled]);

  return isEnabled && stored.requestUid === requestUid ? stored.exchange : NO_EXCHANGE;
};

export default useStoredExchange;

export const useLatestSavedResponse = ({ workspaceUid, collectionUid, itemUid, enabled }) => {
  const [stored, setStored] = useState(null);

  useEffect(() => {
    if (!enabled || !workspaceUid) return;
    const subscription = subscribeToStore(
      () => window.ipcRenderer.invoke('datastore:single_request_entries:get_latest_completed_request_entry', {
        workspace_uid: workspaceUid,
        collection_uid: collectionUid,
        item_uid: itemUid
      }),
      (response) => setStored({ workspaceUid, collectionUid, itemUid, response }),
      { live: true }
    );
    return subscription.stop;
  }, [workspaceUid, collectionUid, itemUid, enabled]);

  return enabled && stored?.workspaceUid === workspaceUid && stored?.collectionUid === collectionUid && stored?.itemUid === itemUid
    ? stored.response
    : null;
};
