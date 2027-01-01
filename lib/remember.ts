// "Remember me" on the sign-in screen. Both cookies are set by the server and cannot be read by page scripts.
export const REMEMBER_COOKIE = 'nudgr_remember'; // present while "Remember me" is in force
export const SEEN_COOKIE = 'nudgr_seen'; // when this browser last used the app

/** How long "Remember me" keeps you signed in. */
export const REMEMBER_DAYS = 30;
/** Without "Remember me": how long you can be away before being signed out. */
export const AWAY_HOURS = 2;
