/**
 * Online Ranked entry: the full gemini/screens app (which installs Ranked itself, see screens/main.ts), opened on
 * the Rank Ladder. Open http://localhost:5190/gemini/ranked/ (dev server in Stickbound/) with the online server
 * running (cd server && npm start, port 8787). Two browser windows can play each other.
 */
import './boot';
await import('../screens/main');
