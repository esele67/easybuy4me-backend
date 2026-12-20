// utils/standingCache.js  (NEW FILE)
// One shared, short-lived copy of "my memberships + my payments". Every
// screen that needs it reuses the same load instead of calling the API again
// on each tab change. That is what was triggering "status code 429".
export const standingCache = {
  data: null,
  at: 0,
  inflight: null,
  clear() {
    this.data = null;
    this.at = 0;
    this.inflight = null;
  },
};