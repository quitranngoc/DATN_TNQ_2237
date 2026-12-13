// ================= 4. CHỨC NĂNG TÁC NHÂN D) NHÂN VIÊN CANH TÁC =================
let VARIETIES = [];
let _plantCandidateState = { varietyId: null, varietyName: '', candidates: [], reason: '' };

function escGuideHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function populateVarietyCategorySelects() {
  const realCats = (Array.isArray(CATEGORIES) ? CATEGORIES : []).filter(c => String(c.id) !== 'all');
  const formSel = document.getElementById('varietyCategory');
  const varFilterSel = document.getElementById('varietyFilterCategory');
  const hbFilterSel = document.getElementById('handbookFilterCategory');

  if (formSel) {
    const prev = formSel.value;
    formSel.innerHTML = realCats.length > 0
      ? realCats.map(c => `<option value="${escGuideHtml(c.maDanhMuc || c.id)}">${escGuideHtml(c.name)}</option>`).join('')
      : `<option value="1">Danh mục mặc định</option>`;
    if (prev && Array.from(formSel.options).some(o => o.value === prev)) {
      formSel.value = prev;
    }
  }

  const filterOptionsHtml = `<option value="all">Tất cả danh mục</option>` +
    realCats.map(c => `<option value="${escGuideHtml(c.maDanhMuc || c.id)}">${escGuideHtml(c.name)}</option>`).join('');

  if (varFilterSel) {
    const prev = varFilterSel.value || 'all';
    varFilterSel.innerHTML = filterOptionsHtml;
    if (Array.from(varFilterSel.options).some(o => o.value === prev)) varFilterSel.value = prev;
  }

  if (hbFilterSel) {
    const prev = hbFilterSel.value || 'all';
    hbFilterSel.innerHTML = filterOptionsHtml;
    if (Array.from(hbFilterSel.options).some(o => o.value === prev)) hbFilterSel.value = prev;
  }
}

function autoResizeTextarea(el) {
  if (!el || el.tagName !== 'TEXTAREA') return;
  el.style.height = 'auto';
  const minH = Number(el.getAttribute('rows') || 1) * 20 + 18;
  el.style.height = Math.max(minH, el.scrollHeight + 2) + 'px';
}

function autoResizeAllTextareas(rootEl) {
  const scope = rootEl || document;
  requestAnimationFrame(() => {
    scope.querySelectorAll('textarea.auto-grow-textarea').forEach(el => autoResizeTextarea(el));
  });
}

function toggleVarietyGuideSection(forceOpen = null) {
  const body = document.getElementById('varietyGuideSectionBody');
  const lbl = document.getElementById('varietyGuideToggleLabel');
  if (!body) return;
  const shouldOpen = forceOpen === null ? body.classList.contains('hidden') : Boolean(forceOpen);
  if (shouldOpen) {
    body.classList.remove('hidden');
    if (lbl) lbl.innerHTML = `<span>Thu gọn</span> `;
    autoResizeAllTextareas(body);
  } else {
    body.classList.add('hidden');
    if (lbl) lbl.innerHTML = `<span>Mở rộng</span> `;
  }
}

function resetVarietyForm(hideCard = true) {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('varietyEditId', '');
  setVal('varietyPlantApiSource', '');
  setVal('varietyPlantApiId', '');
  setVal('varietyName', '');
  setVal('varietyEnglishName', '');
  setVal('varietyScientificName', '');
  setVal('varietyOrigin', '');
  setVal('varietyGrowingDays', '45');
  setVal('varietySeason', '');
  setVal('varietySoil', '');
  setVal('varietyTemp', '');
  setVal('varietyCharacteristics', '');
  setVal('varietyLifeCycle', '');
  setVal('varietySoilPh', '');
  setVal('varietySunlight', '');
  setVal('varietyWatering', '');
  setVal('varietyToxicityNote', '');
  setVal('varietyGuideTitle', '');
  setVal('varietyGuideDetail', '');
  setVal('varietyGuidePest', '');
  setVal('varietyImageUrl', '');
  const autoAiCb = document.getElementById('seedlingVisionAutoAiCheckbox');
  if (autoAiCb) autoAiCb.checked = true;
  finishVarietyAiProgress(false);
  toggleVarietyGuideSection(true);
  clearSeedlingVisionBox();

  const bannerEl = document.getElementById('varietyAiPrefillBanner');
  if (bannerEl) {
    bannerEl.textContent = '';
    bannerEl.classList.add('hidden');
  }
  _livePlantSuggestions = [];
  if (_varietySuggestTimer) {
    clearTimeout(_varietySuggestTimer);
    _varietySuggestTimer = null;
  }
  const sugEl = document.getElementById('varietyLiveSuggestions');
  if (sugEl) {
    sugEl.innerHTML = '';
    sugEl.classList.add('hidden');
  }

  const titleEl = document.getElementById('varietyFormTitle');
  if (titleEl) {
    titleEl.innerHTML = ` Thêm Cây Giống Mới (GiongCay)`;
  }
  const btnEl = document.getElementById('varietySubmitBtn');
  if (btnEl) {
    btnEl.disabled = false;
    btnEl.innerHTML = ` Lưu Cây Giống &amp; Cẩm Nang`;
  }
  const card = document.getElementById('varietyFormCard');
  if (hideCard) {
    card?.classList.add('hidden');
  } else if (card) {
    autoResizeAllTextareas(card);
  }
}

