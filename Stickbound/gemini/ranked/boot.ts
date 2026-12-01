/** Opens on the Rank Ladder unless the address names another screen. Imported first by main.ts. */
const params = new URLSearchParams(location.search);
if (!params.get('page')) {
  params.set('page', 'ranked');
  history.replaceState(null, '', `?${params.toString()}`);
}
export {};
