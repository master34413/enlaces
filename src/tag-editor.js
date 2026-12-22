import {uiFragment} from './ui-fragment.js';
import { tr } from './i18n.js';
import { tagColor } from './tag-colors.js';
import { checkedTagName, linkTags, tagKey, tagName } from './tags.js';
import { html } from './views.js';

export function mountTagEditor(container, organization, link, pending = {}) {
  const prefix = `tag-${crypto.randomUUID()}`;
  const references = new Map();
  let selected = pending.selected ? pending.selected.map((entry) => {
    if (typeof entry === 'string') return entry;
    const name = organization.tags?.find((tag) => tag.id === entry.id)?.name || entry.name;
    references.set(name, entry.id);
    return name;
  }) : (link ? linkTags(organization, link).map((tag) => { references.set(tag.name, tag.id); return tag.name; }) : []);
  const selection = () => selected.map((name) => {
    const id = references.get(name) || organization.tags?.find((tag) => tagKey(tag.name) === tagKey(name))?.id;
    return id ? { id, name } : name;
  });
  let options = [];
  let active = -1;
  container.replaceChildren(uiFragment(`<label for="${prefix}-search">${tr("Etiquetas")}</label><div class="tag-editor-selected"></div>
    <input id="${prefix}-search" type="text" maxlength="128" placeholder="${tr("Buscar o crear etiqueta")}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${prefix}-suggestions" aria-describedby="${prefix}-help" autocomplete="off">
    <div id="${prefix}-suggestions" role="listbox" aria-label="${tr("Sugerencias de etiquetas")}" hidden></div>
    <small id="${prefix}-help">${tr("Enter para añadir · Puedes elegir varias etiquetas.")}</small><p class="tag-editor-message" role="status"></p>`));
  const input = container.querySelector('input');
  input.value = pending.input || '';
  const suggestions = container.querySelector('[role=listbox]');
  const chips = container.querySelector('.tag-editor-selected');
  const message = container.querySelector('[role=status]');

  function close() {
    suggestions.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  }
  function updateActive() {
    suggestions.querySelectorAll('[role=option]').forEach((element, index) => element.setAttribute('aria-selected', String(index === active)));
    if (active >= 0) input.setAttribute('aria-activedescendant', `${prefix}-option-${active}`);
    else input.removeAttribute('aria-activedescendant');
    suggestions.children[active]?.scrollIntoView({block:'nearest'});
  }
  function renderChips() {
    chips.replaceChildren(uiFragment(selected.map((name, index) => `<button type="button" class="tag-chip" data-tag-color="${tagColor(organization.tags?.find((tag) => tag.name === name) || { name })}" data-tag-remove="${index}" aria-label="${tr("Quitar {0}", html(name))}">${html(name)} <span aria-hidden="true">×</span></button>`).join('')));
  }
  function suggest() {
    const value = tagName(input.value);
    const chosen = new Set(selected.map(tagKey));
    options = (organization.tags || []).filter((tag) => !chosen.has(tagKey(tag.name)) && tagKey(tag.name).includes(tagKey(value)))
      .sort((a, b) => a.name.localeCompare(b.name, 'es')).slice(0, 8).map((tag) => ({ name: tag.name, color: tagColor(tag), create: false }));
    if (value && Array.from(value).length <= 64 && !chosen.has(tagKey(value)) && !organization.tags?.some((tag) => tagKey(tag.name) === tagKey(value))) {
      options.push({ name: value, create: true });
    }
    active = -1;
    suggestions.replaceChildren(uiFragment(options.map((option, index) => `<div role="option" id="${prefix}-option-${index}" data-tag-option="${index}" aria-selected="false">${option.create ? tr("＋ Crear «{0}»", html(option.name)) : `<span class="tag-chip" data-tag-color="${option.color}">${html(option.name)}</span>`}</div>`).join('')));
    suggestions.hidden = !options.length;
    input.setAttribute('aria-expanded', String(options.length > 0));
    input.removeAttribute('aria-activedescendant');
    message.textContent = Array.from(value).length > 64 ? tr("Usa hasta 64 caracteres.") : chosen.has(tagKey(value)) ? tr("Esta etiqueta ya está añadida.") : '';
  }
  function add(name) {
    const checked = checkedTagName(name);
    if (!selected.some((value) => tagKey(value) === tagKey(checked))) selected.push(checked);
    input.value = '';
    renderChips();
    suggest();
    message.textContent = tr("Etiqueta {0} añadida al formulario.", checked);
    input.focus();
  }
  input.addEventListener('input', suggest);
  input.addEventListener('focus', suggest);
  input.addEventListener('click', () => { if (suggestions.hidden) suggest(); });
  // Keep focus on the combobox until click commits the option.
  suggestions.addEventListener('mousedown', event => {
    if (event.button === 0 && event.target.closest('[data-tag-option]')) event.preventDefault();
  });
  container.addEventListener('click', (event) => {
    const option = event.target.closest('[data-tag-option]');
    const remove = event.target.closest('[data-tag-remove]');
    if (option) {
      try { add(options[Number(option.dataset.tagOption)].name); }
      catch (error) { message.textContent = error.message; }
    }
    if (remove) {
      const [name] = selected.splice(Number(remove.dataset.tagRemove), 1);
      references.delete(name);
      renderChips();
      message.textContent = tr("Etiqueta {0} quitada del formulario.", name);
      input.focus();
    }
  });
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      if (suggestions.hidden) suggest();
      if (options.length) active = event.key === 'ArrowDown' ? (active + 1) % options.length : (active - 1 + options.length) % options.length;
      updateActive();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      try { if (active >= 0) add(options[active].name); else if (tagName(input.value)) add(input.value); else suggest(); }
      catch (error) { message.textContent = error.message; }
    } else if (event.key === 'Escape' && !suggestions.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  });
  container.addEventListener('focusout', (event) => { if (!container.contains(event.relatedTarget)) close(); });
  renderChips();
  return {
    snapshot: () => ({ selected: selection(), input: input.value }),
    names: () => [...selection(), ...(tagName(input.value) ? [checkedTagName(input.value)] : [])],
    focus: () => input.focus(),
  };
}
