import {uiFragment} from './ui-fragment.js';
import {spacePage,collectionCardBody} from './views.js';
import {findCollection} from './library.js';

const signatures=new WeakMap();
function signature(node){
  if(signatures.has(node))return signatures.get(node);
  // Rows appended by the card's pagination may already have loaded/failed icons.
  const copy=node.cloneNode(true);
  for(const image of copy.querySelectorAll('.site-favicon')){image.classList.remove('loaded');image.removeAttribute('hidden');}
  return copy.outerHTML;
}
function insert(container,node,cursor){
  if(node===cursor)return;
  if(container.moveBefore&&node.parentElement===container)container.moveBefore(node,cursor);
  else container.insertBefore(node,cursor);
}
function rows(container,next){
  const old=new Map([...container.children].filter(n=>n.dataset.linkId).map(n=>[n.dataset.linkId,n]));
  const used=new Set();let cursor=container.firstElementChild;
  for(const fresh of [...next.children]){
    const previous=old.get(fresh.dataset.linkId),markup=fresh.outerHTML;
    const node=previous&&signature(previous)===markup?previous:fresh;
    signatures.set(node,markup);insert(container,node,cursor);used.add(node);cursor=node.nextElementSibling;
  }
  for(const node of [...container.children])if(!used.has(node))node.remove();
  container.dataset.loaded=next.dataset.loaded;
}
function card(current,next,library){
  const oldBody=current.querySelector('.card-body'),nextBody=next.querySelector('.card-body');
  const oldRegion=oldBody.querySelector('.card-links'),collection=findCollection(library,next.dataset.collectionCard)?.collection;
  // Preserve the user's loaded window even when the card is currently folded.
  if(oldRegion&&collection&&(Number(oldRegion.dataset.loaded)>20||!nextBody.firstElementChild))nextBody.replaceChildren(uiFragment(collectionCardBody(library,collection,Math.max(20,Number(oldRegion.dataset.loaded)))));
  const nextRegion=nextBody.querySelector('.card-links');
  current.className=next.className;current.dataset.color=next.dataset.color;oldBody.hidden=nextBody.hidden;
  const head=current.querySelector('.collection-head'),nextHead=next.querySelector('.collection-head');
  if(head.outerHTML!==nextHead.outerHTML)head.replaceWith(nextHead);
  if(oldRegion&&nextRegion){
    rows(oldRegion,nextRegion);
    for(const selector of ['.collection-foot']){const old=oldBody.querySelector(selector),fresh=nextBody.querySelector(selector);if(old?.outerHTML!==fresh?.outerHTML){if(old)old.replaceWith(fresh);else oldBody.append(fresh);}}
  }else if(nextBody.firstElementChild){oldBody.replaceChildren(...nextBody.childNodes);}
}
export function renderSpacePage(main,space,collapsed,orgId,limit,library,view='cards',page=0){
  const template=document.createElement('template');template.content.replaceChildren(uiFragment(spacePage(space,collapsed,orgId,limit,library,view,page)));
  const scope=`${orgId}/${space.id}/${view}`,old=main.querySelector('.collections'),next=template.content.querySelector('.collections');
  if(view!=='cards'||main.dataset.spaceScope!==scope||!old||!next){
    main.replaceChildren(template.content);main.dataset.spaceScope=scope;
    for(const node of main.querySelectorAll('.card-link-row'))signatures.set(node,node.outerHTML);
    return;
  }
  const cards=new Map([...old.children].map(n=>[n.dataset.collectionCard,n]));let cursor=old.firstElementChild;const used=new Set();
  for(const fresh of [...next.children]){
    const previous=cards.get(fresh.dataset.collectionCard),node=previous||fresh;
    if(previous)card(previous,fresh,library);else for(const row of node.querySelectorAll('.card-link-row'))signatures.set(row,row.outerHTML);
    insert(old,node,cursor);used.add(node);cursor=node.nextElementSibling;
  }
  for(const node of [...old.children])if(!used.has(node))node.remove();
  old.dataset.spaceSort=next.dataset.spaceSort;
  // Keep the live grid and its images connected; update surrounding controls.
  const section=old.parentElement,nextSection=next.parentElement;
  for(const node of [...section.children])if(node!==old)node.remove();
  let above=true;
  for(const node of [...nextSection.children]){if(node===next){above=false;continue;}if(above)section.insertBefore(node,old);else section.append(node);}
  let before=true;
  for(const node of [...main.children])if(node!==section)node.remove();
  for(const node of [...template.content.children]){if(node===nextSection){before=false;continue;}if(before)main.insertBefore(node,section);else main.append(node);}
}
