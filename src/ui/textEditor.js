function rgbToHex(colorStr) {
  if (!colorStr) return '#14171f';
  if (colorStr.startsWith('#')) return colorStr.slice(0, 7);
  const nums = colorStr.match(/\d+/g);
  if (!nums || nums.length < 3) return '#14171f';
  return (
    '#' +
    nums
      .slice(0, 3)
      .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0'))
      .join('')
  );
}

const FONT_PRESETS = [
  { label: 'Sans', css: "'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif" },
  { label: 'Mono', css: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace" },
  { label: 'Serif', css: "'Instrument Serif', Georgia, serif" }
];

export function initTextEditor() {
  const uiLayer = document.querySelector('.ui-layer');
  const webglCanvas = document.getElementById('webgl-canvas');
  const canvaToolbar = document.getElementById('canva-toolbar');
  const tbColorInput = document.getElementById('tb-color-input');
  const addTextBtn = document.getElementById('add-text-btn');
  const exportToggle = document.getElementById('export-toggle');
  const exportPopover = document.getElementById('export-popover');
  const exportPosterBtn = document.getElementById('export-poster-btn');
  const export3dBtn = document.getElementById('export-3d-btn');
  const exportToast = document.getElementById('export-toast');
  const originalTooltip = document.getElementById('original-name-tooltip');

  let selectedEl = null;
  let dragTarget = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let baseTx = 0;
  let baseTy = 0;
  let didDrag = false;
  let suppressNextClickEl = null;
  let toastTimer = null;

  function showToast(msg) {
    if (!exportToast) return;
    exportToast.textContent = msg;
    exportToast.removeAttribute('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      exportToast.setAttribute('hidden', '');
    }, 2200);
  }

  function clearPageSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      sel.removeAllRanges();
    }
  }

  function syncToolbarState() {
    if (!selectedEl || !canvaToolbar) return;
    if (tbColorInput) {
      tbColorInput.value = rgbToHex(window.getComputedStyle(selectedEl).color);
    }

    const fontBtn = canvaToolbar.querySelector('[data-tb="font"]');
    if (fontBtn) {
      const idx = Number(selectedEl.dataset.fontIdx || '0');
      fontBtn.textContent = FONT_PRESETS[idx]?.label ?? 'Sans';
    }

    const layerBtn = canvaToolbar.querySelector('[data-tb="layer"]');
    if (layerBtn) {
      layerBtn.textContent = selectedEl.classList.contains('is-back') ? 'Back' : 'Front';
    }

    const deleteBtn = canvaToolbar.querySelector('[data-tb="delete"]');
    if (deleteBtn) {
      deleteBtn.hidden = !selectedEl.classList.contains('custom-canva-text');
    }
  }

  function positionToolbar() {
    if (!selectedEl || !canvaToolbar) return;
    const rect = selectedEl.getBoundingClientRect();
    canvaToolbar.removeAttribute('hidden');
    syncToolbarState();

    const tbRect = canvaToolbar.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tbRect.width / 2;
    left = Math.max(12, Math.min(window.innerWidth - tbRect.width - 12, left));

    let top = rect.top - tbRect.height - 10;
    if (top < 12) {
      top = rect.bottom + 10;
    }
    if (top + tbRect.height > window.innerHeight - 12) {
      top = Math.max(12, window.innerHeight - tbRect.height - 12);
    }

    canvaToolbar.style.left = `${Math.round(left)}px`;
    canvaToolbar.style.top = `${Math.round(top)}px`;
  }

  function selectCanvaElement(el) {
    if (selectedEl && selectedEl !== el) {
      selectedEl.classList.remove('is-selected');
      selectedEl.removeAttribute('contenteditable');
      clearPageSelection();
    }
    selectedEl = el;
    if (selectedEl) {
      selectedEl.classList.add('is-selected');
      positionToolbar();
    } else if (canvaToolbar) {
      canvaToolbar.setAttribute('hidden', '');
      clearPageSelection();
    }
  }

  function enterInlineEdit(el) {
    if (!el || !el.isConnected) return;
    dragTarget = null;
    didDrag = false;
    el.setAttribute('contenteditable', 'true');
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function bindCanvaElement(el, isCustom = false) {
    el.dataset.originalText = el.innerText.trim();
    if (!el.dataset.tx) el.dataset.tx = '0';
    if (!el.dataset.ty) el.dataset.ty = '0';
    if (!el.dataset.fontIdx) el.dataset.fontIdx = '0';

    el.addEventListener('pointerdown', (event) => {
      if (el.getAttribute('contenteditable') === 'true') {
        event.stopPropagation();
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      clearPageSelection();
      selectCanvaElement(el);

      dragTarget = el;
      dragStartX = event.clientX;
      dragStartY = event.clientY;
      baseTx = parseFloat(el.dataset.tx || '0');
      baseTy = parseFloat(el.dataset.ty || '0');
      didDrag = false;
    });

    el.addEventListener('click', (event) => {
      if (el.tagName === 'A') {
        event.preventDefault();
      }
      event.stopPropagation();
    });

    el.addEventListener('dblclick', (event) => {
      event.preventDefault();
      event.stopPropagation();
      selectCanvaElement(el);
      enterInlineEdit(el);
    });

    el.addEventListener('blur', () => {
      el.removeAttribute('contenteditable');
      clearPageSelection();
      if (isCustom && !el.innerText.trim()) {
        el.innerText = 'New Text';
      }
      if (selectedEl === el) {
        positionToolbar();
      }
    });

    el.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') {
        el.removeAttribute('contenteditable');
        el.blur();
      }
    });

    el.addEventListener('input', () => {
      if (selectedEl === el) {
        positionToolbar();
      }
    });
  }

  // 1. Existing Canva-style editable text blocks
  const canvaEls = Array.from(document.querySelectorAll('.canva-text'));
  canvaEls.forEach((el) => bindCanvaElement(el, false));

  // 2. Drag-only elements (GitHub Author Page & Studio Controls button)
  const dragOnlyEls = Array.from(document.querySelectorAll('.canva-drag-only'));
  dragOnlyEls.forEach((el) => {
    el.dataset.tx = '0';
    el.dataset.ty = '0';

    el.addEventListener('pointerdown', (event) => {
      if (event.target.closest('.export-popover')) return;
      clearPageSelection();
      selectCanvaElement(null);
      dragTarget = el;
      dragStartX = event.clientX;
      dragStartY = event.clientY;
      baseTx = parseFloat(el.dataset.tx || '0');
      baseTy = parseFloat(el.dataset.ty || '0');
      didDrag = false;
    });

    el.addEventListener(
      'click',
      (event) => {
        if (suppressNextClickEl === el) {
          event.preventDefault();
          event.stopImmediatePropagation();
          suppressNextClickEl = null;
        }
      },
      true
    );
  });

  // 3. Add custom text block button
  if (addTextBtn && uiLayer) {
    addTextBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      const block = document.createElement('div');
      block.className = 'canva-text custom-canva-text';
      block.innerText = 'Custom Text';
      block.dataset.tx = '-90';
      block.dataset.ty = '-24';
      block.style.transform = 'translate(-90px, -24px)';
      uiLayer.appendChild(block);

      bindCanvaElement(block, true);
      attachTwoSecondTooltip(block, () => block.dataset.originalText);
      selectCanvaElement(block);
    });
  }

  // Allow selecting, dragging & editing Back-layer text positioned behind #webgl-canvas
  function findBackTextAt(clientX, clientY) {
    const backEls = Array.from(document.querySelectorAll('.canva-text.is-back'));
    for (let i = backEls.length - 1; i >= 0; i -= 1) {
      const rect = backEls[i].getBoundingClientRect();
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return backEls[i];
      }
    }
    return null;
  }

  if (webglCanvas) {
    webglCanvas.addEventListener(
      'pointerdown',
      (event) => {
        const hitBack = findBackTextAt(event.clientX, event.clientY);
        if (!hitBack) return;
        if (hitBack.getAttribute('contenteditable') === 'true') {
          event.stopImmediatePropagation();
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        clearPageSelection();
        selectCanvaElement(hitBack);

        dragTarget = hitBack;
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        baseTx = parseFloat(hitBack.dataset.tx || '0');
        baseTy = parseFloat(hitBack.dataset.ty || '0');
        didDrag = false;
      },
      true
    );

    webglCanvas.addEventListener(
      'dblclick',
      (event) => {
        const hitBack = findBackTextAt(event.clientX, event.clientY);
        if (!hitBack) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        selectCanvaElement(hitBack);
        enterInlineEdit(hitBack);
      },
      true
    );
  }

  window.addEventListener('pointermove', (event) => {
    if (!dragTarget) return;
    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;
    if (!didDrag && Math.hypot(dx, dy) > 4) {
      didDrag = true;
    }
    if (!didDrag) return;

    const tx = baseTx + dx;
    const ty = baseTy + dy;
    dragTarget.dataset.tx = String(tx);
    dragTarget.dataset.ty = String(ty);
    dragTarget.style.transform = `translate(${tx}px, ${ty}px)`;

    if (dragTarget === selectedEl) {
      positionToolbar();
    }
  });

  window.addEventListener('pointerup', () => {
    if (dragTarget && didDrag && dragTarget.classList.contains('canva-drag-only')) {
      const suppressed = dragTarget;
      suppressNextClickEl = suppressed;
      window.setTimeout(() => {
        if (suppressNextClickEl === suppressed) {
          suppressNextClickEl = null;
        }
      }, 80);
    }
    dragTarget = null;
  });

  // Deselect text & close export popover when clicking outside
  document.addEventListener('pointerdown', (event) => {
    if (
      exportPopover &&
      !exportPopover.hasAttribute('hidden') &&
      !event.target.closest('.export-wrap')
    ) {
      exportPopover.setAttribute('hidden', '');
      exportToggle?.setAttribute('aria-expanded', 'false');
    }

    if (!selectedEl) return;
    if (
      event.target.closest('.canva-text') ||
      event.target.closest('#canva-toolbar') ||
      event.target.closest('#add-text-btn')
    ) {
      return;
    }
    selectCanvaElement(null);
  });

  // 4. Toolbar actions (including Font & Front/Back Layer)
  if (canvaToolbar) {
    canvaToolbar.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });

    if (tbColorInput) {
      tbColorInput.addEventListener('input', () => {
        if (selectedEl) {
          selectedEl.style.color = tbColorInput.value;
        }
      });
    }

    canvaToolbar.querySelectorAll('[data-tb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!selectedEl) return;
        const action = btn.dataset.tb;

        if (action === 'edit') {
          enterInlineEdit(selectedEl);
        } else if (action === 'font') {
          const nextIdx = (Number(selectedEl.dataset.fontIdx || '0') + 1) % FONT_PRESETS.length;
          selectedEl.dataset.fontIdx = String(nextIdx);
          selectedEl.style.fontFamily = FONT_PRESETS[nextIdx].css;
          positionToolbar();
        } else if (action === 'layer') {
          selectedEl.classList.toggle('is-back');
          syncToolbarState();
        } else if (action === 'size-down' || action === 'size-up') {
          const current = parseFloat(window.getComputedStyle(selectedEl).fontSize) || 16;
          const next = Math.max(10, Math.min(120, current + (action === 'size-up' ? 3 : -3)));
          selectedEl.style.fontSize = `${next}px`;
          positionToolbar();
        } else if (action === 'bold') {
          const weight = window.getComputedStyle(selectedEl).fontWeight;
          selectedEl.style.fontWeight = parseInt(weight, 10) >= 600 ? '400' : '700';
          positionToolbar();
        } else if (action === 'italic') {
          const style = window.getComputedStyle(selectedEl).fontStyle;
          selectedEl.style.fontStyle = style === 'italic' ? 'normal' : 'italic';
          positionToolbar();
        } else if (action === 'align') {
          const order = ['left', 'center', 'right'];
          const cur = selectedEl.style.textAlign || 'left';
          const next = order[(order.indexOf(cur) + 1) % order.length];
          selectedEl.style.textAlign = next;
          positionToolbar();
        } else if (action === 'delete' && selectedEl.classList.contains('custom-canva-text')) {
          const toRemove = selectedEl;
          selectCanvaElement(null);
          toRemove.remove();
        } else if (action === 'reset') {
          selectedEl.dataset.tx = '0';
          selectedEl.dataset.ty = '0';
          selectedEl.dataset.fontIdx = '0';
          selectedEl.classList.remove('is-back');
          selectedEl.style.transform = '';
          selectedEl.style.fontFamily = '';
          selectedEl.style.fontSize = '';
          selectedEl.style.fontWeight = '';
          selectedEl.style.fontStyle = '';
          selectedEl.style.textAlign = '';
          selectedEl.style.color = '';
          if (selectedEl.dataset.originalText !== undefined) {
            selectedEl.innerText = selectedEl.dataset.originalText;
          }
          positionToolbar();
        }
      });
    });
  }

  // 5. Export Snapshot (Poster PNG & 3D Transparent PNG)
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function drawCanvaTextToCanvas(ctx, el, dpr) {
    const rect = el.getBoundingClientRect();
    const cs = window.getComputedStyle(el);
    const text = el.innerText;
    if (!text) return;

    const fontSize = parseFloat(cs.fontSize) * dpr;
    const lineHeight =
      cs.lineHeight === 'normal' ? fontSize * 1.15 : parseFloat(cs.lineHeight) * dpr;
    ctx.save();
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${fontSize}px ${cs.fontFamily}`;
    ctx.fillStyle = cs.color;
    ctx.textBaseline = 'top';

    const align = cs.textAlign || 'left';
    ctx.textAlign = align;
    const xBase =
      align === 'center'
        ? (rect.left + rect.width / 2) * dpr
        : align === 'right'
          ? rect.right * dpr
          : rect.left * dpr;

    const lines = text.split('\n');
    lines.forEach((line, idx) => {
      ctx.fillText(line, xBase, rect.top * dpr + idx * lineHeight);
    });
    ctx.restore();
  }

  if (exportToggle && exportPopover) {
    exportToggle.addEventListener('click', (event) => {
      event.stopPropagation();
      const hidden = exportPopover.hasAttribute('hidden');
      if (hidden) {
        exportPopover.removeAttribute('hidden');
        exportToggle.setAttribute('aria-expanded', 'true');
      } else {
        exportPopover.setAttribute('hidden', '');
        exportToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  if (export3dBtn && webglCanvas) {
    export3dBtn.addEventListener('click', () => {
      exportPopover?.setAttribute('hidden', '');
      exportToggle?.setAttribute('aria-expanded', 'false');
      webglCanvas.toBlob((blob) => {
        if (blob) {
          downloadBlob(blob, 'visual-effect-3d.png');
          showToast('Exported 3D Transparent PNG');
        }
      }, 'image/png');
    });
  }

  if (exportPosterBtn && webglCanvas) {
    exportPosterBtn.addEventListener('click', () => {
      exportPopover?.setAttribute('hidden', '');
      exportToggle?.setAttribute('aria-expanded', 'false');
      selectCanvaElement(null);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const outW = Math.round(window.innerWidth * dpr);
      const outH = Math.round(window.innerHeight * dpr);
      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const ctx = outCanvas.getContext('2d');

      const bgColor = window.getComputedStyle(document.body).backgroundColor || '#f3f1ec';
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, outW, outH);

      const allTextEls = Array.from(document.querySelectorAll('.canva-text'));
      allTextEls
        .filter((el) => el.classList.contains('is-back'))
        .forEach((el) => drawCanvaTextToCanvas(ctx, el, dpr));

      ctx.drawImage(webglCanvas, 0, 0, outW, outH);

      allTextEls
        .filter((el) => !el.classList.contains('is-back'))
        .forEach((el) => drawCanvaTextToCanvas(ctx, el, dpr));

      outCanvas.toBlob((blob) => {
        if (blob) {
          downloadBlob(blob, 'visual-effect-poster.png');
          showToast('Exported Poster PNG');
        }
      }, 'image/png');
    });
  }

  // 6. Studio Controls editable labels + 2-second hover original-name tooltip
  let hoverTimer = null;

  function hideOriginalTooltip() {
    if (hoverTimer) {
      clearTimeout(hoverTimer);
      hoverTimer = null;
    }
    if (originalTooltip) {
      originalTooltip.setAttribute('hidden', '');
    }
  }

  function showOriginalTooltip(targetEl, originalText) {
    if (!originalTooltip || !originalText) return;
    originalTooltip.textContent = `Original: ${originalText}`;
    originalTooltip.removeAttribute('hidden');

    const rect = targetEl.getBoundingClientRect();
    const ttRect = originalTooltip.getBoundingClientRect();
    const left = Math.max(
      8,
      Math.min(window.innerWidth - ttRect.width - 8, rect.left + rect.width / 2 - ttRect.width / 2)
    );
    let top = rect.top - ttRect.height - 8;
    if (top < 8) {
      top = rect.bottom + 8;
    }
    originalTooltip.style.left = `${Math.round(left)}px`;
    originalTooltip.style.top = `${Math.round(top)}px`;
  }

  function attachTwoSecondTooltip(el, getOriginal) {
    el.addEventListener('pointerenter', () => {
      hideOriginalTooltip();
      hoverTimer = window.setTimeout(() => {
        showOriginalTooltip(el, getOriginal());
      }, 2000);
    });
    el.addEventListener('pointerleave', hideOriginalTooltip);
    el.addEventListener('pointerdown', hideOriginalTooltip);
  }

  canvaEls.forEach((el) => {
    attachTwoSecondTooltip(el, () => el.dataset.originalText);
  });

  const studioTargets = document.querySelectorAll(
    '#studio-panel .panel-title, #studio-panel .panel-label, #studio-panel .panel-sublabel, #studio-panel .axis-label, #studio-panel .chip, #studio-panel .import-btn, #studio-panel .reset-footer-btn, #studio-panel .slider-row > span'
  );

  studioTargets.forEach((el) => {
    const textNodes = Array.from(el.childNodes).filter(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0
    );
    if (textNodes.length === 0) return;

    const targetNode = textNodes[textNodes.length - 1];
    const originalLabel = targetNode.textContent.trim();
    const span = document.createElement('span');
    span.className = 'studio-editable';
    span.textContent = originalLabel;
    span.dataset.originalLabel = originalLabel;
    span.title = 'Double-click to edit';

    el.replaceChild(span, targetNode);

    span.addEventListener('dblclick', (event) => {
      event.preventDefault();
      event.stopPropagation();
      hideOriginalTooltip();
      span.setAttribute('contenteditable', 'true');
      span.focus();
      const range = document.createRange();
      range.selectNodeContents(span);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    });

    span.addEventListener('click', (event) => {
      if (span.getAttribute('contenteditable') === 'true') {
        event.stopPropagation();
      }
    });

    span.addEventListener('keydown', (event) => {
      if (span.getAttribute('contenteditable') !== 'true') return;
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault();
        span.removeAttribute('contenteditable');
        span.blur();
      }
    });

    span.addEventListener('blur', () => {
      span.removeAttribute('contenteditable');
      if (!span.textContent.trim()) {
        span.textContent = span.dataset.originalLabel;
      }
    });

    attachTwoSecondTooltip(el, () => span.dataset.originalLabel);
  });

  window.addEventListener('resize', () => {
    if (selectedEl) positionToolbar();
    hideOriginalTooltip();
  });
}
