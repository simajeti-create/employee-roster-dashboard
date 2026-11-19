import { post } from './client.js';

// Excel exports are built in the browser, so tell the server for the activity log. Never blocks the download.
export function logExport(report, filename) {
  post('/activity/export', { report, filename }).catch(() => {});
}
