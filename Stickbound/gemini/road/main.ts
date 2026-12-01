/**
 * Champion Road entry: the full gemini/screens app (which installs Champion Road itself, see screens/main.ts),
 * opened on the road map. Open http://localhost:5190/gemini/road/ (dev server in Stickbound/).
 */
import './boot';
await import('../screens/main');
