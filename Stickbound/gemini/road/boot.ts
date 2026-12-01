/** Opens on the Champion Road map unless the address names another screen. Imported first by main.ts. */
const params = new URLSearchParams(location.search);
if (!params.get('page')) {
  params.set('page', 'road');
  history.replaceState(null, '', `?${params.toString()}`);
}
export {};
