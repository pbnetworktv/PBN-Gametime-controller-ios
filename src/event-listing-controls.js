import {deleteResourceButton} from './permanent-deletion.js';
import { htmlText } from "./companion-view.js";

export function eventListingControls(item, busy = false) {
  if (!item?.canManageListing && !item?.canDelete) return "";
  if(!item.canManageListing)return deleteResourceButton("EVENT",item.id,item.name,busy);
  const button = (action, label, danger = false) => `<button type="button" class="${danger ? "danger" : "secondary"}" data-action="manage-listing" data-event-id="${htmlText(item.id)}" data-listing-action="${action}"${busy ? " disabled" : ""}>${label}</button>`;
  return `<div class="listing-controls" aria-label="Listing controls for ${htmlText(item.name)}">${item.visibility === "DELETED"
    ? button("RESTORE", "RESTORE LISTING")
    : `${item.visibility === "PUBLIC" ? button("UNLIST", "UNLIST EVENT") : item.visibility === "UNLISTED" ? button("RELIST", "PUBLISH LISTING") : ""}${button("DELETE", "DELETE LISTING", true)}`}${deleteResourceButton("EVENT",item.id,item.name,busy)}</div>`;
}
