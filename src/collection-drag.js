import { tr } from './i18n.js';
import { findCollection } from './library.js';
import { orderedLinks } from './collection-actions.js';
import { motionMs } from './motion.js';
import { gridInsertion } from './grid-insertion.js';
import { sortableCollections, spaceSortMode } from './space-order.js';

export function setupCollectionDrag(app, { getLibrary, getQuery, expand, load, move, notify }) {
  let dragged, target, hoverTimer, hoverId, frame, pointer, ghost;
  const marked = new Map();
  let paintFrame, ghostSize, dropping = false;
  let last = 0, suppressClickUntil = 0;
  function setMarks(entries = []) {
    const next = new Map(entries);
    for (const [element, name] of marked) if (next.get(element) !== name) element.classList.remove(name);
    for (const [element, name] of next) if (marked.get(element) !== name) element.classList.add(name);
    marked.clear(); for (const entry of next) marked.set(...entry);
  }
  function dismissGhost(element) {
    if (!element) return;
    const duration = motionMs('--press-dur', 160);
    element.classList.add('is-settling');
    if (duration) setTimeout(() => element.remove(), duration); else element.remove();
  }
  function clean() {
    if (dragged) suppressClickUntil = Date.now() + 500;
    touch = null;
    clearTimeout(hoverTimer); cancelAnimationFrame(frame); cancelAnimationFrame(paintFrame); paintFrame = null; setMarks();
    app.querySelectorAll('.is-dragging').forEach((element) => element.classList.remove('is-dragging'));
    dragged = target = pointer = null; hoverId = null; dismissGhost(ghost); ghost = null;
  }
  function locate(element, y, x = pointer?.x || 0) {
    target = null;
    if (!dragged || !element || !app.contains(element)) { setMarks(); clearTimeout(hoverTimer); hoverId = null; return; }
    if (dragged.kind === 'collection') {
      const space = element.closest('[data-drop-space]');
      const from = findCollection(getLibrary(),dragged.id);
      if(space&&space.dataset.dropSpace!==from?.space.id){setMarks([[space,'drop-target']]);target={spaceId:space.dataset.dropSpace};return;}
      const grid=element.closest('[data-space-collections]');
      if(!grid||grid.dataset.spaceCollections!==from?.space.id||spaceSortMode(from.space)!=='manual'){setMarks();return;}
      const eligible=sortableCollections(from.space),ids=new Set(eligible.map(c=>c.id));
      const nodes=[...grid.children].filter(n=>ids.has(n.dataset.collectionCard));
      const insertion=gridInsertion(nodes.map(node=>{const r=node.getBoundingClientRect();return{id:node.dataset.collectionCard,left:r.left,top:r.top,width:r.width,height:r.height};}),x,y,getComputedStyle(grid).direction==='rtl');
      if(!insertion){setMarks();return;}
      const row=nodes.find(n=>n.dataset.collectionCard===insertion.id),index=eligible.findIndex(c=>c.id===insertion.id);
      row.dataset.dropAxis=insertion.axis;
      target={spaceId:from.space.id,beforeId:insertion.after?eligible[index+1]?.id||'':insertion.id};
      setMarks([[row,insertion.after?'drop-after':'drop-before']]);
      return;
    }
    const card = element.closest('[data-collection-card]');
    if (!card) { setMarks(); clearTimeout(hoverTimer); hoverId = null; return; }
    const collectionId = card.dataset.collectionCard;
    const collection = findCollection(getLibrary(), collectionId)?.collection;
    if (!collection) { setMarks(); return; }
    const marks = [[card, 'drop-target']];
    let row = element.closest('[data-link-id]');
    let beforeId = collection.links[0]?.id || '';
    const grid = element.closest('.link-card-grid');
    const insertion = grid && gridInsertion([...grid.children].map(node => {
      const rect = node.getBoundingClientRect();
      return { id: node.dataset.linkId, left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    }), x, y, getComputedStyle(grid).direction === 'rtl');
    if (insertion) row = [...grid.children].find(node => node.dataset.linkId === insertion.id);
    if (row) {
      const after = insertion ? insertion.after : y > row.getBoundingClientRect().top + row.getBoundingClientRect().height / 2;
      const links = orderedLinks(collection), index = links.findIndex((link) => link.id === row.dataset.linkId);
      beforeId = after ? links[index + 1]?.id || '' : row.dataset.linkId;
      if (insertion) row.dataset.dropAxis = insertion.axis;
      marks.push([row, after ? 'drop-after' : 'drop-before']);
    } else if (element.closest('.collection-foot, .collection-detail-pagination, [data-quick-slot]') || element.closest('.card-links')) beforeId = '';
    target = { collectionId, beforeId };
    setMarks(marks);
    if (card.classList.contains('collapsed') && hoverId !== collectionId) {
      clearTimeout(hoverTimer); hoverId = collectionId;
      hoverTimer = setTimeout(() => expand(collectionId), 650);
    } else if (!card.classList.contains('collapsed')) { clearTimeout(hoverTimer); hoverId = null; }
  }
  function autoScroll(time) {
    if (!dragged) return;
    if (pointer && time - last > 30) {
      const element = document.elementFromPoint(pointer.x, pointer.y);
      const region = element?.closest(dragged.kind==='collection'?'.navigation':'.card-links, .navigation');
      if (region) {
        const rect = region.getBoundingClientRect();
        const speed = pointer.y < rect.top + 36 ? -12 : pointer.y > rect.bottom - 36 ? 12 : 0;
        if (speed) { region.scrollTop += speed; if (speed > 0 && region.matches('.card-links')) load(region); locate(element, pointer.y); }
      } else {
        const speed = pointer.y < 48 ? -14 : pointer.y > innerHeight - 48 ? 14 : 0;
        if (speed) { window.scrollBy(0, speed); locate(document.elementFromPoint(pointer.x, pointer.y), pointer.y); }
      }
      last = time;
    }
    frame = requestAnimationFrame(autoScroll);
  }
  function begin(handle) {
    if (dragged || dropping) return false;
    if (getQuery().trim()) { notify(tr("Quita el filtro para arrastrar y ordenar. Puedes usar Mover enlace desde su menú.")); return false; }
    if(handle.dataset.dragKind==='collection'&&spaceSortMode(findCollection(getLibrary(),handle.dataset.id)?.space||{collections:[]})!=='manual'){notify(tr("Selecciona Manual en Ordenar colecciones para elegir una posición."));return false;}
    dragged = { kind: handle.dataset.dragKind, id: handle.dataset.id, orgId: getLibrary().id };
    handle.closest('[data-link-id], [data-collection-card]')?.classList.add('is-dragging');
    frame = requestAnimationFrame(autoScroll);
    return true;
  }
  function paintPointer() {
    paintFrame = null;
    if (!dragged || !pointer) return;
    if (ghost) {
      const x = Math.max(8, Math.min(innerWidth - ghostSize.width - 8, pointer.x + 12));
      const y = Math.max(8, Math.min(innerHeight - ghostSize.height - 8, pointer.y + 12));
      ghost.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
    locate(document.elementFromPoint(pointer.x, pointer.y), pointer.y);
  }
  app.addEventListener('dragstart', (event) => {
    const handle = event.target.closest('[data-drag-kind]');
    if (!handle || !begin(handle)) { event.preventDefault(); return; }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-enlaces-item', JSON.stringify(dragged));
  });
  app.addEventListener('dragover', (event) => {
    if (!dragged) return;
    pointer = { x: event.clientX, y: event.clientY };
    locate(event.target, event.clientY);
    if (target) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }
  });
  async function finish() {
    if (paintFrame) { cancelAnimationFrame(paintFrame); paintPointer(); }
    suppressClickUntil = Date.now() + 500;
    const payload = dragged, destination = target;
    const preview = ghost; ghost = null;
    clean();
    if (!payload || !destination) { dismissGhost(preview); return; }
    dropping = true;
    if (preview) preview.querySelector('small').textContent = tr("Guardando movimiento…");
    try {
      const saved = await move(payload, destination);
      if (saved) {
        const node = payload.kind === 'link'
          ? [...app.querySelectorAll('[data-link-id]')].find(node => node.dataset.linkId === payload.id)
          : [...app.querySelectorAll('[data-drop-space]')].find(node => node.dataset.dropSpace === destination.spaceId);
        if (node) { node.classList.add('drop-confirmation'); setTimeout(() => node.classList.remove('drop-confirmation'), 250); }
      }
    }
    catch (error) { notify(error.display ? error.message : tr("No se completó el movimiento. No se guardaron cambios.")); }
    finally { dropping = false; dismissGhost(preview); }
  }
  app.addEventListener('drop', (event) => { if (!dragged) return; event.preventDefault(); void finish(); });
  document.addEventListener('dragend', clean);
  document.addEventListener('keydown', (event) => { if (dragged && event.key === 'Escape') { event.preventDefault(); clean(); } });
  window.addEventListener('blur', clean);
  window.addEventListener('resize', clean);
  // One pointer gesture for mouse, touch and pen; scrolling outside handles stays native.
  let touch;
  app.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('[data-drag-kind]');
    if (!handle || touch || dragged || dropping || event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
    touch = { handle, id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    handle.setPointerCapture(event.pointerId);
  });
  document.addEventListener('pointermove', (event) => {
    if (!touch || event.pointerId !== touch.id) return;
    if (!touch.moved && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 8) {
      if (!begin(touch.handle)) { touch = null; return; }
      touch.moved = true;
      ghost = document.createElement('div'); ghost.className = 'drag-ghost'; ghost.setAttribute('aria-hidden', 'true');
      const title = document.createElement('strong'), hint = document.createElement('small');
      title.textContent = touch.handle.closest('[data-link-id]')?.querySelector('strong, .table-title > span:last-child, .link-card-title')?.textContent
        || touch.handle.closest('[data-collection-card]')?.querySelector('.collection-label a')?.textContent || tr("Mover enlace");
      hint.textContent = dragged.kind === 'link' ? tr("Suelta entre enlaces o en una colección") : tr("Suelta entre colecciones o en otro espacio");
      ghost.append(title, hint); document.body.append(ghost); ghostSize = { width: ghost.offsetWidth, height: ghost.offsetHeight };
    }
    if (!touch.moved) return;
    event.preventDefault(); pointer = { x: event.clientX, y: event.clientY };
    if (!paintFrame) paintFrame = requestAnimationFrame(paintPointer);
  });
  document.addEventListener('pointerup', (event) => {
    if (!touch || event.pointerId !== touch.id) return;
    const moved = touch.moved; touch = null;
    if (moved) { event.preventDefault(); void finish(); }
  });
  document.addEventListener('pointercancel', event => { if (touch && event.pointerId !== touch.id) return; clean(); });
  app.addEventListener('click', (event) => {
    if (event.target.closest('[data-drag-kind]') && (ghost || Date.now() < suppressClickUntil)) { event.preventDefault(); event.stopPropagation(); }
  }, true);
}
