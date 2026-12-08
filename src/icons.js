import arrow from 'lucide-static/icons/arrow-up-right.svg?raw';
import chevron from 'lucide-static/icons/chevron-right.svg?raw';
import collapse from 'lucide-static/icons/chevrons-up.svg?raw';
import expand from 'lucide-static/icons/chevrons-down.svg?raw';
import switcher from 'lucide-static/icons/chevrons-up-down.svg?raw';
import layers from 'lucide-static/icons/layers.svg?raw';
import check from 'lucide-static/icons/check.svg?raw';
import down from 'lucide-static/icons/chevron-down.svg?raw';
import up from 'lucide-static/icons/chevron-up.svg?raw';
import close from 'lucide-static/icons/x.svg?raw';
import disk from 'lucide-static/icons/hard-drive.svg?raw';
import download from 'lucide-static/icons/download.svg?raw';
import file from 'lucide-static/icons/file-text.svg?raw';
import folder from 'lucide-static/icons/folder.svg?raw';
import folderOpen from 'lucide-static/icons/folder-open.svg?raw';
import folderPlus from 'lucide-static/icons/folder-plus.svg?raw';
import grid from 'lucide-static/icons/layout-grid.svg?raw';
import inbox from 'lucide-static/icons/inbox.svg?raw';
import link from 'lucide-static/icons/link-2.svg?raw';
import menu from 'lucide-static/icons/menu.svg?raw';
import more from 'lucide-static/icons/ellipsis.svg?raw';
import move from 'lucide-static/icons/arrow-right.svg?raw';
import pencil from 'lucide-static/icons/pencil.svg?raw';
import plus from 'lucide-static/icons/plus.svg?raw';
import search from 'lucide-static/icons/search.svg?raw';
import trash from 'lucide-static/icons/trash-2.svg?raw';
import upload from 'lucide-static/icons/upload.svg?raw';
import panelClose from 'lucide-static/icons/panel-left-close.svg?raw';
import panelOpen from 'lucide-static/icons/panel-left-open.svg?raw';
import tags from 'lucide-static/icons/tags.svg?raw';
import sun from 'lucide-static/icons/sun.svg?raw';
import moon from 'lucide-static/icons/moon.svg?raw';
import monitor from 'lucide-static/icons/monitor.svg?raw';
import grip from 'lucide-static/icons/grip-vertical.svg?raw';
import sort from 'lucide-static/icons/arrow-down-up.svg?raw';
import palette from 'lucide-static/icons/palette.svg?raw';
import globe from 'lucide-static/icons/globe.svg?raw';
import play from 'lucide-static/icons/play.svg?raw';
import copy from 'lucide-static/icons/copy.svg?raw';
import image from 'lucide-static/icons/image.svg?raw';

const icons = {
  grip, sort, palette, globe, play, copy, image,
  arrow, chevron, collapse, expand, switcher, layers, check, down, up, close, disk, download, file, folder,
  folderOpen, folderPlus, grid, inbox, link, menu, more, move, pencil, plus, search, trash, upload, panelClose, panelOpen, tags, sun, moon, monitor,
};

export function icon(name) {
  return icons[name]?.replace('<svg', '<svg aria-hidden="true" focusable="false"') || '';
}
