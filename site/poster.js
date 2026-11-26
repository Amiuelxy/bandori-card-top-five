(() => {
  'use strict';

  const width = 1760;
  const headerHeight = 224;
  const rowStart = 291;
  const rowHeight = 184;
  const artStart = 339;
  const columnWidth = 274;
  const artWidth = 253;
  const artHeight = 140;
  const ink = '#321c37';
  const muted = '#77566f';
  const pink = '#a02768';
  const fonts = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif';
  const nameKey = 'bandori-card-top-five:poster-name';
  // Use a different frame when the first pose includes an exasperation mark.
  const posterChibiPoses = {
    3: [104, 672, 230, 316],
    9: [78, 652, 291, 372],
    22: [74, 626, 244, 373],
    23: [71, 615, 254, 384],
    27: [50, 643, 266, 347],
    28: [491, 184, 272, 350]
  };

  function rectangle(ctx, x, y, w, h, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  }

  function sparkle(ctx, x, y, size, color) {
    const inner = size * .22;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + inner, y - inner);
    ctx.lineTo(x + size, y);
    ctx.lineTo(x + inner, y + inner);
    ctx.lineTo(x, y + size);
    ctx.lineTo(x - inner, y + inner);
    ctx.lineTo(x - size, y);
    ctx.lineTo(x - inner, y - inner);
    ctx.closePath();
    ctx.fill();
  }

  function label(ctx, text, x, y, size, color, { weight = 600, align = 'left', max } = {}) {
    ctx.font = weight + ' ' + size + 'px ' + fonts;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    if (max && ctx.measureText(text).width > max) {
      const parts = Array.from(text);
      while (parts.length && ctx.measureText(parts.join('') + '…').width > max) parts.pop();
      text = parts.join('') + '…';
    }
    ctx.fillText(text, x, y);
  }

  function drawImage(ctx, image, x, y, w, h, { crop = false, source, radius = 0 } = {}) {
    const [sx, sy, sw, sh] = source || [0, 0, image.width, image.height];
    const scale = crop ? Math.max(w / sw, h / sh) : Math.min(w / sw, h / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.clip();
    ctx.drawImage(image, sx, sy, sw, sh, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  }

  function drawHeader(ctx, name, rows) {
    const gradient = ctx.createLinearGradient(0, 0, width, headerHeight);
    gradient.addColorStop(0, '#271733');
    gradient.addColorStop(.68, '#512344');
    gradient.addColorStop(1, '#962d67');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, headerHeight);
    ctx.strokeStyle = '#ffd5eb27';
    ctx.lineWidth = 2;
    for (const x of [1390, 1450, 1510, 1570, 1630, 1690, 1750, 1810]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - 145, headerHeight);
      ctx.stroke();
    }
    sparkle(ctx, 72, 48, 10, '#ffc1e0');
    label(ctx, 'BANG DREAM! GIRLS BAND PARTY!', 95, 48, 24, '#ffc1e0', { weight: 800 });
    label(ctx, '最喜欢的卡面 Top 5', 61, 121, 72, '#fff8fc', { weight: 800 });
    label(ctx, '填表人  ' + (name.trim() || '未署名'), 66, 181, 27, '#ffd4eb', { max: 1200 });
    label(ctx, rows.length + ' 位角色', 1696, 180, 26, '#fff0f8', { align: 'right' });
    sparkle(ctx, 1624, 82, 38, '#ffc4e1');
    sparkle(ctx, 1540, 53, 17, '#ffedf7');
  }

  function drawTable(ctx, canvas, rows) {
    ctx.fillStyle = '#fff5fa';
    ctx.fillRect(0, headerHeight, width, canvas.height - headerHeight);
    label(ctx, '角色', 68, 259, 24, muted, { weight: 800 });
    for (let place = 0; place < 5; place++) {
      const x = artStart + place * columnWidth;
      const first = place === 0;
      rectangle(ctx, x, 239, artWidth, 41, 10, first ? '#ffe4ab' : '#f3dce9');
      label(ctx, '第 ' + (place + 1) + ' 名', x + artWidth / 2, 259, 22,
        first ? '#795315' : pink, { align: 'center', weight: 800 });
    }
    rows.forEach((row, index) => {
      const y = rowStart + rowHeight * index;
      rectangle(ctx, 52, y, 1656, rowHeight - 10, 15, index % 2 ? '#faeaf4' : '#fffdfd');
      rectangle(ctx, 52, y + 15, 5, rowHeight - 41, 2, row.member.color);
      label(ctx, row.member.name, 176, y + 76, 25, ink, { weight: 800, max: 150 });
      label(ctx, row.band, 177, y + 108, 18, muted, { max: 150 });
      for (let place = 0; place < 5; place++) {
        const x = artStart + place * columnWidth;
        rectangle(ctx, x, y + 8, artWidth, artHeight, 11, '#f2e4ed');
        label(ctx, '—', x + artWidth / 2, y + 8 + artHeight / 2, 26, '#9b8197', { align: 'center' });
      }
    });
    const footerY = rowStart + rows.length * rowHeight;
    ctx.fillStyle = '#ecd3e4';
    ctx.fillRect(52, footerY + 7, 1656, 2);
    label(ctx, '心动卡面  ·  Bandori Card Club', 57, footerY + 39, 21, pink, { weight: 800 });
    label(ctx, '卡面与 Q 版素材  /  Bestdori!', 1703, footerY + 39, 18, muted, { align: 'right' });
  }

  async function loadImage(urls, signal) {
    for (const url of urls) {
      try {
        const response = await fetch(url, { signal });
        if (!response.ok) continue;
        return await createImageBitmap(await response.blob());
      } catch (error) {
        if (signal.aborted) throw error;
      }
    }
    return null;
  }

  async function drawRows(ctx, rows, getArtUrls, stages, signal, progress) {
    const jobs = rows.flatMap((row, index) => {
      const y = rowStart + rowHeight * index;
      const id = String(row.member.id).padStart(3, '0');
      const source = posterChibiPoses[row.member.id] ?? window.BANDORI_CHIBI[row.member.id];
      return [
        {
          urls: ['./media/chibi/' + id + '.png'],
          draw: image => drawImage(ctx, image, 68, y + 12, 99, 143, { source })
        },
        ...row.arts.flatMap((art, place) => {
          if (!art) return [];
          const x = artStart + place * columnWidth;
          return {
            urls: getArtUrls(art),
            draw(image) {
              drawImage(ctx, image, x, y + 8, artWidth, artHeight, { crop: true, radius: 11 });
              const trained = art.stage === 'after_training';
              rectangle(ctx, x + 7, y + 15, 65, 26, 6, trained ? '#8a2256ef' : '#24162dee');
              label(ctx, stages[art.stage], x + 39.5, y + 28, 15, '#fff9fd', { align: 'center' });
              label(ctx, art.name, x + 3, y + 161, 18, ink, { max: artWidth - 7 });
            },
            missing() {
              label(ctx, art.name + ' · 图片加载失败', x + 3, y + 161, 18, ink, { max: artWidth - 7 });
            }
          };
        })
      ];
    });
    let cursor = 0;
    let done = 0;
    let missing = 0;
    const workers = Array.from({ length: Math.min(jobs.length, 6) }, async () => {
      while (!signal.aborted && cursor < jobs.length) {
        const job = jobs[cursor++];
        const image = await loadImage(job.urls, signal);
        try {
          if (signal.aborted) return;
          if (image) {
            job.draw(image);
          } else {
            missing++;
            job.missing?.();
          }
          progress(++done, jobs.length);
        } finally {
          image?.close();
        }
      }
    });
    await Promise.all(workers);
    return missing;
  }

  window.BANDORI_POSTER = ({ getRows, getArtUrls, stages }) => {
    const get = id => document.getElementById(id);
    const dialog = get('poster-dialog');
    const input = get('poster-name');
    const canvas = get('poster-canvas');
    const status = get('poster-status');
    const download = get('poster-download');
    const retry = get('poster-retry');
    const preview = get('poster-preview');
    const roleGroup = get('poster-roles');
    const roleOptions = get('poster-role-options');
    let available = [];
    let selected = new Set();
    let rows = [];
    let controller;
    let renderTimer;

    try {
      input.value = localStorage.getItem(nameKey) || '';
    } catch {}

    async function render() {
      clearTimeout(renderTimer);
      controller?.abort();
      const request = new AbortController();
      controller = request;
      const { signal } = request;
      download.disabled = true;
      retry.hidden = true;
      canvas.hidden = !rows.length;
      if (!rows.length) {
        preview.setAttribute('aria-busy', 'false');
        status.textContent = available.length ? '请至少勾选一位角色。' : '先为任意角色选一张卡面，就可以生成海报。';
        return;
      }
      preview.setAttribute('aria-busy', 'true');
      canvas.width = width;
      canvas.height = rowStart + rows.length * rowHeight + 70;
      const ctx = canvas.getContext('2d');
      status.textContent = '正在加载卡面和 Q 版素材…';
      try {
        if (!ctx) throw new Error('Canvas unavailable');
        drawTable(ctx, canvas, rows);
        drawHeader(ctx, input.value, rows);
        const missing = await drawRows(ctx, rows, getArtUrls, stages, signal, (done, total) => {
          status.textContent = '正在加载素材（' + done + ' / ' + total + '）';
        });
        if (signal.aborted) return;
        status.textContent = missing ? '有 ' + missing + ' 张素材未加载，重新加载后可下载完整海报。' : '';
        retry.hidden = missing === 0;
        download.disabled = missing > 0;
      } catch {
        if (signal.aborted) return;
        status.textContent = '海报生成遇到问题，请重新加载。';
        retry.hidden = false;
      } finally {
        if (!signal.aborted) preview.setAttribute('aria-busy', 'false');
      }
    }

    function roleOption({ member }) {
      const control = document.createElement('label');
      control.className = 'poster-role';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = member.id;
      checkbox.checked = true;
      const avatar = document.createElement('img');
      avatar.src = './icons/character-' + member.id + '.png';
      avatar.alt = '';
      const name = document.createElement('span');
      name.textContent = member.name;
      control.append(checkbox, avatar, name);
      return control;
    }

    function updateSelection(delay = false) {
      rows = available.filter(row => selected.has(row.member.id));
      get('poster-count').textContent = available.length
        ? '已选 ' + rows.length + ' / ' + available.length + ' 位角色'
        : '还没有已填写的角色';
      if (!delay || !rows.length) {
        render();
        return;
      }
      clearTimeout(renderTimer);
      controller?.abort();
      download.disabled = true;
      retry.hidden = true;
      canvas.hidden = true;
      preview.setAttribute('aria-busy', 'true');
      status.textContent = '正在更新海报预览…';
      renderTimer = setTimeout(render, 140);
    }

    function open() {
      available = getRows();
      selected = new Set(available.map(row => row.member.id));
      roleGroup.hidden = !available.length;
      roleOptions.replaceChildren(...available.map(roleOption));
      roleOptions.scrollTop = 0;
      dialog.showModal();
      updateSelection();
    }

    roleOptions.addEventListener('change', event => {
      const checkbox = event.target;
      if (!checkbox.matches('input[type="checkbox"]')) return;
      const id = Number(checkbox.value);
      if (checkbox.checked) selected.add(id);
      else selected.delete(id);
      updateSelection(true);
    });
    input.addEventListener('input', () => {
      try {
        localStorage.setItem(nameKey, input.value);
      } catch {}
      if (!canvas.hidden) {
        const ctx = canvas.getContext('2d');
        if (ctx) drawHeader(ctx, input.value, rows);
      }
    });
    get('open-poster').addEventListener('click', open);
    get('poster-shortcut').addEventListener('click', open);
    retry.addEventListener('click', render);
    dialog.addEventListener('close', () => {
      clearTimeout(renderTimer);
      controller?.abort();
    });
    download.addEventListener('click', () => {
      if (download.disabled || !controller || controller.signal.aborted) return;
      const request = controller;
      const filename = (input.value.trim().replace(/[<>:"/\\|?*]/g, '_') || '未署名') + ' · 最喜欢的卡面 Top 5.png';
      download.disabled = true;
      canvas.toBlob(blob => {
        if (request !== controller || request.signal.aborted) return;
        download.disabled = false;
        if (!blob) {
          status.textContent = 'PNG 保存失败，请再试一次。';
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }, 'image/png');
    });
  };
})();
