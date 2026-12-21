try {
  const mode = localStorage.getItem('enlaces:theme');
  const valid = ['light','dark','bruma','lino','grafito','ciruela','marino','slate'];
  const effective = mode === 'cheddar' ? 'slate' : valid.includes(mode) ? mode : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = effective;
  document.documentElement.dataset.appearance = ['dark','grafito','ciruela','marino','slate'].includes(effective) ? 'dark' : 'light';
} catch {
  document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.appearance = document.documentElement.dataset.theme;
}
