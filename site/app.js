(() => {
  'use strict';

  const catalog = window.BANDORI_CATALOG;
  const byId = id => document.getElementById(id);
  const pageSize = 18;
  const listSize = 5;
  const storageKey = 'bandori-card-top-five:v1';
  const source = 'https://bestdori.com';
  const attributes = {
    powerful: ['红', '#dc425e'],
    cool: ['蓝', '#3d75d7'],
    pure: ['绿', '#18865c'],
    happy: ['橙', '#db7827']
  };
  const stages = { normal: '觉醒前', after_training: '觉醒后' };
  const bands = new Map(catalog.bands);
  const characters = new Map(catalog.characters.map(([id, band, name, en, color]) =>
    [id, { id, band, name, en, color }]));
  const arts = new Map();
  const retiredArtKeys = new Map();
  const byCharacter = new Map(catalog.characters.map(([id]) => [id, []]));
  const localFiles = new Set(window.BANDORI_LOCAL_ART || []);

  for (const [id, character, stars, attribute, name, resource, trained, , regions] of catalog.cards) {
    if (!byCharacter.has(character)) continue;
    const variants = trained === 'after_training' ? ['after_training'] :
      (trained ? ['after_training', 'normal'] : ['normal']);
    if (trained === 'after_training') retiredArtKeys.set(id + ':normal', id + ':after_training');
    for (const stage of variants) {
      const key = id + ':' + stage;
      const art = { key, id, character, stars, attribute, name, resource, stage, regions };
      arts.set(key, art);
      byCharacter.get(character).push(art);
    }
  }

  function validList(id, keys) {
    if (!Array.isArray(keys)) return [];
    const seen = new Set();
    const slots = Array.from(keys.slice(0, listSize), storedKey => {
      const key = retiredArtKeys.get(storedKey) || storedKey;
      if (arts.get(key)?.character !== id || seen.has(key)) return null;
      seen.add(key);
      return key;
    });
    while (slots.length && !slots[slots.length - 1]) slots.pop();
    return slots;
  }

  let rankings = {};
  let canSave = true;
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) || '{}');
    for (const id of characters.keys()) {
      const list = validList(id, parsed?.[id]);
      if (list.length) rankings[id] = list;
    }
  } catch {
    canSave = false;
  }

  function readShare() {
    const params = new URLSearchParams(location.hash.slice(1));
    const id = Number(params.get('character'));
    const items = validList(id, (params.get('top') || '').split(','));
    return items.length ? { id, items } : null;
  }

  let shared = readShare();
  let character = shared?.id ?? characters.keys().next().value;
  let band = characters.get(character).band;
  let rarity = 'all';
  let attribute = 'all';
  let stage = 'all';
  let visibleCount = pageSize;
  let renderedCount = 0;
  let shownArts = [];
  let toastTimeout;
  let activeArt;
  const rankList = byId('rank-list');
  const rankPicker = byId('rank-picker');
  const rankPickerCards = byId('rank-picker-cards');
  const rankPickerScroll = byId('rank-picker-scroll');
  const pickerFilters = document.querySelector('.filter-box').cloneNode(true);
  for (const control of pickerFilters.querySelectorAll('[id]')) control.id = 'rank-picker-' + control.id;
  byId('rank-picker-filters').append(pickerFilters);
  let editingSlot = null;
  let pickerArts = [];
  let pickerRendered = 0;

  function posterRows() {
    return [...bands.keys()].flatMap(bandId => [...characters.values()].flatMap(member => {
      const picks = rankings[member.id] || [];
      return member.band === bandId && picks.length
        ? [{ member, band: bands.get(bandId), arts: picks.map(key => arts.get(key)) }]
        : [];
    }));
  }

  function node(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined) element.textContent = content;
    return element;
  }

  function button(className, content, label) {
    const element = node('button', className, content);
    element.type = 'button';
    if (label) element.setAttribute('aria-label', label);
    return element;
  }

  function announce(message) {
    byId('toast').textContent = message;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { byId('toast').textContent = ''; }, 2700);
  }

  function list() {
    return shared?.id === character ? shared.items : (rankings[character] || []);
  }

  function saveList(items) {
    rankings[character] = validList(character, items);
    if (shared?.id === character) {
      shared = null;
      history.replaceState(null, '', location.pathname + location.search);
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(rankings));
      canSave = true;
    } catch {
      canSave = false;
    }
    drawRanking();
    updatePickButtons();
    if (activeArt) updateDialogButton();
  }

  function artUrls(art, forPoster = false) {
    if (forPoster && window.BANDORI_PAGES_BUILD) {
      const local = art.regions
        .map(region => region + '_' + art.resource + '_' + art.stage + '.png')
        .filter(filename => localFiles.has(filename))
        .map(filename => './art/' + filename);
      return [...local, './media/card/' + encodeURIComponent(art.resource) + '/' + art.stage + '.webp'];
    }
    return art.regions.flatMap(region => {
      const filename = region + '_' + art.resource + '_' + art.stage + '.png';
      if (forPoster) {
        return [localFiles.has(filename) ? './art/' + filename :
          './media/card/' + region + '/' + encodeURIComponent(art.resource) + '/' + art.stage + '.png'];
      }
      const remote = source + '/assets/' + region + '/characters/resourceset/' +
        encodeURIComponent(art.resource) + '_rip/card_' + art.stage + '.png';
      return localFiles.has(filename) ? ['./art/' + filename, remote] : [remote];
    });
  }

  function image(art, eager = false, onMissing) {
    const element = node('img', 'artwork');
    element.alt = '';
    element.loading = eager ? 'eager' : 'lazy';
    element.decoding = 'async';
    const urls = artUrls(art);
    let next = 0;
    function tryImage() {
      if (next < urls.length) {
        element.src = urls[next++];
      } else if (onMissing) {
        onMissing(element);
      }
    }
    element.addEventListener('error', tryImage);
    tryImage();
    return element;
  }

  function imageMissing(element) {
    element.alt = '';
    element.replaceWith(node('span', 'image-missing', '卡面暂时无法加载'));
  }

  function makeOption(label, kind, id, selected, action) {
    const option = button('option', '');
    const icon = node('img', 'option-icon ' + kind + '-icon');
    icon.alt = '';
    icon.src = './icons/' + kind + '-' + id + '.png';
    icon.decoding = 'async';
    option.append(icon, node('span', 'option-label', label));
    option.setAttribute('aria-pressed', String(selected));
    option.addEventListener('click', action);
    return option;
  }

  function updatePressed(container, dataKey, selected) {
    for (const option of container.querySelectorAll('button')) {
      option.setAttribute('aria-pressed', String(option.dataset[dataKey] === String(selected)));
    }
  }

  function drawBands() {
    for (const [id, name] of bands) {
      const option = makeOption(name, 'band', id, id === band, () => {
        if (id === band) return;
        band = id;
        selectCharacter([...characters.values()].find(member => member.band === id).id);
        updatePressed(byId('bands'), 'band', band);
        drawCharacters();
      });
      option.dataset.band = id;
      byId('bands').append(option);
    }
  }

  function drawCharacters() {
    const options = [...characters.values()].filter(member => member.band === band).map(member => {
      const option = makeOption(member.name, 'character', member.id, member.id === character, () => {
        if (member.id !== character) selectCharacter(member.id);
        updatePressed(byId('characters'), 'character', character);
      });
      option.dataset.character = member.id;
      if (member.en) option.title = member.en;
      return option;
    });
    byId('characters').replaceChildren(...options);
  }

  function selectCharacter(id) {
    character = id;
    byId('current-band').textContent = bands.get(band);
    byId('gallery-title').textContent = characters.get(id).name + '的卡面';
    updateGallery();
    drawRanking();
  }

  function updateGallery() {
    visibleCount = pageSize;
    renderedCount = 0;
    shownArts = filteredArts(stage, rarity, attribute);
    byId('cards').replaceChildren();
    byId('results').textContent = shownArts.length + ' 张卡面';
    byId('empty-gallery').hidden = shownArts.length > 0;
    drawCards();
  }

  function filteredArts(stage, rarity, attribute) {
    return byCharacter.get(character).filter(art =>
      (stage === 'all' || art.stage === stage) &&
      (rarity === 'all' || art.stars === Number(rarity)) &&
      (attribute === 'all' || art.attribute === attribute));
  }

  function drawCards() {
    const end = Math.min(visibleCount, shownArts.length);
    const fragment = document.createDocumentFragment();
    shownArts.slice(renderedCount, end).forEach((art, index) =>
      fragment.append(makeCard(art, renderedCount + index < 6)));
    byId('cards').append(fragment);
    renderedCount = end;
    const remaining = shownArts.length - end;
    byId('more').hidden = remaining === 0;
    byId('more').textContent = '显示更多（还有 ' + remaining + ' 张）';
    updatePickButtons();
  }

  function makeCard(art, eager) {
    const card = node('article', 'card');
    card.dataset.art = art.key;
    const artwork = button('card-image', '', '查看大图：' + art.name + ' · ' + stages[art.stage]);
    addArtwork(artwork, art, eager);
    artwork.addEventListener('click', () => openArt(art));

    const info = node('div', 'card-info');
    const pick = button('pick-button', '＋');
    pick.addEventListener('click', () => toggleArt(art));
    info.append(cardCopy(art, 'h3'), pick);
    card.append(artwork, info);
    return card;
  }

  function addArtwork(container, art, eager) {
    container.append(image(art, eager, imageMissing),
      node('span', 'card-stage' + (art.stage === 'after_training' ? ' trained' : ''), stages[art.stage]));
  }

  function cardCopy(art, heading) {
    const title = node(heading, 'card-title', art.name);
    title.title = art.name;
    const meta = node('span', 'card-meta');
    const stars = node('span', 'stars', '★'.repeat(art.stars));
    stars.setAttribute('aria-label', art.stars + ' 星');
    const [color, hex] = attributes[art.attribute] || ['未知', '#6b6372'];
    const attributeLabel = node('span', '', color);
    const dot = node('span', 'attribute-dot');
    dot.style.setProperty('--attribute', hex);
    attributeLabel.prepend(dot);
    meta.append(stars, attributeLabel);
    const copy = node(heading === 'h3' ? 'div' : 'span', 'card-copy');
    copy.append(title, meta);
    return copy;
  }

  function updatePickButtons() {
    const ranking = list();
    for (const card of byId('cards').children) {
      const art = arts.get(card.dataset.art);
      const number = ranking.indexOf(art.key) + 1;
      const pick = card.querySelector('.pick-button');
      card.dataset.picked = Boolean(number);
      pick.textContent = number || '＋';
      pick.setAttribute('aria-pressed', String(Boolean(number)));
      pick.setAttribute('aria-label', (number ? '移出榜单：' : '加入榜单：') + art.name + ' · ' + stages[art.stage]);
    }
  }

  function toggleArt(art) {
    const current = [...list()];
    const index = current.indexOf(art.key);
    const free = Array.from({ length: listSize }, (_, i) => current[i]).findIndex(key => !key);
    if (shared?.id === character) {
      announce('先保存分享榜单或返回自己的榜单。');
    } else if (index >= 0) {
      current[index] = null;
      saveList(current);
      announce('已移出榜单');
    } else if (free < 0) {
      announce('榜单已有 5 张卡面，移除一张后即可加入。');
    } else {
      current[free] = art.key;
      saveList(current);
      announce('已加入第 ' + (free + 1) + ' 名');
    }
  }

  function rankAction(label, accessibleLabel, key, action, disabled = false) {
    const control = button('icon-button', label, accessibleLabel);
    control.dataset.action = key;
    control.title = accessibleLabel;
    control.disabled = disabled;
    control.addEventListener('click', action);
    return control;
  }

  function drawRanking() {
    const current = list();
    const count = current.filter(Boolean).length;
    const isShared = shared?.id === character;
    const rows = Array.from({ length: listSize }, (_, index) => {
      const art = arts.get(current[index]);
      const row = node('li', 'rank-row' + (art ? '' : ' empty'));
      row.dataset.slot = index;
      const trigger = isShared ? node('div', 'rank-slot') : button('rank-slot rank-slot-button', '',
        '第 ' + (index + 1) + ' 名：' + (art ? art.name + ' · ' + stages[art.stage] + '，更换卡面' : '选择卡面'));
      if (!isShared) {
        trigger.setAttribute('aria-haspopup', 'dialog');
        trigger.addEventListener('click', () => openRankPicker(index));
      }
      trigger.append(node('span', 'rank-num', index + 1));
      row.append(trigger);
      if (!art) {
        trigger.append(node('span', 'rank-placeholder', isShared ? '—' : '＋ 选卡'));
        return row;
      }
      row.dataset.key = art.key;
      const artwork = image(art, true, imageMissing);
      if (isShared) artwork.alt = art.name + ' · ' + stages[art.stage];
      artwork.draggable = false;
      trigger.append(artwork);
      if (!isShared) {
        const actions = node('div', 'rank-actions');
        actions.append(
          rankAction('上移', '上移 ' + art.name, 'up', () => moveRank(index, -1), index === 0),
          rankAction('下移', '下移 ' + art.name, 'down', () => moveRank(index, 1), index === listSize - 1),
          rankAction('移除', '移除 ' + art.name, 'remove', () => {
            toggleArt(art);
            focusRank(index);
          }));
        row.append(actions);
      }
      return row;
    });
    rankList.replaceChildren(...rows);
    byId('ranking-title').textContent = isShared ? '分享的 Top 5' : '我的 Top 5';
    byId('ranking-name').textContent = characters.get(character).name;
    byId('progress').textContent = count + ' / ' + listSize;
    const tip = byId('ranking-tip');
    tip.replaceChildren();
    if (isShared) {
      const use = button('outline-button', '保存到我的榜单');
      use.onclick = () => {
        if (rankings[character]?.length && !window.confirm('用分享的卡面替换此角色已有的榜单？')) return;
        saveList([...current]);
        announce('已保存分享的榜单');
      };
      const back = button('outline-button', '返回我的榜单');
      back.onclick = () => {
        shared = null;
        history.replaceState(null, '', location.pathname + location.search);
        drawRanking();
        updatePickButtons();
      };
      tip.append(use, ' ', back);
    } else {
      tip.textContent = '点名次选卡或换卡，长按卡面拖动排序。';
    }
    byId('copy').disabled = count === 0;
    byId('saved').textContent = isShared ? '正在预览分享结果' :
      (canSave ? '榜单自动保存在此浏览器' : '此浏览器无法保存榜单');
  }

  function focusRank(index, action) {
    const row = rankList.children[index];
    const control = action && row?.querySelector('[data-action="' + action + '"]:enabled');
    (control || row?.querySelector('.rank-slot-button'))?.focus({ preventScroll: true });
  }

  function moveRank(index, direction) {
    const next = index + direction;
    if (reorderRank(index, next)) focusRank(next, direction < 0 ? 'up' : 'down');
  }

  function reorderRank(index, next) {
    const current = list();
    if (!current[index] || index === next || next < 0 || next >= listSize || shared?.id === character) return false;
    const items = Array.from({ length: listSize }, (_, i) => current[i] || null);
    const moved = items[index];
    if (items[next]) {
      items.splice(index, 1);
      items.splice(next, 0, moved);
    } else {
      items[index] = null;
      items[next] = moved;
    }
    saveList(items);
    announce('已调整为第 ' + (next + 1) + ' 名');
    return true;
  }

  function openRankPicker(index) {
    if (shared?.id === character) return;
    editingSlot = index;
    const verb = list()[index] ? '更换' : '选择';
    byId('rank-picker-title').textContent = verb + '第 ' + (index + 1) + ' 名卡面';
    byId('rank-picker-character').textContent = characters.get(character).name;
    resetRankPicker();
    rankPicker.showModal();
    rankPickerScroll.scrollTop = 0;
  }

  function resetRankPicker() {
    byId('rank-picker-rarity').value = 'all';
    byId('rank-picker-attribute').value = 'all';
    updatePressed(byId('rank-picker-stages'), 'stage', 'all');
    updateRankPicker();
  }

  function updateRankPicker() {
    const selectedStage = byId('rank-picker-stages').querySelector('[aria-pressed="true"]').dataset.stage;
    pickerArts = filteredArts(selectedStage, byId('rank-picker-rarity').value, byId('rank-picker-attribute').value);
    pickerRendered = 0;
    rankPickerCards.replaceChildren();
    rankPickerScroll.scrollTop = 0;
    byId('rank-picker-count').textContent = pickerArts.length + ' 张卡面';
    byId('rank-picker-empty').hidden = pickerArts.length > 0;
    drawRankPickerPage();
  }

  function drawRankPickerPage() {
    const current = list();
    const fragment = document.createDocumentFragment();
    const end = Math.min(pickerRendered + pageSize, pickerArts.length);
    for (let index = pickerRendered; index < end; index++) {
      const art = pickerArts[index];
      const rank = current.indexOf(art.key);
      const status = rank === editingSlot ? '当前卡面' : (rank >= 0 ? '第 ' + (rank + 1) + ' 名' : '');
      const option = button('card rank-picker-option', '', [art.name, stages[art.stage], status].filter(Boolean).join(' · '));
      option.dataset.art = art.key;
      if (rank === editingSlot) option.setAttribute('aria-current', 'true');
      const visual = node('span', 'card-image');
      addArtwork(visual, art, index < 6);
      const info = node('span', 'card-info');
      info.append(cardCopy(art, 'span'));
      if (status) info.append(node('span', 'picker-card-status', status));
      option.append(visual, info);
      option.addEventListener('click', () => assignRank(art));
      fragment.append(option);
    }
    rankPickerCards.append(fragment);
    pickerRendered = end;
    const remaining = pickerArts.length - end;
    const more = byId('rank-picker-more');
    more.hidden = !remaining;
    more.textContent = '显示更多（还有 ' + remaining + ' 张）';
  }

  function assignRank(art) {
    if (editingSlot === null || art.character !== character || shared?.id === character) return;
    const items = [...list()];
    const previous = items.indexOf(art.key);
    if (previous !== editingSlot) {
      if (previous >= 0) items[previous] = items[editingSlot] || null;
      items[editingSlot] = art.key;
      saveList(items);
      announce('已设为第 ' + (editingSlot + 1) + ' 名');
    }
    rankPicker.close();
  }

  function installRankDrag() {
    const holdTime = 320;
    const moveTolerance = 10;
    let drag;
    let blockPointerClick = false;

    function updateDropTarget() {
      const { x, y } = drag;
      const hit = document.elementFromPoint(x, y)?.closest('#rank-list .rank-row');
      let target = hit;
      if (!target) {
        const bounds = rankList.getBoundingClientRect();
        if (x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom) {
          let closest = Infinity;
          for (const row of rankList.children) {
            const rect = row.getBoundingClientRect();
            const distance = Math.hypot(x - (rect.left + rect.width / 2), y - (rect.top + rect.height / 2));
            if (distance < closest) {
              closest = distance;
              target = row;
            }
          }
        }
      }
      if (target === drag.row) target = undefined;
      if (drag.target !== target) {
        drag.target?.removeAttribute('data-drop-target');
        target?.setAttribute('data-drop-target', 'true');
        drag.target = target;
      }
    }

    function moveGhost() {
      drag.ghost.style.transform = 'translate3d(' + (drag.x - drag.offsetX) +
        'px,' + (drag.y - drag.offsetY) + 'px,0)';
      updateDropTarget();
    }

    function scrollAtEdge() {
      if (!drag?.ghost) return;
      const margin = 64;
      const height = window.innerHeight;
      const direction = drag.y < margin ? -1 : (drag.y > height - margin ? 1 : 0);
      if (direction) {
        const bounds = rankList.getBoundingClientRect();
        if ((direction < 0 && bounds.top < margin) || (direction > 0 && bounds.bottom > height - margin)) {
          window.scrollBy(0, direction * 12);
          updateDropTarget();
        }
      }
      drag.frame = window.requestAnimationFrame(scrollAtEdge);
    }

    function start() {
      if (!drag || !drag.row.isConnected) return;
      const rect = drag.trigger.getBoundingClientRect();
      drag.ghost = drag.trigger.cloneNode(true);
      drag.ghost.classList.add('rank-ghost');
      drag.ghost.setAttribute('aria-hidden', 'true');
      drag.ghost.tabIndex = -1;
      drag.ghost.style.width = rect.width + 'px';
      drag.ghost.style.height = rect.height + 'px';
      drag.offsetX = drag.x - rect.left;
      drag.offsetY = drag.y - rect.top;
      drag.trigger.setPointerCapture?.(drag.pointer);
      drag.row.setAttribute('data-dragging', 'true');
      document.documentElement.classList.add('rank-dragging');
      document.body.append(drag.ghost);
      moveGhost();
      drag.frame = window.requestAnimationFrame(scrollAtEdge);
    }

    function stop(commit = false) {
      if (!drag) return;
      const { row, trigger, pointer, timer, frame, target, ghost } = drag;
      drag = undefined;
      clearTimeout(timer);
      if (!ghost) return;
      blockPointerClick = true;
      window.cancelAnimationFrame(frame);
      ghost.remove();
      row.removeAttribute('data-dragging');
      target?.removeAttribute('data-drop-target');
      document.documentElement.classList.remove('rank-dragging');
      if (trigger.hasPointerCapture?.(pointer)) trigger.releasePointerCapture(pointer);
      if (commit && target && reorderRank(Number(row.dataset.slot), Number(target.dataset.slot))) {
        focusRank(Number(target.dataset.slot));
      }
    }

    rankList.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.isPrimary === false || drag) return;
      const trigger = event.target.closest('.rank-slot-button');
      blockPointerClick = false;
      const row = trigger?.closest('.rank-row[data-key]');
      if (!row) return;
      drag = {
        trigger, row, pointer: event.pointerId, startX: event.clientX, startY: event.clientY,
        x: event.clientX, y: event.clientY, timer: setTimeout(start, holdTime)
      };
    });
    document.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.pointer) return;
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (drag.ghost) {
        moveGhost();
      } else if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > moveTolerance) {
        blockPointerClick = true;
        stop();
      }
    });
    document.addEventListener('pointerup', event => {
      if (!drag || event.pointerId !== drag.pointer) return;
      if (drag.ghost) {
        drag.x = event.clientX;
        drag.y = event.clientY;
        updateDropTarget();
      }
      stop(true);
    });
    document.addEventListener('pointercancel', event => {
      if (drag?.pointer === event.pointerId) stop();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && drag) {
        event.preventDefault();
        stop();
      }
    });
    window.addEventListener('blur', () => stop());
    rankList.addEventListener('click', event => {
      if (event.detail && blockPointerClick && event.target.closest('.rank-slot-button')) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    rankList.addEventListener('contextmenu', event => {
      if (event.target.closest('.rank-row[data-key] .rank-slot-button')) event.preventDefault();
    });
  }

  function openArt(art) {
    activeArt = art;
    byId('art-title').textContent = art.name;
    byId('art-stage').textContent = stages[art.stage] + ' · ' + art.stars + ' 星';
    byId('full-image').replaceChildren(image(art, true, imageMissing));
    byId('source-card').href = source + '/info/cards/' + art.id;
    updateDialogButton();
    byId('art-dialog').showModal();
  }

  function updateDialogButton() {
    const pick = byId('dialog-pick');
    pick.textContent = list().includes(activeArt.key) ? '移出榜单' : '加入 Top 5';
    pick.disabled = shared?.id === character;
  }

  function setStage(nextStage) {
    stage = nextStage;
    updatePressed(byId('stages'), 'stage', stage);
    updateGallery();
  }

  byId('stages').addEventListener('click', event => {
    const control = event.target.closest('button');
    if (control) setStage(control.dataset.stage);
  });
  byId('rarity').addEventListener('change', event => { rarity = event.target.value; updateGallery(); });
  byId('attribute').addEventListener('change', event => { attribute = event.target.value; updateGallery(); });
  byId('more').addEventListener('click', () => {
    const firstNew = renderedCount;
    visibleCount += pageSize;
    drawCards();
    byId('cards').children[firstNew]?.querySelector('button')?.focus({ preventScroll: true });
  });
  byId('reset-filters').addEventListener('click', () => {
    rarity = byId('rarity').value = 'all';
    attribute = byId('attribute').value = 'all';
    setStage('all');
    byId('stages').querySelector('[data-stage="all"]').focus();
  });
  byId('dialog-pick').addEventListener('click', () => { if (activeArt) toggleArt(activeArt); });
  byId('art-dialog').addEventListener('close', () => { activeArt = null; });
  byId('rank-picker-stages').addEventListener('click', event => {
    const control = event.target.closest('button[data-stage]');
    if (!control) return;
    updatePressed(byId('rank-picker-stages'), 'stage', control.dataset.stage);
    updateRankPicker();
  });
  byId('rank-picker-rarity').addEventListener('change', updateRankPicker);
  byId('rank-picker-attribute').addEventListener('change', updateRankPicker);
  byId('rank-picker-reset').addEventListener('click', () => {
    resetRankPicker();
    byId('rank-picker-stages').querySelector('[data-stage="all"]').focus();
  });
  byId('rank-picker-more').addEventListener('click', () => {
    const next = pickerRendered;
    drawRankPickerPage();
    rankPickerCards.children[next]?.focus({ preventScroll: true });
  });
  rankPicker.addEventListener('close', () => {
    focusRank(editingSlot);
    editingSlot = null;
  });
  byId('copy').addEventListener('click', async () => {
    const url = new URL(location.href);
    url.hash = new URLSearchParams({ character, top: list().join(',') });
    try {
      await navigator.clipboard.writeText(url.href);
      announce('已复制榜单链接');
    } catch {
      window.prompt('复制这条榜单链接', url.href);
    }
  });
  document.querySelector('.my-link').addEventListener('click', event => {
    if (!shared) return;
    event.preventDefault();
    byId('ranking').scrollIntoView();
  });

  window.BANDORI_POSTER({
    getRows: posterRows,
    getArtUrls: art => artUrls(art, true),
    stages
  });

  installRankDrag();
  drawBands();
  drawCharacters();
  selectCharacter(character);
})();
