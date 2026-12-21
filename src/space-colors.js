// Stable keys for local storage and JSON backups, independent of display language.
export const spaceColors = Object.freeze({
  "gray": "Gris",
  "blue": "Azul",
  "purple": "Violeta",
  "orange": "Naranja",
  "green": "Verde",
  "pink": "Rosa",
  "teal": "Turquesa",
  "amber": "Ámbar"
});
export const validSpaceColor = value => typeof value === 'string' && Object.hasOwn(spaceColors,value);
export const spaceColor = space => validSpaceColor(space?.folderColor) ? space.folderColor : 'gray';


const automatic = Object.keys(spaceColors).filter(key => key !== 'gray');

// Balance the palette even when assigned colors already exist in a backup.
function distribute(items, field, random) {
  const counts = new Map(automatic.map(key => [key, 0]));
  const pending = [];
  for (const item of items) {
    const key = item[field];
    if (counts.has(key)) counts.set(key, counts.get(key) + 1);
    else if (key !== 'gray') pending.push(item);
  }
  for (const item of pending) {
    const least = Math.min(...counts.values());
    const available = automatic.filter(key => counts.get(key) === least);
    const color = available[Math.floor(random() * available.length)];
    item[field] = color;
    counts.set(color, least + 1);
  }
  return pending.length > 0;
}

// Only call with an IndexedDB transaction's private copy, never from render.
export function assignColors(workspace, random = Math.random) {
  let changed = distribute(workspace.organizations, 'railColor', random);
  for (const org of workspace.organizations) {
    if (distribute(org.spaces, 'folderColor', random)) changed = true;
  }
  return changed;
}
