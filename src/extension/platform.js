// Keep the PWA and Node tests independent of extension globals.
export const gecko = typeof __ORGANUM_GECKO__ !== 'undefined' && __ORGANUM_GECKO__;
export function extensionAPI(scope, firefox) {
  const protocol = firefox ? 'moz-extension:' : 'chrome-extension:';
  const api = firefox ? scope.browser : scope.chrome;
  return scope.location?.protocol === protocol && api?.runtime?.id ? api : undefined;
}
export const extension = extensionAPI(globalThis, gecko);
