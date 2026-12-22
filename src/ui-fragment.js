import createDOMPurify from 'dompurify';

// Use a private instance so hooks cannot affect other consumers. Only the four
// computed presentation values used by the dashboard, importer and folders
// are accepted in style attributes.
const presentation = /^(?:(?:--bar-height|width):[0-9.e+-]+%|padding-inline-start:\d+px|color:light-dark\(color-mix\(in srgb,#[0-9a-f]{6} 65%,black\),#[0-9a-f]{6}\))$/i;
let purifier;

export function uiFragment(markup) {
  if (!purifier) {
    purifier = createDOMPurify(window);
    purifier.addHook('uponSanitizeAttribute', (_, attr) => {
      if (attr.attrName === 'style' && !presentation.test(attr.attrValue)) attr.keepAttr = false;
    });
  }
  return purifier.sanitize(markup, {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: {html: true, svg: true},
    ADD_TAGS: ['local-site-icon'],
    ADD_ATTR: ['target', 'autofocus'],
    FORBID_TAGS: ['style', 'foreignObject', 'use', 'image', 'audio', 'video', 'source'],
    FORBID_ATTR: ['srcset', 'formaction', 'action', 'ping'],
  });
}