function openVarietyFormForCreate() {
  populateVarietyCategorySelects();
  resetVarietyForm(false);
  const card = document.getElementById('varietyFormCard');
  if (card) {
    card.classList.remove('hidden');
    autoResizeAllTextareas(card);
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  setTimeout(() => document.getElementById('varietyName')?.focus(), 120);
}

let _varietySuggestTimer = null;
let _varietySuggestSeq = 0;
let _livePlantSuggestions = [];

function _selectVarietyCategoryById(categoryId) {
  if (!categoryId) return '';
  const catEl = document.getElementById('varietyCategory');
  if (!catEl) return '';
  const targetVal = String(categoryId);
  if (Array.from(catEl.options).some(o => o.value === targetVal)) {
    catEl.value = targetVal;
    return catEl.options[catEl.selectedIndex]?.text || '';
  }
  return '';
}

async function applySuggestedPlantToForm(idx) {
  const s = _livePlantSuggestions[idx];
  if (!s) return;
  const nameEl = document.getElementById('varietyName');
  const enEl = document.getElementById('varietyEnglishName');
  const sciEl = document.getElementById('varietyScientificName');
  if (nameEl) nameEl.value = s.vietnameseName || '';
  if (enEl) enEl.value = s.englishName || '';
  if (sciEl) sciEl.value = s.scientificName || '';
  const catLabel = _selectVarietyCategoryById(s.categoryId);
  const sugEl = document.getElementById('varietyLiveSuggestions');
  if (sugEl) sugEl.classList.add('hidden');
  showToast(
    `Đã chọn: ${s.vietnameseName}${s.scientificName ? ' (' + s.scientificName + ')' : ''}${catLabel ? ' • Danh mục: ' + catLabel : ''}. Đang tự điền dữ liệu...`,
    'info'
  );
  await handleAiPrefillVarietyForm({
    englishName: s.englishName || null,
    scientificName: s.scientificName || null
  });
}

function onVarietyNameInputForSuggestions() {
  const val = (document.getElementById('varietyName')?.value || '').trim();
  const sugEl = document.getElementById('varietyLiveSuggestions');
  if (!sugEl) return;
  if (_varietySuggestTimer) {
    clearTimeout(_varietySuggestTimer);
    _varietySuggestTimer = null;
  }
  if (val.length < 2 || !isApiConnected) {
    _livePlantSuggestions = [];
    sugEl.innerHTML = '';
    sugEl.classList.add('hidden');
    return;
  }
  const seq = ++_varietySuggestSeq;
  sugEl.classList.remove('hidden');
  sugEl.innerHTML = `<span class="text-[10px] text-emerald-700"><i class="fa-solid fa-spinner fa-spin mr-1"></i>Đang gợi ý các giống cây Việt Nam khớp "${escGuideHtml(val)}"...</span>`;
  _varietySuggestTimer = setTimeout(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/guides/plant-api/suggest?q=${encodeURIComponent(val)}&limit=6`);
      if (seq !== _varietySuggestSeq) return;
      const data = await res.json().catch(() => ({}));
      const list = Array.isArray(data.suggestions) ? data.suggestions : [];
      _livePlantSuggestions = list;
      if (list.length === 0) {
        sugEl.innerHTML = '';
        sugEl.classList.add('hidden');
        return;
      }
      sugEl.classList.remove('hidden');
      sugEl.innerHTML = `
        <span class="text-[10px] font-bold text-emerald-700">Gợi ý giống cây (bấm chọn để tự điền &amp; xếp danh mục):</span>
        ${list.map((s, idx) => `
          <button type="button" onclick="applySuggestedPlantToForm(${idx})" class="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-600 text-emerald-900 hover:text-white border border-emerald-200 hover:border-emerald-600 text-[10px] font-semibold transition flex items-center gap-1">
            <span>${escGuideHtml(s.vietnameseName)}</span>
            ${s.scientificName ? `<span class="italic opacity-75">(${escGuideHtml(s.scientificName)})</span>` : ''}
            ${s.categoryName ? `<span class="px-1.5 py-0.2 rounded bg-white/80 text-emerald-800 text-[9px] font-bold">${escGuideHtml(s.categoryName)}</span>` : ''}
          </button>
        `).join('')}
      `;
    } catch (e) {
      if (seq !== _varietySuggestSeq) return;
      sugEl.innerHTML = '';
      sugEl.classList.add('hidden');
    }
  }, 420);
}

function _formatGuideStepsToEditableText(guideObj) {
  if (!guideObj) return '';
  if (Array.isArray(guideObj.steps) && guideObj.steps.length > 0) {
    const grouped = [];
    for (const s of guideObj.steps) {
      const t = (s.title || '').trim();
      const last = grouped[grouped.length - 1];
      if (last && last.title === t) {
        last.contents.push(s.content || '');
      } else {
        grouped.push({ title: t || `Bước ${s.stepOrder}`, contents: [s.content || ''] });
      }
    }
    return grouped.map(sec => {
      const body = sec.contents.some(c => String(c).includes('\n'))
        ? sec.contents.join('\n').trim()
        : sec.contents.join(' ').trim();
      return body.includes('\n') ? `${sec.title}:\n${body}` : `${sec.title}: ${body}`;
    }).join('\n\n');
  }
  return guideObj.guideDetail || '';
}

function _applyAiPreviewToVarietyForm(data) {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined && v !== null) el.value = v; };
  const specs = data.specs || {};
  const guide = data.guide || {};

  if (data.englishName) setVal('varietyEnglishName', data.englishName);
  if (data.scientificName) setVal('varietyScientificName', data.scientificName);
  if (data.plantApiSource || data.source) setVal('varietyPlantApiSource', data.plantApiSource || data.source);
  if (data.plantApiId || data.apiId) setVal('varietyPlantApiId', data.plantApiId || data.apiId);

  let assignedCatName = '';
  if (data.suggestedCategoryId) {
    assignedCatName = _selectVarietyCategoryById(data.suggestedCategoryId) || data.suggestedCategoryName || '';
  }

  if (specs.growingDays) setVal('varietyGrowingDays', specs.growingDays);
  if (specs.season) setVal('varietySeason', specs.season);
  if (specs.soilType) setVal('varietySoil', specs.soilType);
  if (specs.temperature) setVal('varietyTemp', specs.temperature);
  if (specs.characteristics) setVal('varietyCharacteristics', specs.characteristics);
  if (specs.lifeCycle) setVal('varietyLifeCycle', specs.lifeCycle);
  if (specs.soilPh) setVal('varietySoilPh', specs.soilPh);
  if (specs.sunlight) setVal('varietySunlight', specs.sunlight);
  if (specs.watering) setVal('varietyWatering', specs.watering);
  if (specs.toxicityNote) setVal('varietyToxicityNote', specs.toxicityNote);

  if (guide.title) setVal('varietyGuideTitle', guide.title);
  if (guide.detail) setVal('varietyGuideDetail', guide.detail);
  if (guide.pestManagement) setVal('varietyGuidePest', guide.pestManagement);
  toggleVarietyGuideSection(true);

  const bannerEl = document.getElementById('varietyAiPrefillBanner');
  if (bannerEl) {
    const srcLabel = data.sourceLabel || (data.plantApiSource || data.source || 'Nguồn VN').toUpperCase();
    bannerEl.innerHTML = `Đã điền từ <strong>${escGuideHtml(srcLabel)}</strong>${data.scientificName ? ' (' + escGuideHtml(data.scientificName) + ')' : ''}${assignedCatName ? ' • Danh mục: <strong>' + escGuideHtml(assignedCatName) + '</strong>' : ''} — Kiểm tra lại rồi bấm Lưu!`;
    bannerEl.classList.remove('hidden');
  }

  const card = document.getElementById('varietyFormCard');
  if (card) autoResizeAllTextareas(card);
}

let _seedlingVisionCandidates = [];

const _SEEDLING_EMPTY_THUMB_HTML = `
  <i class="fa-solid fa-camera text-2xl text-emerald-500"></i>
  <span class="text-xs font-bold text-emerald-900">Bấm chọn, kéo-thả hoặc Ctrl+V ảnh</span>
  <span class="text-xs text-slate-400">JPG, PNG, WEBP (tối đa 10MB)</span>
`;

function clearSeedlingVisionBox() {
  _seedlingVisionCandidates = [];
  const fileInput = document.getElementById('seedlingVisionFileInput');
  if (fileInput) fileInput.value = '';
  const urlInput = document.getElementById('varietyImageUrl');
  if (urlInput) urlInput.value = '';
  const thumbWrap = document.getElementById('seedlingVisionThumbWrap');
  if (thumbWrap) thumbWrap.innerHTML = _SEEDLING_EMPTY_THUMB_HTML;
  const clearBtn = document.getElementById('seedlingVisionClearBtn');
  if (clearBtn) clearBtn.classList.add('hidden');
  const resBox = document.getElementById('seedlingVisionResultBox');
  if (resBox) resBox.classList.add('hidden');
  const candBox = document.getElementById('seedlingVisionCandidates');
  if (candBox) {
    candBox.innerHTML = '';
    candBox.classList.add('hidden');
  }
  const hintEl = document.getElementById('seedlingVisionHint');
  if (hintEl) {
    hintEl.innerHTML = 'Ảnh này sẽ tự lưu làm <strong>ảnh đại diện cây giống</strong> (hiển thị khi chưa có ảnh đợt cây trồng).';
  }
}

// ================= THANH TIẾN TRÌNH AI FILL & ẢNH CÂY GIỐNG =================
let _varietyAiProgressTimer = null;
let _varietyAiProgressHideTimer = null;
let _varietyAiProgressVal = 0;

function _setVarietyAiProgressUI(percent, label) {
  const box = document.getElementById('varietyAiProgressBox');
  const bar = document.getElementById('varietyAiProgressBar');
  const pctEl = document.getElementById('varietyAiProgressPercent');
  const lblEl = document.getElementById('varietyAiProgressLabel');
  if (!box) return;
  box.classList.remove('hidden');
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  if (bar) bar.style.width = `${clamped}%`;
  if (pctEl) pctEl.textContent = `${clamped}%`;
  if (lblEl && label) lblEl.textContent = label;
}

function startVarietyAiProgress(mode = 'text') {
  if (_varietyAiProgressTimer) { clearInterval(_varietyAiProgressTimer); _varietyAiProgressTimer = null; }
  if (_varietyAiProgressHideTimer) { clearTimeout(_varietyAiProgressHideTimer); _varietyAiProgressHideTimer = null; }
  _varietyAiProgressVal = 10;

  const stages = mode === 'vision'
    ? [
        { at: 10, text: 'AI đang phân tích hình ảnh cây con...' },
        { at: 40, text: 'Đang tra cứu tài liệu nông học Việt Nam...' },
        { at: 72, text: 'Đang điền thông số sinh trưởng & cẩm nang chi tiết...' }
      ]
    : [
        { at: 10, text: 'AI đang tra cứu tài liệu khuyến nông Việt Nam...' },
        { at: 45, text: 'Đang tổng hợp thông số sinh trưởng cây giống...' },
        { at: 75, text: 'Đang biên soạn cẩm nang canh tác chi tiết...' }
      ];

  _setVarietyAiProgressUI(_varietyAiProgressVal, stages[0].text);
  _varietyAiProgressTimer = setInterval(() => {
    // Chỉ chạy tối đa đến 92% khi đang chờ API; chỉ hoàn tất 100% sau khi đã fill xong vào form
    if (_varietyAiProgressVal < 55) _varietyAiProgressVal += 5;
    else if (_varietyAiProgressVal < 80) _varietyAiProgressVal += 2.5;
    else if (_varietyAiProgressVal < 92) _varietyAiProgressVal += 1;

    let label = stages[0].text;
    for (const st of stages) {
      if (_varietyAiProgressVal >= st.at) label = st.text;
    }
    _setVarietyAiProgressUI(_varietyAiProgressVal, label);
  }, 420);
}

function finishVarietyAiProgress(success = true, doneMessage = '✓ Đã điền xong thông tin cây giống & cẩm nang!') {
  if (_varietyAiProgressTimer) { clearInterval(_varietyAiProgressTimer); _varietyAiProgressTimer = null; }
  if (_varietyAiProgressHideTimer) { clearTimeout(_varietyAiProgressHideTimer); _varietyAiProgressHideTimer = null; }
  const box = document.getElementById('varietyAiProgressBox');
  if (!box) return;
  if (!success) {
    box.classList.add('hidden');
    _varietyAiProgressVal = 0;
    return;
  }
  _varietyAiProgressVal = 100;
  _setVarietyAiProgressUI(100, doneMessage);
  _varietyAiProgressHideTimer = setTimeout(() => {
    box.classList.add('hidden');
    _varietyAiProgressVal = 0;
  }, 1600);
}

function setVarietySeedlingPreview(imageUrl) {
  const url = String(imageUrl || '').trim();
  const urlEl = document.getElementById('varietyImageUrl');
  const thumbWrap = document.getElementById('seedlingVisionThumbWrap');
  const clearBtn = document.getElementById('seedlingVisionClearBtn');
  if (urlEl) urlEl.value = url;
  if (thumbWrap) {
    if (url) {
      thumbWrap.innerHTML = `<img src="${escGuideHtml(url)}" alt="Ảnh cây giống" onerror="this.onerror=null;this.src='/static/images/hoanong-placeholder.svg'" class="w-full h-full object-cover">`;
    } else {
      thumbWrap.innerHTML = _SEEDLING_EMPTY_THUMB_HTML;
    }
  }
  if (clearBtn) clearBtn.classList.toggle('hidden', !url);
}

function handleSeedlingDrop(ev) {
  ev.preventDefault();
  const dz = document.getElementById('seedlingVisionDropzone');
  if (dz) dz.classList.remove('border-emerald-500', 'bg-emerald-50');
  const file = ev.dataTransfer?.files?.[0];
  if (file) handleSeedlingImageFile(file);
}

async function handleSeedlingImageFile(file) {
  if (!file) return;
  if (!file.type || !file.type.startsWith('image/')) {
    showToast('Vui lòng chọn đúng file ảnh (JPG, PNG, WEBP)!', 'error');
    return;
  }
  if (!isApiConnected) {
    showToast('Vui lòng kết nối Backend API để tải ảnh & nhận diện cây giống!', 'error');
    return;
  }

  const thumbWrap = document.getElementById('seedlingVisionThumbWrap');
  const clearBtn = document.getElementById('seedlingVisionClearBtn');
  const pickBtn = document.getElementById('seedlingVisionPickBtn');
  const resBox = document.getElementById('seedlingVisionResultBox');
  const resText = document.getElementById('seedlingVisionResultText');
  const candBox = document.getElementById('seedlingVisionCandidates');
  const hintEl = document.getElementById('seedlingVisionHint');
  const shouldRunAi = document.getElementById('seedlingVisionAutoAiCheckbox')?.checked !== false;

  // Hiển thị ảnh xem trước ngay lập tức
  const objUrl = URL.createObjectURL(file);
  if (thumbWrap) {
    thumbWrap.innerHTML = `<img src="${objUrl}" alt="Seedling preview" class="w-full h-full object-cover">`;
  }
  if (clearBtn) clearBtn.classList.remove('hidden');

  const prevBtnHtml = pickBtn ? pickBtn.innerHTML : '';
  let filledByVision = false;
  try {
    if (pickBtn) {
      pickBtn.disabled = true;
      pickBtn.innerHTML = shouldRunAi
        ? `<i class="fa-solid fa-spinner fa-spin"></i> Đang lưu ảnh &amp; AI nhận diện...`
        : `<i class="fa-solid fa-spinner fa-spin"></i> Đang tải ảnh cây giống...`;
    }

    // 1. Lưu ảnh vào uploads/varieties/ để làm ảnh đại diện cho cây giống (GiongCay.hinhAnh)
    const upFd = new FormData();
    upFd.append('file', file);
    const upRes = await fetch(`${API_BASE}/api/guides/upload-image`, {
      method: 'POST',
      body: upFd
    });
    const upData = await upRes.json().catch(() => ({}));
    if (upRes.ok && upData.url) {
      const urlEl = document.getElementById('varietyImageUrl');
      if (urlEl) urlEl.value = upData.url;
    }

    // Nếu người dùng tắt tự động AI (ví dụ chỉ muốn đổi ảnh cây giống khi sửa) -> dừng tại đây
    if (!shouldRunAi) {
      if (upRes.ok && upData.url) {
        if (hintEl) hintEl.textContent = 'Đã gán ảnh này làm ảnh đại diện cây giống. Bấm Lưu để áp dụng!';
        showToast('Đã cập nhật ảnh đại diện cây giống!', 'success');
      } else {
        showToast(upData.detail || 'Không thể tải ảnh cây giống lên!', 'error');
      }
      return;
    }

    // 2. Gọi AI Vision nhận diện & điền thông tin + cẩm nang
    startVarietyAiProgress('vision');
    if (hintEl) {
      hintEl.textContent = 'Đã gắn làm ảnh cây giống • Đang phân tích hình thái cây bằng AI và tra cứu tài liệu Việt Nam...';
    }

    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`${API_BASE}/api/guides/plant-api/identify-image`, {
      method: 'POST',
      body: fd
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Không thể nhận diện ảnh cây con!', 'error');
      return;
    }

    if (data.status === 'not_a_plant' || data.status === 'vision_error') {
      if (data.status === 'not_a_plant') {
        const urlEl = document.getElementById('varietyImageUrl');
        if (urlEl) urlEl.value = '';
      }
      if (resBox && resText) {
        resBox.classList.remove('hidden');
        resText.innerHTML = `<span class="text-rose-700 font-semibold">${escGuideHtml(data.message || 'Không nhận diện được cây trồng trong ảnh.')}</span>`;
      }
      if (candBox) candBox.classList.add('hidden');
      showToast(data.message || 'Không nhận diện được cây trồng trong ảnh!', 'error');
      return;
    }

    const ident = data.identification || {};
    _seedlingVisionCandidates = Array.isArray(ident.candidates) ? ident.candidates : [];

    // Điền tên, danh mục, tên tiếng Anh/khoa học từ kết quả Vision
    const nameEl = document.getElementById('varietyName');
    const enEl = document.getElementById('varietyEnglishName');
    const sciEl = document.getElementById('varietyScientificName');
    const catEl = document.getElementById('varietyCategory');
    if (ident.vietnameseName && nameEl) nameEl.value = ident.vietnameseName;
    if (ident.englishName && enEl) enEl.value = ident.englishName;
    if (ident.scientificName && sciEl) sciEl.value = ident.scientificName;
    if (ident.suggestedCategoryId && catEl && Array.from(catEl.options).some(o => o.value === String(ident.suggestedCategoryId))) {
      catEl.value = String(ident.suggestedCategoryId);
    }

    const confLabel = ident.confidence === 'cao'
      ? '<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">Độ tin cậy cao</span>'
      : ident.confidence === 'trung_binh'
        ? '<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Độ tin cậy trung bình</span>'
        : '<span class="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">Độ tin cậy thấp</span>';

    if (resBox && resText) {
      resBox.classList.remove('hidden');
      resText.innerHTML = `
        <div class="flex items-center flex-wrap gap-2">
          <strong class="text-emerald-900">AI nhận diện: ${escGuideHtml(ident.vietnameseName || '')}</strong>
          ${ident.scientificName ? `<span class="italic font-serif text-slate-600">(${escGuideHtml(ident.scientificName)})</span>` : ''}
          ${confLabel}
        </div>
        ${ident.reasoning ? `<p class="text-[11px] text-slate-600 mt-1">${escGuideHtml(ident.reasoning)}</p>` : ''}
      `;
    }

    if (data.status === 'identified_and_filled' && data.preview) {
      _applyAiPreviewToVarietyForm(data.preview);
      filledByVision = true;
      finishVarietyAiProgress(true, '✓ AI đã nhận diện & điền xong thông tin + cẩm nang!');
      if (candBox && _seedlingVisionCandidates.length > 1) {
        candBox.classList.remove('hidden');
        candBox.innerHTML = `<span class="text-[10px] font-bold text-slate-500 w-full">Gợi ý các giống/loài gần giống khác (bấm chọn để đổi &amp; tự xếp danh mục):</span>` +
          _seedlingVisionCandidates.map((c, idx) => `
            <button type="button" onclick="handlePickVisionCandidate(${idx})" class="px-2.5 py-1 rounded bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 text-[11px] font-semibold transition flex items-center gap-1">
              <span>${escGuideHtml(c.vietnameseName)}</span>
              ${c.scientificName ? `<span class="italic text-slate-400">(${escGuideHtml(c.scientificName)})</span>` : ''}
              ${c.categoryName ? `<span class="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">${escGuideHtml(c.categoryName)}</span>` : ''}
            </button>
          `).join('');
      } else if (candBox) {
        candBox.classList.add('hidden');
      }
      if (hintEl) hintEl.textContent = 'Đã tự động nhận diện, xếp danh mục & điền đầy đủ thông tin giống cây + cẩm nang. Hãy kiểm tra lại rồi bấm Lưu!';
      showToast(data.message || 'AI đã nhận diện ảnh & điền đầy đủ dữ liệu xem trước!', 'success');
    } else {
      // Cây con còn nhỏ / cần nhân viên bấm chọn 1 trong các loài gợi ý
      if (candBox && _seedlingVisionCandidates.length > 0) {
        candBox.classList.remove('hidden');
        candBox.innerHTML = `<span class="text-[11px] font-bold text-amber-800 w-full">Gợi ý các giống cây gần giống nhất — bấm chọn 1 giống để AI tự xếp danh mục &amp; điền toàn bộ dữ liệu:</span>` +
          _seedlingVisionCandidates.map((c, idx) => `
            <button type="button" onclick="handlePickVisionCandidate(${idx})" class="px-3 py-1.5 rounded bg-amber-50 hover:bg-emerald-600 text-amber-950 hover:text-white border border-amber-300 hover:border-emerald-600 text-xs font-bold transition text-left">
              <div class="flex items-center flex-wrap gap-1.5">
                <span>${escGuideHtml(c.vietnameseName)}</span>
                ${c.scientificName ? `<span class="font-normal italic opacity-80">(${escGuideHtml(c.scientificName)})</span>` : ''}
                ${c.categoryName ? `<span class="px-1.5 py-0.2 rounded bg-white/80 text-emerald-800 text-[10px] font-bold">${escGuideHtml(c.categoryName)}</span>` : ''}
              </div>
              ${c.reason ? `<div class="text-[10px] font-normal opacity-80 mt-0.5">${escGuideHtml(c.reason)}</div>` : ''}
            </button>
          `).join('');
      }
      if (hintEl) hintEl.textContent = 'Hãy bấm chọn đúng 1 giống dự đoán bên dưới để AI tự xếp danh mục & điền thông số + cẩm nang.';
      showToast(data.message || 'Hãy chọn đúng 1 loài dự đoán bên dưới!', 'info');
    }
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi nhận diện ảnh cây con!', 'error');
  } finally {
    if (!filledByVision) finishVarietyAiProgress(false);
    const fileInput = document.getElementById('seedlingVisionFileInput');
    if (fileInput) fileInput.value = '';
    if (pickBtn) {
      pickBtn.disabled = false;
      pickBtn.innerHTML = prevBtnHtml || `<i class="fa-solid fa-cloud-arrow-up"></i> Chọn ảnh cây giống`;
    }
  }
}

async function handlePickVisionCandidate(idx) {
  const c = _seedlingVisionCandidates[idx];
  if (!c) return;
  const nameEl = document.getElementById('varietyName');
  const enEl = document.getElementById('varietyEnglishName');
  const sciEl = document.getElementById('varietyScientificName');
  const catEl = document.getElementById('varietyCategory');
  if (nameEl) nameEl.value = c.vietnameseName || '';
  if (enEl) enEl.value = c.englishName || '';
  if (sciEl) sciEl.value = c.scientificName || '';
  if (c.categoryId && catEl && Array.from(catEl.options).some(o => o.value === String(c.categoryId))) {
    catEl.value = String(c.categoryId);
  }
  await handleAiPrefillVarietyForm({
    englishName: c.englishName || null,
    scientificName: c.scientificName || null
  });
}

// Hỗ trợ dán trực tiếp ảnh (Ctrl+V) khi đang mở Form Thêm / Sửa Cây Giống
document.addEventListener('paste', (ev) => {
  const formCard = document.getElementById('varietyFormCard');
  if (!formCard || formCard.classList.contains('hidden')) return;
  const items = ev.clipboardData?.items;
  if (!items) return;
  for (const it of items) {
    if (it.type && it.type.startsWith('image/')) {
      const f = it.getAsFile();
      if (f) {
        ev.preventDefault();
        handleSeedlingImageFile(f);
        break;
      }
    }
  }
});

async function handleAiPrefillVarietyForm(overrideChoice = null) {
  if (!isApiConnected) {
    showToast('Vui lòng kết nối Backend API để dùng AI điền dữ liệu trước!', 'error');
    return;
  }
  const name = (document.getElementById('varietyName')?.value || '').trim();
  const englishName = (overrideChoice?.englishName ?? (document.getElementById('varietyEnglishName')?.value || '')).trim() || null;
  const scientificName = (overrideChoice?.scientificName ?? (document.getElementById('varietyScientificName')?.value || '')).trim() || null;
  if (!name && !englishName && !scientificName) {
    showToast('Vui lòng nhập tên cây giống hoặc tải ảnh cây con trước!', 'error');
    return;
  }

  const btn = document.getElementById('varietyAiPrefillBtn');
  const prevHtml = btn ? btn.innerHTML : '';
  let filledSuccess = false;
  try {
    startVarietyAiProgress('text');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> AI đang tra cứu &amp; điền dữ liệu...`;
    }
    const payload = {
      name: name || englishName || scientificName,
      englishName,
      scientificName
    };
    if (overrideChoice?.apiId && overrideChoice?.source && overrideChoice.source !== 'preset') {
      payload.selectedApiId = String(overrideChoice.apiId);
      payload.selectedSource = String(overrideChoice.source);
    }
    const res = await fetch(`${API_BASE}/api/guides/plant-api/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Không thể gọi AI điền dữ liệu trước!', 'error');
      return;
    }
    if (data.status === 'ambiguous' || data.status === 'needs_manual') {
      openPlantCandidateModal(
        0,
        name || englishName || scientificName,
        data.candidates || [],
        data.message || '',
        'preview'
      );
      return;
    }
    _applyAiPreviewToVarietyForm(data);
    filledSuccess = true;
    finishVarietyAiProgress(true, '✓ AI đã điền xong thông tin cây giống & cẩm nang!');
    closePlantCandidateModal();
    showToast(data.message || 'AI đã điền sẵn thông tin cây giống & cẩm nang. Hãy kiểm tra rồi bấm Lưu!', 'success');
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi gọi AI điền dữ liệu trước!', 'error');
  } finally {
    if (!filledSuccess) finishVarietyAiProgress(false);
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = prevHtml || ` AI Điền Thông Tin &amp; Cẩm Nang Trước`;
    }
  }
}

function loadVarietyIntoForm(varietyId) {
  const v = VARIETIES.find(item => Number(item.id) === Number(varietyId));
  if (!v) return;
  populateVarietyCategorySelects();
  const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
  setVal('varietyEditId', v.id);
  setVal('varietyPlantApiSource', v.plantApiSource || '');
  setVal('varietyPlantApiId', v.plantApiId || '');
  setVal('varietyName', v.name || '');
  setVal('varietyEnglishName', v.englishName || '');
  setVal('varietyScientificName', v.scientificName || '');
  setVal('varietyCategory', String(v.categoryId || '1'));
  setVal('varietyOrigin', v.origin || '');
  setVal('varietyGrowingDays', v.growingDays || 45);
  setVal('varietySeason', v.season || '');
  setVal('varietySoil', v.soilType || '');
  setVal('varietyTemp', v.temperature || '');
  setVal('varietyCharacteristics', v.characteristics || v.description || '');
  setVal('varietyLifeCycle', v.lifeCycle || '');
  setVal('varietySoilPh', v.soilPh || '');
  setVal('varietySunlight', v.sunlight || '');
  setVal('varietyWatering', v.watering || '');
  setVal('varietyToxicityNote', v.toxicityNote || '');
  clearSeedlingVisionBox();
  setVarietySeedlingPreview(v.varietyImage || '');
  const autoAiCb = document.getElementById('seedlingVisionAutoAiCheckbox');
  if (autoAiCb) autoAiCb.checked = false;
  finishVarietyAiProgress(false);

  const linkedGuide = v.guideId
    ? GUIDES.find(g => Number(g.id) === Number(v.guideId))
    : GUIDES.find(g => Number(g.productId) === Number(v.id));
  setVal('varietyGuideTitle', linkedGuide?.title || '');
  setVal('varietyGuideDetail', _formatGuideStepsToEditableText(linkedGuide));
  setVal('varietyGuidePest', linkedGuide?.pestManagement || '');
  toggleVarietyGuideSection(Boolean(linkedGuide?.title || linkedGuide?.guideDetail));

  const bannerEl = document.getElementById('varietyAiPrefillBanner');
  if (bannerEl) {
    if (v.plantSyncStatus === 'DaDongBo') {
      bannerEl.innerHTML = `Đã đồng bộ (${escGuideHtml((v.plantApiSource || 'PlantAPI').toUpperCase())}${v.plantApiId ? ' #' + escGuideHtml(v.plantApiId) : ''})`;
      bannerEl.classList.remove('hidden');
    } else {
      bannerEl.classList.add('hidden');
    }
  }
  const sugEl = document.getElementById('varietyLiveSuggestions');
  if (sugEl) sugEl.classList.add('hidden');

  const titleEl = document.getElementById('varietyFormTitle');
  if (titleEl) {
    titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square text-amber-600"></i> Đang Cập Nhật Cây Giống #${v.id} (${escGuideHtml(v.name)})`;
  }
  const btnEl = document.getElementById('varietySubmitBtn');
  if (btnEl) {
    btnEl.disabled = false;
    btnEl.innerHTML = ` Cập Nhật Cây Giống &amp; Cẩm Nang #${v.id}`;
  }
  const card = document.getElementById('varietyFormCard');
  if (card) {
    card.classList.remove('hidden');
    autoResizeAllTextareas(card);
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function renderGuidePlants() {
  const listEl = document.getElementById('guidePlantsList');
  if (!listEl) return;

  const sourceList = (Array.isArray(VARIETIES) && VARIETIES.length > 0)
    ? VARIETIES
    : GUIDES.map(g => ({
        id: g.productId || g.id,
        categoryId: g.category,
        categoryName: g.scientificName || 'Giống cây trồng',
        name: g.plantName,
        origin: g.scientificName || '',
        characteristics: '',
        growingDays: null,
        season: g.growingPeriod || '',
        soilType: g.soilType || '',
        temperature: g.climate || '',
        description: g.guideSummary || '',
        guideId: g.id,
        batchCount: 0
      }));

  const q = (document.getElementById('varietySearchInput')?.value || '').trim().toLowerCase();
  const catFilter = document.getElementById('varietyFilterCategory')?.value || 'all';

  const filtered = sourceList.filter(v => {
    const okCat = catFilter === 'all' || String(v.categoryId) === String(catFilter);
    const hay = `${v.id} ${v.name || ''} ${v.origin || ''} ${v.categoryName || ''} ${v.characteristics || ''} ${v.description || ''} ${v.season || ''} ${v.soilType || ''}`.toLowerCase();
    const okSearch = !q || hay.includes(q);
    return okCat && okSearch;
  });

  const badgeEl = document.getElementById('varietyCountBadge');
  if (badgeEl) {
    badgeEl.textContent = `(${filtered.length}/${sourceList.length} cây giống)`;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="p-8 text-center rounded-md bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
        Không tìm thấy cây giống nào khớp từ khóa hoặc danh mục đang chọn.
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(v => {
    const linkedGuide = v.guideId
      ? GUIDES.find(g => Number(g.id) === Number(v.guideId))
      : GUIDES.find(g => Number(g.productId) === Number(v.id));
    const targetGuideId = linkedGuide ? linkedGuide.id : v.guideId;

    const hasExtraSpecs = Boolean(v.lifeCycle || v.sunlight || v.watering || v.soilPh || v.toxicityNote);

    const thumbUrl = v.image || '/static/images/hoanong-placeholder.svg';

    return `
      <div class="p-4 rounded-md bg-white border border-slate-200 hover:border-emerald-300 shadow-sm space-y-2.5 transition">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="flex items-start gap-3 min-w-0">
            <img src="${escGuideHtml(thumbUrl)}" alt="${escGuideHtml(v.name)}" onerror="this.onerror=null;this.src='/static/images/hoanong-placeholder.svg'" class="w-12 h-12 rounded object-cover border border-slate-200 bg-slate-50 shrink-0">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-bold">#GC-${String(v.id).padStart(2, '0')}</span>
                <h5 class="font-heading font-bold text-sm text-slate-900">${escGuideHtml(v.name)}</h5>
                <span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">${escGuideHtml(v.categoryName)}</span>
              </div>
              <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 text-[11px] text-slate-500">
                ${v.scientificName ? `<span class="italic font-serif text-slate-600 font-semibold">${escGuideHtml(v.scientificName)}${v.englishName ? ` (${escGuideHtml(v.englishName)})` : ''}</span>` : (v.englishName ? `<span class="text-slate-600 font-medium">${escGuideHtml(v.englishName)}</span>` : '')}
                ${v.origin ? `<span>Xuất xứ: ${escGuideHtml(v.origin)}</span>` : ''}
              </div>
            </div>
          </div>
          <span class="px-2.5 py-1 rounded text-[11px] font-bold ${v.batchCount > 0 ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'bg-slate-100 text-slate-500 border border-slate-200'}">
            ${v.batchCount > 0 ? `${v.batchCount} cây trồng` : 'Chưa có đợt trồng'}
          </span>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600 bg-emerald-50/40 border border-emerald-100 p-3 rounded">
          <div><strong class="text-slate-800">Sinh trưởng:</strong> ${v.growingDays ? `${v.growingDays} ngày` : '—'}</div>
          <div><strong class="text-slate-800">Mùa vụ:</strong> ${escGuideHtml(v.season || 'Quanh năm')}</div>
          <div><strong class="text-slate-800">Loại đất:</strong> ${escGuideHtml(v.soilType || '—')}</div>
          <div><strong class="text-slate-800">Nhiệt độ:</strong> ${escGuideHtml(v.temperature || '—')}</div>
          ${hasExtraSpecs ? `
            <div><strong class="text-slate-800">Chu kỳ:</strong> ${escGuideHtml(v.lifeCycle || '—')}</div>
            <div><strong class="text-slate-800">Ánh sáng:</strong> ${escGuideHtml(v.sunlight || '—')}</div>
            <div><strong class="text-slate-800">Nước tưới:</strong> ${escGuideHtml(v.watering || '—')}</div>
            <div><strong class="text-slate-800">pH đất:</strong> ${escGuideHtml(v.soilPh || '—')}</div>
          ` : ''}
        </div>

        ${v.characteristics ? `<p class="text-xs text-slate-700"><strong class="text-slate-800">Đặc điểm:</strong> ${escGuideHtml(v.characteristics)}</p>` : ''}
        ${linkedGuide ? `<p class="text-[11px] text-slate-700 bg-emerald-50/40 border border-emerald-100 px-3 py-1.5 rounded flex items-center gap-1.5"><strong class="text-emerald-800">Cẩm nang:</strong> <span class="truncate">${escGuideHtml(linkedGuide.title || '')}</span></p>` : ''}

        <div class="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-100">
          ${targetGuideId ? `
            <button type="button" onclick="openGuideDetailModal(${targetGuideId})" class="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded text-xs font-bold transition">
              <i class="fa-solid fa-eye mr-1"></i> Xem chi tiết
            </button>
          ` : ''}
          <button type="button" onclick="loadVarietyIntoForm(${v.id})" class="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-xs font-bold transition">
            <i class="fa-solid fa-pen-to-square mr-1"></i> Sửa giống &amp; cẩm nang
          </button>
          <button type="button" onclick="handleDeleteVariety(${v.id})" class="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-xs font-bold transition">
            <i class="fa-solid fa-trash-can mr-1"></i> Xóa
          </button>
        </div>
      </div>
    `;
  }).join('');
}

async function handleSaveVariety() {
  const getVal = id => (document.getElementById(id)?.value || '').trim();
  const editId = getVal('varietyEditId');
  const name = getVal('varietyName');
  const englishName = getVal('varietyEnglishName') || null;
  const scientificName = getVal('varietyScientificName') || null;
  const plantApiSource = getVal('varietyPlantApiSource') || null;
  const plantApiId = getVal('varietyPlantApiId') || null;
  const categoryId = parseInt(getVal('varietyCategory') || '0', 10);
  const origin = getVal('varietyOrigin') || 'Nông trại Hoa Nông';
  const growingDaysRaw = parseInt(getVal('varietyGrowingDays') || '45', 10);
  const growingDays = Number.isFinite(growingDaysRaw) && growingDaysRaw > 0 ? growingDaysRaw : 45;
  const season = getVal('varietySeason') || 'Quanh năm';
  const soilType = getVal('varietySoil') || 'Đất tơi xốp, giàu mùn';
  const temperature = getVal('varietyTemp') || '20°C - 30°C';
  const characteristics = getVal('varietyCharacteristics');
  const description = characteristics;
  const image = getVal('varietyImageUrl');
  const lifeCycle = getVal('varietyLifeCycle') || null;
  const soilPh = getVal('varietySoilPh') || null;
  const sunlight = getVal('varietySunlight') || null;
  const watering = getVal('varietyWatering') || null;
  const toxicityNote = getVal('varietyToxicityNote') || null;
  const guideTitle = getVal('varietyGuideTitle') || null;
  const guideSummary = characteristics ? characteristics.slice(0, 220) : null;
  const guideDetail = getVal('varietyGuideDetail') || null;
  const guidePestManagement = getVal('varietyGuidePest') || null;

  if (name.length < 2) {
    showToast('Vui lòng nhập tên cây giống (tối thiểu 2 ký tự)!', 'error');
    return;
  }
  if (!categoryId || categoryId <= 0) {
    showToast('Vui lòng chọn danh mục cây giống hợp lệ!', 'error');
    return;
  }

  const payload = {
    categoryId,
    name,
    englishName,
    scientificName,
    origin,
    growingDays,
    season,
    soilType,
    temperature,
    characteristics,
    description,
    image,
    lifeCycle,
    sunlight,
    watering,
    soilPh,
    toxicityNote,
    plantApiSource,
    plantApiId,
    guideTitle,
    guideSummary,
    guideDetail,
    guidePestManagement
  };
  if (!editId) {
    payload.autoSyncPlant = false;
  }

  const staffName = currentUser?.fullName || 'Kỹ sư Trần Thị Bích';
  const submitBtn = document.getElementById('varietySubmitBtn');
  const prevBtnHtml = submitBtn ? submitBtn.innerHTML : '';

  if (isApiConnected) {
    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Đang lưu cây giống &amp; cẩm nang...`;
      }
      const url = editId
        ? `${API_BASE}/api/guides/varieties/${editId}?staff_name=${encodeURIComponent(staffName)}`
        : `${API_BASE}/api/guides/varieties?staff_name=${encodeURIComponent(staffName)}`;
      const method = editId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể lưu thông tin cây giống!', 'error');
        return;
      }
      resetVarietyForm();
      await Promise.all([syncActorsDataFromApi(), loadProductsFromApi()]);
      showToast(data.message || (editId ? 'Đã cập nhật cây giống & cẩm nang thành công!' : 'Đã lưu cây giống & cẩm nang mới thành công!'), 'success');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi lưu cây giống!', 'error');
      return;
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = prevBtnHtml || ` Lưu Cây Giống &amp; Cẩm Nang`;
      }
    }
  }

  showToast('Vui lòng kết nối Backend API để lưu cây giống vào MySQL!', 'error');
}

async function handleAutoSyncVariety(varietyId, force = false) {
  if (!isApiConnected) {
    showToast('Vui lòng kết nối Backend API để đồng bộ Plant API!', 'error');
    return;
  }
  const v = VARIETIES.find(item => Number(item.id) === Number(varietyId));
  const btn = document.getElementById(`autoSyncBtn_${varietyId}`);
  const prevHtml = btn ? btn.innerHTML : '';
  try {
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Đang tra cứu &amp; biên dịch AI...`;
    }
    const res = await fetch(`${API_BASE}/api/guides/varieties/${varietyId}/auto-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        force: Boolean(force),
        selectedEnglishName: v?.englishName || null,
        selectedScientificName: v?.scientificName || null
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Lỗi khi đồng bộ Plant API!', 'error');
      return;
    }
    await Promise.all([syncActorsDataFromApi(), loadProductsFromApi()]);

    if (data.status === 'ambiguous' || data.status === 'needs_manual') {
      openPlantCandidateModal(
        varietyId,
        v?.name || `#${varietyId}`,
        data.candidates || [],
        data.message || ''
      );
      return;
    }
    if (data.status === 'cached') {
      showToast(data.message || 'Giống cây đã được đồng bộ trước đó (dùng bộ nhớ đệm).', 'info');
      return;
    }
    showToast(data.message || 'Đã đồng bộ thông số sinh trưởng & cẩm nang 4 phần thành công!', 'success');
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi đồng bộ Plant API!', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = prevHtml;
    }
  }
}

async function handleBatchSyncPlantVarieties() {
  if (!isApiConnected) {
    showToast('Vui lòng kết nối Backend API để quét đồng bộ!', 'error');
    return;
  }
  const btn = document.getElementById('batchSyncPlantBtn');
  const prevHtml = btn ? btn.innerHTML : '';
  try {
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Đang quét &amp; đồng bộ...`;
    }
    const res = await fetch(`${API_BASE}/api/guides/varieties/batch-sync?maxItems=5`, {
      method: 'POST'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Lỗi khi quét đồng bộ hàng loạt!', 'error');
      return;
    }
    await Promise.all([syncActorsDataFromApi(), loadProductsFromApi()]);
    showToast(
      `Quét hoàn tất: ${data.synced || 0} đã đồng bộ, ${data.needsManual || 0} cần chọn loài thủ công (tổng xử lý ${data.processed || 0}).`,
      (data.synced || 0) > 0 ? 'success' : 'info'
    );
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi quét đồng bộ hàng loạt!', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = prevHtml;
    }
  }
}

function openPlantCandidateModal(varietyId, varietyName, candidates = [], reason = '', mode = 'sync') {
  _plantCandidateState = {
    varietyId: Number(varietyId || 0),
    varietyName: varietyName || `#${varietyId}`,
    candidates: Array.isArray(candidates) ? candidates : [],
    reason: reason || '',
    mode: mode || 'sync'
  };
  const titleEl = document.getElementById('plantCandidateModalTitle');
  const reasonEl = document.getElementById('plantCandidateReasonText');
  const searchEl = document.getElementById('plantCandidateSearchInput');
  const loadingEl = document.getElementById('plantCandidateLoadingBox');

  if (titleEl) titleEl.textContent = `Xác nhận loài cho: ${_plantCandidateState.varietyName}`;
  if (reasonEl) {
    reasonEl.textContent = _plantCandidateState.reason || 'Hãy chọn đúng 1 loài bên dưới hoặc nhập tên tiếng Anh / tên khoa học để tìm trên Perenual / GBIF.';
  }
  if (searchEl) searchEl.value = '';
  if (loadingEl) loadingEl.classList.add('hidden');

  // Gợi ý mở rộng các giống cây VN khớp với tên giống (không giới hạn 50 loài)
  const presetBar = document.getElementById('plantCandidatePresetBar');
  const chipsEl = document.getElementById('plantCandidatePresetChips');
  if (presetBar && chipsEl) {
    presetBar.classList.add('hidden');
    chipsEl.innerHTML = '';
    if (varietyName && varietyName.trim().length >= 2 && isApiConnected) {
      fetch(`${API_BASE}/api/guides/plant-api/suggest?q=${encodeURIComponent(varietyName.trim())}&limit=6`)
        .then(r => r.json().catch(() => ({})))
        .then(d => {
          const list = Array.isArray(d.suggestions) ? d.suggestions : [];
          if (list.length === 0) return;
          presetBar.classList.remove('hidden');
          chipsEl.innerHTML = list.map(p => {
            const vn = p.vietnameseName || '';
            const en = p.englishName || '';
            const sci = p.scientificName || '';
            return `
              <button type="button" onclick="confirmPlantCandidate({ englishName: '${escGuideHtml(en).replace(/'/g, "\\'")}', scientificName: '${escGuideHtml(sci).replace(/'/g, "\\'")}', source: 'ai_suggest' })" class="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold transition">
                ${escGuideHtml(vn)} ${sci ? `<span class="italic text-emerald-600">(${escGuideHtml(sci)})</span>` : ''}${p.categoryName ? ` • <span class="text-[10px] font-bold">${escGuideHtml(p.categoryName)}</span>` : ''}
              </button>
            `;
          }).join('');
        })
        .catch(() => {});
    }
  }

  renderPlantCandidateCards();
  document.getElementById('plantCandidateModalBackdrop')?.classList.remove('hidden');
}

function closePlantCandidateModal() {
  document.getElementById('plantCandidateModalBackdrop')?.classList.add('hidden');
}

function renderPlantCandidateCards() {
  const listEl = document.getElementById('plantCandidateList');
  if (!listEl) return;
  const list = _plantCandidateState.candidates || [];
  if (list.length === 0) {
    listEl.innerHTML = `
      <div class="sm:col-span-2 p-6 text-center rounded-md bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
        <i class="fa-solid fa-magnifying-glass text-lg text-slate-300 mb-1.5 block"></i>
        Chưa có ứng viên nào. Hãy bấm 1 gợi ý nhanh ở trên hoặc nhập tên tiếng Anh / tên khoa học (VD: <strong>Tomato</strong>, <strong>Cucumis sativus</strong>) rồi bấm <strong>Tìm loài</strong>.
      </div>
    `;
    return;
  }

  listEl.innerHTML = list.map((c, idx) => {
    const srcBadge = c.source === 'perenual'
      ? `Perenual #${c.apiId || ''}`
      : c.source === 'trefle'
        ? `Trefle #${c.apiId || ''}`
        : `GBIF #${c.apiId || ''}`;
    const thumb = c.thumbnail || c.imageUrl || '';
    return `
      <div class="p-3 rounded-md bg-white border border-slate-200 hover:border-indigo-400 shadow-2xs flex flex-col justify-between gap-2.5 transition">
        <div class="flex items-start gap-3">
          ${thumb ? `
            <img src="${escGuideHtml(thumb)}" alt="${escGuideHtml(c.commonName || c.scientificName)}" class="w-14 h-14 rounded object-cover border border-slate-200 shrink-0" onerror="this.style.display='none'">
          ` : `
            <div class="w-14 h-14 rounded bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center text-xl shrink-0">
              <i class="fa-solid fa-seedling"></i>
            </div>
          `}
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold border border-indigo-100">${escGuideHtml(srcBadge)}</span>
              ${c.family ? `<span class="text-[10px] text-slate-400 truncate">${escGuideHtml(c.family)}</span>` : ''}
            </div>
            <p class="font-bold text-xs text-slate-900 mt-1 line-clamp-1">${escGuideHtml(c.commonName || c.scientificName || 'Loài thực vật')}</p>
            <p class="text-[11px] italic font-serif text-emerald-700 line-clamp-1">${escGuideHtml(c.scientificName || '')}</p>
          </div>
        </div>
        <button type="button" onclick="confirmPlantCandidateByIndex(${idx})" class="w-full py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition flex items-center justify-center gap-1.5">
          Chọn loài này &amp; Đồng bộ ngay
        </button>
      </div>
    `;
  }).join('');
}

async function searchPlantSpeciesManual() {
  const inputEl = document.getElementById('plantCandidateSearchInput');
  const btn = document.getElementById('plantCandidateSearchBtn');
  const q = (inputEl?.value || '').trim();
  if (q.length < 2) {
    showToast('Vui lòng nhập ít nhất 2 ký tự (tên tiếng Anh hoặc tên khoa học)!', 'error');
    return;
  }
  const prevHtml = btn ? btn.innerHTML : '';
  try {
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Đang tìm...`;
    }
    const res = await fetch(`${API_BASE}/api/guides/plant-api/search?q=${encodeURIComponent(q)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Không thể tra cứu loài cây!', 'error');
      return;
    }
    _plantCandidateState.candidates = Array.isArray(data.candidates) ? data.candidates : [];
    renderPlantCandidateCards();
    if (_plantCandidateState.candidates.length === 0) {
      showToast(`Không tìm thấy loài nào cho từ khóa "${q}". Thử dùng tên khoa học Latinh nhé!`, 'info');
    }
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi tìm kiếm loài!', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = prevHtml;
    }
  }
}

function confirmPlantCandidateByIndex(idx) {
  const c = (_plantCandidateState.candidates || [])[idx];
  if (!c) return;
  confirmPlantCandidate({
    apiId: c.apiId,
    source: c.source,
    englishName: c.commonName,
    scientificName: c.scientificName
  });
}

async function confirmPlantCandidate(choice) {
  if (_plantCandidateState.mode === 'preview') {
    const loadingEl = document.getElementById('plantCandidateLoadingBox');
    const loadingText = document.getElementById('plantCandidateLoadingText');
    try {
      if (loadingEl) loadingEl.classList.remove('hidden');
      if (loadingText) {
        loadingText.textContent = `Đang lấy bản nháp cho ${choice.scientificName || choice.englishName} qua Gemini AI (chưa lưu vào DB)...`;
      }
      await handleAiPrefillVarietyForm(choice);
    } finally {
      if (loadingEl) loadingEl.classList.add('hidden');
    }
    return;
  }

  const varietyId = _plantCandidateState.varietyId;
  if (!varietyId) return;
  const loadingEl = document.getElementById('plantCandidateLoadingBox');
  const loadingText = document.getElementById('plantCandidateLoadingText');
  try {
    if (loadingEl) loadingEl.classList.remove('hidden');
    if (loadingText) {
      loadingText.textContent = `Đang lấy thông số cho ${choice.scientificName || choice.englishName} và biên dịch cẩm nang 4 phần qua Gemini AI...`;
    }
    const payload = {
      force: true,
      selectedEnglishName: choice.englishName || null,
      selectedScientificName: choice.scientificName || null
    };
    if (choice.apiId && choice.source && choice.source !== 'preset') {
      payload.selectedApiId = String(choice.apiId);
      payload.selectedSource = String(choice.source);
    }
    const res = await fetch(`${API_BASE}/api/guides/varieties/${varietyId}/auto-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Không thể đồng bộ loài đã chọn!', 'error');
      return;
    }
    await Promise.all([syncActorsDataFromApi(), loadProductsFromApi()]);
    if (data.status === 'ambiguous' || data.status === 'needs_manual') {
      _plantCandidateState.candidates = data.candidates || [];
      _plantCandidateState.reason = data.message || '';
      const reasonEl = document.getElementById('plantCandidateReasonText');
      if (reasonEl) reasonEl.textContent = _plantCandidateState.reason;
      renderPlantCandidateCards();
      showToast(data.message || 'Vui lòng chọn cụ thể 1 ứng viên bên dưới!', 'info');
      return;
    }
    closePlantCandidateModal();
    showToast(data.message || 'Đã xác nhận loài & tạo thông số sinh trưởng + cẩm nang 4 phần!', 'success');
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi xác nhận loài!', 'error');
  } finally {
    if (loadingEl) loadingEl.classList.add('hidden');
  }
}

let _deleteConfirmResolver = null;

function showDeleteConfirmModal({
  title = 'Bạn có chắc chắn muốn xóa?',
  targetLabel = '',
  targetMeta = '',
  warnings = [],
  confirmText = 'Xác nhận xóa'
}) {
  return new Promise(resolve => {
    if (_deleteConfirmResolver) {
      _deleteConfirmResolver(false);
      _deleteConfirmResolver = null;
    }
    _deleteConfirmResolver = resolve;

    const titleEl = document.getElementById('deleteConfirmTitle');
    const labelEl = document.getElementById('deleteConfirmTargetLabel');
    const metaEl = document.getElementById('deleteConfirmTargetMeta');
    const warnBox = document.getElementById('deleteConfirmWarningBox');
    const warnList = document.getElementById('deleteConfirmWarningsList');
    const okTextEl = document.getElementById('deleteConfirmOkText');
    const backdrop = document.getElementById('deleteConfirmModalBackdrop');

    if (titleEl) titleEl.textContent = title;
    if (labelEl) labelEl.textContent = targetLabel;
    if (metaEl) {
      metaEl.textContent = targetMeta;
      metaEl.classList.toggle('hidden', !targetMeta);
    }
    if (okTextEl) okTextEl.textContent = confirmText;

    const items = Array.isArray(warnings) && warnings.length > 0
      ? warnings
      : ['Hành động này không thể hoàn tác sau khi xóa khỏi cơ sở dữ liệu.'];

    if (warnList) {
      warnList.innerHTML = items.map(msg => `<li>${escGuideHtml(msg)}</li>`).join('');
    }
    if (warnBox) warnBox.classList.remove('hidden');

    if (backdrop) {
      backdrop.classList.remove('hidden');
    }
  });
}

function resolveDeleteConfirmModal(confirmed) {
  const backdrop = document.getElementById('deleteConfirmModalBackdrop');
  if (backdrop) backdrop.classList.add('hidden');
  if (_deleteConfirmResolver) {
    const fn = _deleteConfirmResolver;
    _deleteConfirmResolver = null;
    fn(Boolean(confirmed));
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && _deleteConfirmResolver) {
    resolveDeleteConfirmModal(false);
  }
});

async function handleDeleteVariety(varietyId) {
  const v = VARIETIES.find(item => Number(item.id) === Number(varietyId));
  const label = v ? `${v.name} (#GC-${String(v.id).padStart(2, '0')})` : `#${varietyId}`;
  const meta = v ? `Danh mục: ${v.categoryName || '—'} • Xuất xứ: ${v.origin || 'Nông trại Hoa Nông'}` : '';
  const warnings = [
    'Thao tác này sẽ xóa vĩnh viễn hồ sơ cây giống và cẩm nang canh tác liên quan khỏi MySQL, không thể hoàn tác.'
  ];
  if (v && Number(v.batchCount) > 0) {
    warnings.unshift(`Cảnh báo: Cây giống này hiện đang có ${v.batchCount} cây trồng (GiongTrong) liên kết — hệ thống sẽ chặn xóa cho đến khi bạn xóa hết cây trồng liên quan trước.`);
  } else {
    warnings.push('Nếu giống này đang được tham chiếu bởi cây trồng ở bảng GiongTrong, hệ thống sẽ tự động ngăn xóa để đảm bảo toàn vẹn dữ liệu.');
  }

  const confirmed = await showDeleteConfirmModal({
    title: 'Xác nhận xóa cây giống?',
    targetLabel: label,
    targetMeta: meta,
    warnings,
    confirmText: 'Xóa cây giống'
  });
  if (!confirmed) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/guides/varieties/${varietyId}`, {
        method: 'DELETE'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể xóa cây giống này!', 'error');
        return;
      }
      if (String(document.getElementById('varietyEditId')?.value || '') === String(varietyId)) {
        resetVarietyForm();
      }
      await Promise.all([syncActorsDataFromApi(), loadProductsFromApi()]);
      showToast(data.message || `Đã xóa cây giống ${label}!`, 'success');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi xóa cây giống!', 'error');
      return;
    }
  }

  showToast('Vui lòng kết nối Backend API để xóa cây giống!', 'error');
}

// ================= 4B. QUẢN LÝ & CẬP NHẬT ĐỢT GIỐNG TRỒNG (GiongTrong) =================
let BATCHES = [];

function normalizeBatchStatus(status) {
  const s = String(status || 'DangGieo').trim();
  if (s === 'DangChamSoc') return 'DangGieo';
  if (s === 'DaThuHoach') return 'DangBan';
  if (s === 'DaHuy') return 'HetHan';
  return BATCH_STATUS_META[s] ? s : 'DangGieo';
}

const BATCH_STATUS_META = {
  DangGieo: { label: 'Đang ươm trồng', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  DangBan: { label: 'Đang bán', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  HetHang: { label: 'Hết hàng', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  HetHan: { label: 'Hết hạn / Ngưng bán', cls: 'bg-rose-50 text-rose-800 border-rose-200' }
};

function addOneMonthIso(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const nextYear = m === 12 ? y + 1 : y;
  const nextMonth = m === 12 ? 1 : m + 1;
  const maxDay = new Date(nextYear, nextMonth, 0).getDate();
  const safeDay = Math.min(d, maxDay);
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function syncBatchConsumeDateFromHarvest() {
  const harvestVal = document.getElementById('batchHarvestDate')?.value || '';
  const consumeInput = document.getElementById('batchConsumeDate');
  if (consumeInput) {
    consumeInput.value = harvestVal ? addOneMonthIso(harvestVal) : '';
  }
}

function populateBatchProductSelects() {
  const formSel = document.getElementById('batchProductSelect');
  const filterSel = document.getElementById('batchFilterProduct');
  const sourceItems = (Array.isArray(VARIETIES) && VARIETIES.length > 0)
    ? VARIETIES.map(v => {
        const p = Array.isArray(PRODUCTS) ? PRODUCTS.find(item => Number(item.id) === Number(v.id)) : null;
        return {
          id: v.id,
          name: v.name,
          stock: p?.stock ?? INVENTORY[v.id] ?? 0
        };
      })
    : (Array.isArray(PRODUCTS) ? PRODUCTS : []);

  if (formSel) {
    const currentVal = formSel.value;
    formSel.innerHTML = `<option value="">-- Chọn cây giống cần trồng --</option>` +
      sourceItems.map(p => `<option value="${p.id}">#${p.id} - ${escGuideHtml(p.name)} (SL bán: ${p.stock ?? INVENTORY[p.id] ?? 0})</option>`).join('');
    if (currentVal && sourceItems.some(p => String(p.id) === String(currentVal))) {
      formSel.value = currentVal;
    } else {
      formSel.value = '';
    }
    handleBatchProductSelectChange();
  }
  if (filterSel) {
    const currentFilter = filterSel.value || 'all';
    filterSel.innerHTML = `<option value="all">Tất cả cây giống</option>` +
      sourceItems.map(p => `<option value="${p.id}">${escGuideHtml(p.name)}</option>`).join('');
    filterSel.value = currentFilter;
  }
  const sownInput = document.getElementById('batchSownDate');
  if (sownInput && !sownInput.value) {
    sownInput.value = new Date().toISOString().split('T')[0];
  }
}

function handleBatchProductSelectChange() {
  const editId = document.getElementById('batchEditId')?.value?.trim();
  if (editId) return; // Không ghi đè giá khi đang sửa lô
  const prodId = parseInt(document.getElementById('batchProductSelect')?.value);
  const prod = Array.isArray(PRODUCTS) ? PRODUCTS.find(p => p.id === prodId) : null;
  const priceInput = document.getElementById('batchPrice');
  if (prod && priceInput && prod.price > 0) {
    priceInput.value = prod.price;
  }
}

function handleBatchStatusSelectChange() {
  const st = document.getElementById('batchStatus')?.value;
  const harvestInput = document.getElementById('batchHarvestDate');
  if ((st === 'DaThuHoach' || st === 'DangBan') && harvestInput && !harvestInput.value) {
    harvestInput.value = new Date().toISOString().split('T')[0];
  }
  syncBatchConsumeDateFromHarvest();
}

function resetBatchForm(hideCard = true) {
  document.getElementById('batchEditId').value = '';
  const prodSel = document.getElementById('batchProductSelect');
  if (prodSel) prodSel.value = '';
  document.getElementById('batchArea').value = '';
  document.getElementById('batchSownDate').value = new Date().toISOString().split('T')[0];
  document.getElementById('batchHarvestDate').value = '';
  document.getElementById('batchConsumeDate').value = '';
  document.getElementById('batchSownQty').value = '100';
  document.getElementById('batchHarvestQty').value = '0';
  document.getElementById('batchPrice').value = '30000';
  document.getElementById('batchStatus').value = 'DangGieo';
  document.getElementById('batchImage').value = '';
  updateImageFieldPreview('batchImage', 'batchImagePreview');
  document.getElementById('batchFormTitle').innerHTML = ` Tạo Cây Trồng Mới (GiongTrong)`;
  document.getElementById('batchSubmitBtn').innerHTML = ` Lưu Cây Trồng`;
  if (hideCard) {
    document.getElementById('batchFormCard')?.classList.add('hidden');
  }
}

function openBatchFormForCreate() {
  populateBatchProductSelects();
  resetBatchForm(false);
  const card = document.getElementById('batchFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  setTimeout(() => document.getElementById('batchProductSelect')?.focus(), 120);
}

function loadBatchIntoForm(batchId) {
  const b = BATCHES.find(item => item.id === batchId);
  if (!b) return;
  document.getElementById('batchEditId').value = b.id;
  populateBatchProductSelects();
  document.getElementById('batchProductSelect').value = b.productId;
  document.getElementById('batchArea').value = b.area || '';
  document.getElementById('batchSownDate').value = b.sownDateRaw || '';
  document.getElementById('batchHarvestDate').value = b.harvestDateRaw || '';
  document.getElementById('batchConsumeDate').value = b.consumeDateRaw || '';
  document.getElementById('batchSownQty').value = b.sownQty || 1;
  document.getElementById('batchHarvestQty').value = b.harvestQty || 0;
  document.getElementById('batchPrice').value = b.price ?? 0;
  document.getElementById('batchStatus').value = normalizeBatchStatus(b.status);
  document.getElementById('batchImage').value = b.imageRaw || '';
  updateImageFieldPreview('batchImage', 'batchImagePreview');
  document.getElementById('batchFormTitle').innerHTML = `<i class="fa-solid fa-pen-to-square text-amber-600"></i> Đang Cập Nhật Cây Trồng #${b.batchCode} (${b.plantName})`;
  document.getElementById('batchSubmitBtn').innerHTML = ` Cập Nhật Cây Trồng #${b.batchCode}`;
  const card = document.getElementById('batchFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function renderCultivationBatches() {
  const statsEl = document.getElementById('batchStatsCards');
  const listEl = document.getElementById('guideBatchesList');
  if (!listEl) return;

  populateBatchProductSelects();

  const total = BATCHES.length;
  const cntDangBan = BATCHES.filter(b => normalizeBatchStatus(b.status) === 'DangBan').length;
  const cntChamSoc = BATCHES.filter(b => normalizeBatchStatus(b.status) === 'DangGieo').length;
  const totalSellableQty = BATCHES
    .filter(b => normalizeBatchStatus(b.status) === 'DangBan')
    .reduce((acc, b) => acc + (b.harvestQty || 0), 0);

  if (statsEl) {
    statsEl.innerHTML = `
      <div class="p-3.5 rounded-md bg-white border border-slate-200 shadow-2xs">
        <span class="text-[11px] font-semibold text-slate-500 block">Tổng cây trồng</span>
        <span class="font-heading font-extrabold text-xl text-slate-900">${total}</span>
      </div>
      <div class="p-3.5 rounded-md bg-emerald-50 border border-emerald-200">
        <span class="text-[11px] font-semibold text-emerald-700 block">Đang bán</span>
        <span class="font-heading font-extrabold text-xl text-emerald-900">${cntDangBan}</span>
      </div>
      <div class="p-3.5 rounded-md bg-amber-50 border border-amber-200">
        <span class="text-[11px] font-semibold text-amber-700 block">Đang ươm trồng</span>
        <span class="font-heading font-extrabold text-xl text-amber-900">${cntChamSoc}</span>
      </div>
      <div class="p-3.5 rounded-md bg-sky-50 border border-sky-200">
        <span class="text-[11px] font-semibold text-sky-700 block">Tổng SL mở bán</span>
        <span class="font-heading font-extrabold text-xl text-sky-900">${totalSellableQty.toLocaleString('vi-VN')}</span>
      </div>
    `;
  }

  const statusFilter = document.getElementById('batchFilterStatus')?.value || 'all';
  const productFilter = document.getElementById('batchFilterProduct')?.value || 'all';
  const batchSearch = (document.getElementById('batchSearchInput')?.value || '').trim().toLowerCase();

  const filtered = BATCHES.filter(b => {
    const normSt = normalizeBatchStatus(b.status);
    const okStatus = statusFilter === 'all' || normSt === statusFilter;
    const okProd = productFilter === 'all' || String(b.productId) === String(productFilter);
    const hay = `${b.batchCode || ''} ${b.plantName || ''} ${b.area || ''}`.toLowerCase();
    const okSearch = !batchSearch || hay.includes(batchSearch);
    return okStatus && okProd && okSearch;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="p-8 text-center rounded-md bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
        Chưa có cây trồng nào khớp bộ lọc. Hãy tạo cây trồng mới ở form phía trên.
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(b => {
    const normSt = normalizeBatchStatus(b.status);
    const meta = BATCH_STATUS_META[normSt] || { label: normSt, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
    const pct = b.sownQty > 0 ? Math.min(100, Math.round((b.harvestQty / b.sownQty) * 100)) : 0;
    const priceFormatted = (b.price || 0).toLocaleString('vi-VN') + 'đ';
    return `
      <div class="p-4 rounded-md bg-white border border-slate-200 shadow-sm hover:border-emerald-300 transition space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-mono font-extrabold text-xs px-2.5 py-1 rounded bg-slate-900 text-white">#${b.batchCode}</span>
            <h5 class="font-heading font-bold text-sm text-slate-900">${b.plantName}</h5>
            <span class="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[11px]">${priceFormatted}</span>
          </div>
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded text-[11px] font-bold border w-fit ${meta.cls}">
            ${meta.label}
          </span>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs bg-slate-50 p-3 rounded">
          <div>
            <span class="text-[10px] text-slate-400 font-bold block">Khu vực trồng</span>
            <span class="font-semibold text-slate-800">${b.area}</span>
          </div>
          <div>
            <span class="text-[10px] text-slate-400 font-bold block">Ngày gieo</span>
            <span class="font-semibold text-slate-800">${b.sownDate}</span>
          </div>
          <div>
            <span class="text-[10px] text-slate-400 font-bold block">Ngày thu hoạch</span>
            <span class="font-semibold text-slate-800">${b.harvestDate || 'Chưa thu hoạch'}</span>
          </div>
          <div>
            <span class="text-[10px] text-slate-400 font-bold block">Hạn tiêu thụ</span>
            <span class="font-semibold text-slate-800">${b.consumeDate || 'Chưa cập nhật'}</span>
          </div>
          <div>
            <span class="text-[10px] text-slate-400 font-bold block">SL thu hoạch (bán) / Gieo</span>
            <span class="font-bold text-emerald-700">${b.harvestQty} / ${b.sownQty}</span>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-1">
          <span class="text-[11px] text-slate-500">Tổng SL đang mở bán của giống: <strong class="text-brand-700">${b.currentStock ?? INVENTORY[b.productId] ?? 0}</strong></span>
          <div class="flex items-center gap-2">
            <button onclick="loadBatchIntoForm(${b.id})" class="px-3 py-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition">
              <i class="fa-solid fa-pen-to-square mr-1"></i> Cập nhật cây trồng
            </button>
            <button onclick="handleDeleteCultivationBatch(${b.id})" class="px-2.5 py-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition" title="Xóa cây trồng">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

async function handleSaveCultivationBatch() {
  const editId = document.getElementById('batchEditId').value.trim();
  const productId = parseInt(document.getElementById('batchProductSelect').value);
  const area = document.getElementById('batchArea').value.trim();
  const sownDate = document.getElementById('batchSownDate').value;
  const harvestDate = document.getElementById('batchHarvestDate').value || null;
  const consumeDate = document.getElementById('batchConsumeDate').value || null;
  const sownQty = parseInt(document.getElementById('batchSownQty').value);
  const harvestQty = parseInt(document.getElementById('batchHarvestQty').value) || 0;
  const price = parseInt(document.getElementById('batchPrice').value);
  const status = document.getElementById('batchStatus').value;
  const image = document.getElementById('batchImage').value.trim() || null;

  if (!productId || !area || !sownDate) {
    showToast('Vui lòng chọn giống cây, nhập khu vực trồng và ngày gieo!', 'error');
    return;
  }
  if (!sownQty || sownQty <= 0) {
    showToast('Số lượng gieo phải lớn hơn 0!', 'error');
    return;
  }
  if (harvestQty < 0) {
    showToast('Số lượng thu hoạch / bán không được nhỏ hơn 0!', 'error');
    return;
  }
  if (isNaN(price) || price < 0) {
    showToast('Đơn giá bán phải lớn hơn hoặc bằng 0!', 'error');
    return;
  }
  if (harvestDate && harvestDate < sownDate) {
    showToast('Ngày thu hoạch không được nhỏ hơn ngày gieo!', 'error');
    return;
  }
  if (consumeDate && harvestDate && consumeDate < harvestDate) {
    showToast('Hạn tiêu thụ không được nhỏ hơn ngày thu hoạch!', 'error');
    return;
  }

  const payload = { productId, area, sownDate, harvestDate, consumeDate, sownQty, harvestQty, price, image, status };

  if (isApiConnected) {
    try {
      const url = editId ? `${API_BASE}/api/guides/batches/${editId}` : `${API_BASE}/api/guides/batches`;
      const method = editId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Không thể lưu cây trồng!', 'error');
        return;
      }
      showToast(data.message || 'Đã lưu cây trồng vào MySQL!', 'success');
      // Tải lại danh sách cây trồng & tồn kho sản phẩm mới nhất từ MySQL
      await syncActorsDataFromApi();
      await loadProductsFromApi();
      resetBatchForm();
      renderCultivationBatches();
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi lưu cây trồng!', 'error');
      return;
    }
  }

  showToast('Vui lòng chạy máy chủ FastAPI (python run_server.py) để lưu vào MySQL!', 'warning');
}

async function handleDeleteCultivationBatch(batchId) {
  const b = BATCHES.find(item => item.id === batchId);
  if (!b) return;
  const meta = `Khu vực: ${b.area || '—'} • SL thu hoạch/bán: ${(b.harvestQty || 0).toLocaleString('vi-VN')} • Trạng thái: ${(BATCH_STATUS_META[b.status]?.label || b.status)}`;
  const warnings = [
    'Hành động này sẽ xóa vĩnh viễn đợt cây trồng khỏi bảng GiongTrong và không thể khôi phục.'
  ];
  if ((b.status === 'DangBan' || b.status === 'DaThuHoach') && (b.harvestQty || 0) > 0) {
    warnings.unshift(`Cảnh báo: Đợt cây trồng này đang mở bán ${b.harvestQty.toLocaleString('vi-VN')} cây — sau khi xóa, số lượng mở bán trên cửa hàng sẽ giảm tương ứng.`);
  }
  warnings.push('Nếu đợt cây trồng này đã có đơn hàng hoặc đánh giá liên kết, hệ thống sẽ chặn xóa để bảo vệ lịch sử giao dịch.');

  const confirmed = await showDeleteConfirmModal({
    title: 'Xác nhận xóa cây trồng?',
    targetLabel: `#${b.batchCode} — ${b.plantName}`,
    targetMeta: meta,
    warnings,
    confirmText: 'Xóa cây trồng'
  });
  if (!confirmed) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/guides/batches/${batchId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Không thể xóa cây trồng', 'error');
        return;
      }
      BATCHES = BATCHES.filter(item => item.id !== batchId);
      await loadProductsFromApi();
      renderCultivationBatches();
      showToast(data.message || 'Đã xóa cây trồng!', 'info');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi xóa cây trồng!', 'error');
      return;
    }
  }
}

// ================= 5. ĐĂNG KÝ TÀI KHOẢN KHÁCH HÀNG =================
function openGuestRegisterModal() {
  closeRoleModal();
  document.getElementById('guestRegisterForm')?.reset();
  if (typeof setInlineFormAlert === 'function') setInlineFormAlert('registerErrorBox', '');
  updateRegisterPasswordStrength();
  document.getElementById('guestRegisterModalBackdrop')?.classList.remove('hidden');
  if (typeof renderGoogleSignInButtons === 'function') renderGoogleSignInButtons();
  setTimeout(() => document.getElementById('regFullName')?.focus(), 60);
}

function closeGuestRegisterModal() {
  document.getElementById('guestRegisterModalBackdrop')?.classList.add('hidden');
}

function updateRegisterPasswordStrength() {
  const pw = document.getElementById('regPassword')?.value || '';
  const bar = document.getElementById('regPasswordStrengthBar');
  const text = document.getElementById('regPasswordStrengthText');
  if (!bar || !text || typeof evaluatePasswordStrength !== 'function') return;
  const st = evaluatePasswordStrength(pw);
  bar.style.width = `${st.percent}%`;
  bar.className = `h-full rounded transition-all duration-200 ${st.barClass}`;
  text.textContent = st.label;
  text.className = `text-[10px] font-semibold whitespace-nowrap ${st.textClass}`;
}

async function handleGuestRegister(e) {
  e.preventDefault();
  if (typeof setInlineFormAlert === 'function') setInlineFormAlert('registerErrorBox', '');

  const fullName = (document.getElementById('regFullName')?.value || '').trim();
  const email = (document.getElementById('regEmail')?.value || '').trim();
  const phone = (document.getElementById('regPhone')?.value || '').trim();
  const password = document.getElementById('regPassword')?.value || '';
  const confirmPassword = document.getElementById('regPasswordConfirm')?.value || '';
  const address = (document.getElementById('regAddress')?.value || '').trim();
  const submitBtn = document.getElementById('registerSubmitBtn');

  if (fullName.length < 2) {
    setInlineFormAlert('registerErrorBox', 'Vui lòng nhập họ và tên hợp lệ (tối thiểu 2 ký tự).');
    return;
  }
  if (!email.includes('@')) {
    setInlineFormAlert('registerErrorBox', 'Địa chỉ email không hợp lệ.');
    return;
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 9 || phoneDigits.length > 11) {
    setInlineFormAlert('registerErrorBox', 'Số điện thoại phải gồm 9–11 chữ số.');
    return;
  }
  if (password.length < 6) {
    setInlineFormAlert('registerErrorBox', 'Mật khẩu phải có tối thiểu 6 ký tự.');
    return;
  }
  if (password !== confirmPassword) {
    setInlineFormAlert('registerErrorBox', 'Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang tạo tài khoản...</span>';
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName, email, phone, password, address })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.user) {
      setInlineFormAlert('registerErrorBox', data.detail || 'Không thể đăng ký tài khoản. Vui lòng kiểm tra lại thông tin.');
      return;
    }

    isApiConnected = true;
    e.target.reset();
    updateRegisterPasswordStrength();
    completeUserLogin(data.user, data.accessToken, true, data.expiresAt, data.message || `Chào mừng ${fullName}! Đăng ký tài khoản thành công.`);
  } catch (err) {
    setInlineFormAlert('registerErrorBox', 'Không thể kết nối máy chủ để đăng ký. Vui lòng khởi chạy backend (start.bat).');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = ' <span>Tạo Tài Khoản &amp; Đăng Nhập</span>';
    }
  }
}
