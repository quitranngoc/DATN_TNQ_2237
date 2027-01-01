let VARIETIES = [];

function escGuideHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function populateVarietyCategorySelects() {
  const realCats = (Array.isArray(CATEGORIES) ? CATEGORIES : []).filter(c => String(c.maDanhMuc) !== 'all');
  const formSel = document.getElementById('varietyCategory');
  const varFilterSel = document.getElementById('varietyFilterCategory');
  const statsCatSel = document.getElementById('guideStatsCategoryFilter');

  if (formSel) {
    const prev = formSel.value;
    formSel.innerHTML = realCats.length > 0
      ? realCats.map(c => `<option value="${escGuideHtml(c.maDanhMuc)}">${escGuideHtml(c.tenDanhMuc)}</option>`).join('')
      : `<option value="1">Danh mục mặc định</option>`;
    if (prev && Array.from(formSel.options).some(o => o.value === prev)) {
      formSel.value = prev;
    }
  }

  const filterOptionsHtml = `<option value="all">Tất cả danh mục</option>` +
    realCats.map(c => `<option value="${escGuideHtml(c.maDanhMuc)}">${escGuideHtml(c.tenDanhMuc)}</option>`).join('');

  if (varFilterSel) {
    const prev = varFilterSel.value || 'all';
    varFilterSel.innerHTML = filterOptionsHtml;
    if (Array.from(varFilterSel.options).some(o => o.value === prev)) varFilterSel.value = prev;
  }
  if (statsCatSel) {
    const prev = statsCatSel.value || 'all';
    statsCatSel.innerHTML = filterOptionsHtml;
    if (Array.from(statsCatSel.options).some(o => o.value === prev)) statsCatSel.value = prev;
  }
}

function autoResizeTextarea(el) {
  if (!el || el.tagName !== 'TEXTAREA') return;
  el.style.height = 'auto';
  const rows = Number(el.getAttribute('rows') || 1);
  const minH = rows === 1 ? 30 : (rows * 18 + 12);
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
  setVal('varietyPrice', '30000');
  setVal('varietyOrigin', '');
  setVal('varietyGrowingDays', '45');
  setVal('varietySeason', '');
  setVal('varietySoil', '');
  setVal('varietyTemp', '');
  setVal('varietyCharacteristics', '');
  setVal('varietySunlight', '');
  setVal('varietyWatering', '');
  setVal('varietyGuideTitle', '');
  setVal('varietyGuideDetail', '');
  setVal('varietyGuidePest', '');
  setVal('varietySpecSourceUrl', '');
  setVal('varietyGuideSourceUrl', '');
  setVal('varietyPestSourceUrl', '');
  setVal('varietyImageUrl', '');
  _clearPendingNewCategoryOption();
  const catEl = document.getElementById('varietyCategory');
  if (catEl && catEl.options.length > 0) catEl.selectedIndex = 0;
  syncVarietySourceLinkButtons();
  finishVarietyAiProgress(false);
  toggleVarietyGuideSection(true);
  clearSeedlingVisionBox();
  clearVarietyImageCandidates();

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
    titleEl.innerHTML = ` Thêm Cây Giống Mới`;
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

function handleClearVarietyForm() {
  populateVarietyCategorySelects();
  resetVarietyForm(false);
  document.getElementById('varietyName')?.focus();
  showToast('Đã xóa trắng toàn bộ dữ liệu đã điền trong form!', 'info');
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

function applySuggestedPlantToForm(idx) {
  const s = _livePlantSuggestions[idx];
  if (!s) return;
  const nameEl = document.getElementById('varietyName');
  if (nameEl) {
    nameEl.value = s.tenGiongCay || '';
    nameEl.focus();
  }
  const sugEl = document.getElementById('varietyLiveSuggestions');
  if (sugEl) sugEl.classList.add('hidden');
  showToast(`Đã chọn "${s.tenGiongCay}". Bấm nút Tra cứu để cào dữ liệu & lấy ảnh!`, 'info');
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
  sugEl.innerHTML = `<span class="text-[10px] text-emerald-700"><i class="fa-solid fa-spinner fa-spin mr-1"></i>Đang tìm gợi ý...</span>`;
  _varietySuggestTimer = setTimeout(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/guides/plant-api/suggest?q=${encodeURIComponent(val)}&limit=6`);
      if (seq !== _varietySuggestSeq) return;
      const data = await res.json().catch(() => ({}));
      const list = Array.isArray(data.goiY) ? data.goiY : [];
      _livePlantSuggestions = list;
      if (list.length === 0) {
        sugEl.innerHTML = '';
        sugEl.classList.add('hidden');
        return;
      }
      sugEl.classList.remove('hidden');
      sugEl.innerHTML = list.map((s, idx) => `
          <button type="button" onclick="applySuggestedPlantToForm(${idx})" class="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-600 text-emerald-900 hover:text-white border border-emerald-200 hover:border-emerald-600 text-[10px] font-semibold transition flex items-center gap-1">
            <span>${escGuideHtml(s.tenGiongCay)}</span>
            ${s.tenKhoaHoc ? `<span class="italic opacity-75">(${escGuideHtml(s.tenKhoaHoc)})</span>` : ''}
          </button>
        `).join('');
    } catch (e) {
      if (seq !== _varietySuggestSeq) return;
      sugEl.innerHTML = '';
      sugEl.classList.add('hidden');
    }
  }, 420);
}

function _formatGuideStepsToEditableText(guideObj) {
  if (!guideObj) return '';
  if (Array.isArray(guideObj.cacBuoc) && guideObj.cacBuoc.length > 0) {
    const grouped = [];
    for (const s of guideObj.cacBuoc) {
      const t = (s.tenBuoc || '').trim();
      const last = grouped[grouped.length - 1];
      if (last && last.title === t) {
        last.contents.push(s.noiDungBuoc || '');
      } else {
        grouped.push({ title: t || `Bước ${s.thuTuBuoc}`, contents: [s.noiDungBuoc || ''] });
      }
    }
    return grouped.map(sec => {
      const body = sec.contents.some(c => String(c).includes('\n'))
        ? sec.contents.join('\n').trim()
        : sec.contents.join(' ').trim();
      return body.includes('\n') ? `${sec.title}:\n${body}` : `${sec.title}: ${body}`;
    }).join('\n\n');
  }
  return guideObj.noiDungChiTiet || '';
}

function syncVarietySourceLinkButtons() {
  const pairs = [
    ['varietySpecSourceUrl', 'varietySpecSourceLinkBtn'],
    ['varietyGuideSourceUrl', 'varietyGuideSourceLinkBtn'],
    ['varietyPestSourceUrl', 'varietyPestSourceLinkBtn']
  ];
  for (const [inputId, btnId] of pairs) {
    const inp = document.getElementById(inputId);
    const btn = document.getElementById(btnId);
    if (!btn) continue;
    const raw = (inp?.value || '').trim();
    const isValid = /^https?:\/\/\S+/i.test(raw);
    if (isValid) {
      btn.href = raw;
      btn.classList.remove('hidden');
    } else {
      btn.href = '#';
      btn.classList.add('hidden');
    }
  }
}

function _clearPendingNewCategoryOption() {
  const catEl = document.getElementById('varietyCategory');
  if (!catEl) return;
  const opt = catEl.querySelector('option[value="__NEW__"]');
  if (opt) opt.remove();
}

function _setPendingNewCategoryOption(catName, catDesc = '') {
  const catEl = document.getElementById('varietyCategory');
  const cleanName = String(catName || '').trim();
  if (!catEl || !cleanName) return '';
  _clearPendingNewCategoryOption();
  const opt = document.createElement('option');
  opt.value = '__NEW__';
  opt.dataset.newCatName = cleanName;
  opt.dataset.newCatDesc = String(catDesc || '').trim();
  opt.textContent = `+ ${cleanName} (tự tạo khi Lưu)`;
  catEl.insertBefore(opt, catEl.firstChild);
  catEl.value = '__NEW__';
  return cleanName;
}

function _applyAiPreviewToVarietyForm(data) {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = (v === undefined || v === null) ? '' : v; };
  const specs = data.thongSo || {};
  const guide = data.camNang || {};

  setVal('varietyPlantApiSource', data.nguonDuLieu || '');
  setVal('varietyPlantApiId', data.maNguonDuLieu || '');
  const currentImgVal = (document.getElementById('varietyImageUrl')?.value || '').trim();
  const isManualUploadedImg = currentImgVal.startsWith('/uploads/');
  const candidates = Array.isArray(data.anhUngVien) ? data.anhUngVien : [];
  if (!isManualUploadedImg) {
    if (candidates.length > 0) {
      const firstCand = candidates[0];
      setVarietySeedlingPreview(firstCand.url || firstCand.thumbUrl || '', firstCand.thumbUrl || '');
    } else {
      clearSeedlingVisionBox();
    }
  }
  renderVarietyImageCandidates(candidates, isManualUploadedImg ? -1 : (candidates.length > 0 ? 0 : -1));
  if (!isManualUploadedImg && !candidates.length && data.loiAnh) {
    showToast(data.loiAnh, 'info');
  }
  const rawUrls = Array.isArray(data.danhSachDuongDanNguon) ? data.danhSachDuongDanNguon.filter(Boolean) : [];
  const specSrcUrl = data.duongDanThongSo || rawUrls.find(u => u.toLowerCase().includes('-ctd')) || rawUrls[0] || '';
  const guideSrcUrl = data.duongDanCamNang || rawUrls.find(u => u.toLowerCase().includes('-nd')) || rawUrls[rawUrls.length - 1] || specSrcUrl;
  const pestSrcUrl = data.duongDanSauBenh || rawUrls.find(u => u.toLowerCase().includes('#sau-benh') || u.toLowerCase().includes('-bd') || u.toLowerCase().includes('-sd')) || '';
  setVal('varietySpecSourceUrl', specSrcUrl);
  setVal('varietyGuideSourceUrl', guideSrcUrl);
  setVal('varietyPestSourceUrl', pestSrcUrl);
  syncVarietySourceLinkButtons();

  _clearPendingNewCategoryOption();
  if (data.maDanhMucDeXuat) {
    _selectVarietyCategoryById(data.maDanhMucDeXuat);
  } else if (data.canTaoDanhMucMoi && data.tenDanhMucMoi) {
    _setPendingNewCategoryOption(data.tenDanhMucMoi, data.moTaDanhMucMoi || '');
  }

  setVal('varietyOrigin', specs.xuatXu || '');
  setVal('varietyGrowingDays', specs.thoiGianSinhTruong ?? '');
  setVal('varietySeason', specs.muaVuTrong || '');
  setVal('varietySoil', specs.loaiDatPhuHop || '');
  setVal('varietyTemp', specs.nhietDoPhuHop || '');
  setVal('varietyCharacteristics', specs.dacDiem || '');
  setVal('varietySunlight', specs.anhSang || '');
  setVal('varietyWatering', specs.nhuCauNuoc || '');

  setVal('varietyGuideTitle', guide.tieuDe || '');
  setVal('varietyGuideDetail', guide.noiDungChiTiet || '');
  setVal('varietyGuidePest', guide.noiDungSauBenh || '');
  toggleVarietyGuideSection(true);

  const card = document.getElementById('varietyFormCard');
  if (card) autoResizeAllTextareas(card);
}

const _SEEDLING_EMPTY_THUMB_HTML = `
  <i class="fa-solid fa-camera text-lg text-emerald-600"></i>
  <span class="text-[11px] font-semibold text-slate-600 leading-tight text-center px-1">Chọn ảnh</span>
`;

function clearSeedlingVisionBox() {
  const fileInput = document.getElementById('seedlingVisionFileInput');
  if (fileInput) fileInput.value = '';
  const urlInput = document.getElementById('varietyImageUrl');
  if (urlInput) urlInput.value = '';
  const thumbWrap = document.getElementById('seedlingVisionThumbWrap');
  if (thumbWrap) thumbWrap.innerHTML = _SEEDLING_EMPTY_THUMB_HTML;
  const clearBtn = document.getElementById('seedlingVisionClearBtn');
  if (clearBtn) clearBtn.classList.add('hidden');
}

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

function startVarietyAiProgress() {
  if (_varietyAiProgressTimer) { clearInterval(_varietyAiProgressTimer); _varietyAiProgressTimer = null; }
  if (_varietyAiProgressHideTimer) { clearTimeout(_varietyAiProgressHideTimer); _varietyAiProgressHideTimer = null; }
  _varietyAiProgressVal = 12;

  const stages = [
    { at: 12, text: 'Đang tìm & cào camnangcaytrong.com...' },
    { at: 45, text: 'Đang trích xuất thông số, kỹ thuật & sâu bệnh...' },
    { at: 75, text: 'Đang trích xuất thông số 1-1 từ tài liệu nguồn & tìm ảnh...' }
  ];

  _setVarietyAiProgressUI(_varietyAiProgressVal, stages[0].text);
  _varietyAiProgressTimer = setInterval(() => {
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

let _varietyImageCandidates = [];
let _varietySelectedCandidateIdx = -1;
let _varietyImportingCandidateIdx = -1;
let _varietyImagePage = 1;

function clearVarietyImageCandidates() {
  _varietyImageCandidates = [];
  _varietySelectedCandidateIdx = -1;
  _varietyImportingCandidateIdx = -1;
  _varietyImagePage = 1;
  const box = document.getElementById('varietyImageCandidatesBox');
  const grid = document.getElementById('varietyImageCandidatesGrid');
  if (grid) grid.innerHTML = '';
  if (box) box.classList.add('hidden');
}

function renderVarietyImageCandidates(candidates = [], selectedIdx = -1) {
  _varietyImageCandidates = Array.isArray(candidates) ? candidates : [];
  _varietySelectedCandidateIdx = selectedIdx;
  const box = document.getElementById('varietyImageCandidatesBox');
  const grid = document.getElementById('varietyImageCandidatesGrid');
  const titleEl = document.getElementById('varietyImageCandidatesTitle');
  if (!box || !grid) return;

  if (!_varietyImageCandidates.length) {
    grid.innerHTML = '';
    box.classList.add('hidden');
    return;
  }

  if (titleEl) {
    titleEl.textContent = `Gợi ý ${_varietyImageCandidates.length} ảnh thực tế (Google Images) — bấm để chọn & lưu cục bộ 800×600`;
  }

  grid.innerHTML = _varietyImageCandidates.map((cand, idx) => {
    const isSelected = idx === _varietySelectedCandidateIdx;
    const isImporting = idx === _varietyImportingCandidateIdx;
    const thumb = escGuideHtml(cand.thumbUrl || cand.url || '');
    const srcBadge = escGuideHtml(cand.nguon || 'Google');
    const titleAttr = escGuideHtml(`${cand.tieuDe || 'Ảnh cây giống'} (${cand.width || '?'}×${cand.height || '?'} • ${cand.nguon || 'Google'})`);
    return `
      <button type="button" onclick="selectVarietyImageCandidate(${idx})" title="${titleAttr}"
        class="group relative aspect-[4/3] rounded overflow-hidden border-2 bg-white text-left transition ${isSelected ? 'border-emerald-600 ring-2 ring-emerald-200' : 'border-slate-200 hover:border-emerald-400'}">
        <img src="${thumb}" alt="Ảnh gợi ý ${idx + 1}" loading="lazy"
          onerror="this.onerror=null;this.src='/static/images/hoanong-placeholder.svg'"
          class="w-full h-full object-cover group-hover:scale-105 transition duration-200">
        <span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-bold leading-none">${srcBadge}</span>
        ${isImporting ? `
          <span class="absolute inset-0 bg-slate-900/55 text-white flex items-center justify-center text-xs font-bold gap-1">
            <i class="fa-solid fa-spinner fa-spin"></i>
          </span>
        ` : (isSelected ? `
          <span class="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] flex items-center justify-center shadow">
            <i class="fa-solid fa-check"></i>
          </span>
        ` : '')}
      </button>
    `;
  }).join('');

  box.classList.remove('hidden');
}

async function selectVarietyImageCandidate(idx) {
  const cand = _varietyImageCandidates[idx];
  if (!cand || _varietyImportingCandidateIdx !== -1) return;
  _varietySelectedCandidateIdx = idx;
  _varietyImportingCandidateIdx = idx;
  setVarietySeedlingPreview(cand.url || cand.thumbUrl || '', cand.thumbUrl || '');
  renderVarietyImageCandidates(_varietyImageCandidates, idx);

  if (!isApiConnected) {
    _varietyImportingCandidateIdx = -1;
    renderVarietyImageCandidates(_varietyImageCandidates, idx);
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/guides/import-image-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageUrl: cand.url || cand.thumbUrl || '',
        fallbackUrl: cand.thumbUrl || ''
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.url) {
      setVarietySeedlingPreview(data.url);
      showToast('Đã lưu ảnh thực tế vào thư mục cục bộ (800×600)!', 'success');
    } else {
      showToast(data.detail || 'Đã chọn ảnh gợi ý (sẽ tự lưu cục bộ khi bấm Lưu).', 'info');
    }
  } catch (e) {
    showToast('Đã chọn ảnh gợi ý (sẽ tự lưu cục bộ khi bấm Lưu).', 'info');
  } finally {
    _varietyImportingCandidateIdx = -1;
    renderVarietyImageCandidates(_varietyImageCandidates, idx);
  }
}

async function handleSearchVarietyCleanImages() {
  if (!isApiConnected) {
    showToast('Vui lòng kết nối Backend API để tìm ảnh sạch!', 'error');
    return;
  }
  const vnName = (document.getElementById('varietyName')?.value || '').trim();
  if (!vnName) {
    showToast('Vui lòng nhập Tên cây giống trước khi làm mới ảnh!', 'error');
    document.getElementById('varietyName')?.focus();
    return;
  }

  const btn = document.getElementById('varietyRefreshImagesBtn');
  const prevHtml = btn ? btn.innerHTML : '';
  try {
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin text-[9.5px]"></i> Đang tải...`;
    }
    _varietyImagePage = (_varietyImagePage % 4) + 1;
    const qs = new URLSearchParams({ q: vnName, limit: '6', page: String(_varietyImagePage) });
    const res = await fetch(`${API_BASE}/api/guides/plant-api/images?${qs.toString()}`);
    const data = await res.json().catch(() => ({}));
    const list = Array.isArray(data.anhUngVien) ? data.anhUngVien : [];
    if (!res.ok || !list.length) {
      _varietyImagePage = 1;
      showToast(data.loiAnh || data.detail || 'Không tìm thấy thêm ảnh mới, bạn hãy tải ảnh chụp từ máy!', 'error');
      return;
    }
    renderVarietyImageCandidates(list, -1);
    showToast(`Đã làm mới ${list.length} ảnh thực tế (trang ${_varietyImagePage}) — bấm chọn tấm ưng ý nhất!`, 'success');
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi làm mới ảnh gợi ý!', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = prevHtml || `<i class="fa-solid fa-rotate text-[9.5px]"></i> Làm mới`;
    }
  }
}

function setVarietySeedlingPreview(imageUrl, displayThumbUrl = '') {
  const url = String(imageUrl || '').trim();
  const previewSrc = String(displayThumbUrl || imageUrl || '').trim();
  const urlEl = document.getElementById('varietyImageUrl');
  const thumbWrap = document.getElementById('seedlingVisionThumbWrap');
  const clearBtn = document.getElementById('seedlingVisionClearBtn');
  if (urlEl) urlEl.value = url;
  if (thumbWrap) {
    if (previewSrc) {
      thumbWrap.innerHTML = `<img src="${escGuideHtml(previewSrc)}" alt="Ảnh cây giống" onerror="this.onerror=null;this.src='/static/images/hoanong-placeholder.svg'" class="w-full h-full object-cover">`;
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
    showToast('Vui lòng kết nối Backend API để tải ảnh cây giống!', 'error');
    return;
  }

  const thumbWrap = document.getElementById('seedlingVisionThumbWrap');
  const clearBtn = document.getElementById('seedlingVisionClearBtn');

  const objUrl = URL.createObjectURL(file);
  if (thumbWrap) {
    thumbWrap.innerHTML = `<img src="${objUrl}" alt="Ảnh đại diện cây giống" class="w-full h-full object-cover">`;
  }
  if (clearBtn) clearBtn.classList.remove('hidden');

  try {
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
      showToast('Đã tải ảnh đại diện cây giống lên thành công!', 'success');
    } else {
      showToast(upData.detail || 'Không thể tải ảnh cây giống lên!', 'error');
    }
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi tải ảnh cây giống!', 'error');
  } finally {
    const fileInput = document.getElementById('seedlingVisionFileInput');
    if (fileInput) fileInput.value = '';
  }
}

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
    showToast('Vui lòng kết nối Backend API để tra cứu & điền dữ liệu!', 'error');
    return;
  }
  const name = (document.getElementById('varietyName')?.value || '').trim();
  if (!name) {
    showToast('Vui lòng nhập tên cây giống trước khi bấm Tra cứu!', 'error');
    document.getElementById('varietyName')?.focus();
    return;
  }

  const prefillBtn = document.getElementById('varietyAiPrefillBtn');
  const prevBtnHtml = prefillBtn ? prefillBtn.innerHTML : '';
  const sugEl = document.getElementById('varietyLiveSuggestions');
  if (sugEl) sugEl.classList.add('hidden');

  let filledSuccess = false;
  try {
    if (prefillBtn) {
      prefillBtn.disabled = true;
      prefillBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Đang cào...`;
    }
    startVarietyAiProgress();
    const payload = {
      tenGiongCay: name
    };
    const res = await fetch(`${API_BASE}/api/guides/plant-api/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      showToast(data.message || data.detail || 'Không thể tra cứu dữ liệu cây giống!', 'error');
      return;
    }
    _applyAiPreviewToVarietyForm(data);
    filledSuccess = true;
    finishVarietyAiProgress(true, '✓ Đã điền xong thông tin cây giống & cẩm nang!');
    showToast(data.message || 'Đã điền sẵn thông tin cây giống & cẩm nang. Hãy kiểm tra rồi bấm Lưu!', 'success');
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi tra cứu dữ liệu cây giống!', 'error');
  } finally {
    if (!filledSuccess) finishVarietyAiProgress(false);
    if (prefillBtn) {
      prefillBtn.disabled = false;
      prefillBtn.innerHTML = prevBtnHtml || `<i class="fa-solid fa-magnifying-glass"></i> Tra cứu`;
    }
  }
}

function loadVarietyIntoForm(varietyId) {
  const v = VARIETIES.find(item => Number(item.maGiongCay) === Number(varietyId));
  if (!v) return;
  populateVarietyCategorySelects();
  const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
  setVal('varietyEditId', v.maGiongCay);
  setVal('varietyPlantApiSource', v.nguonDuLieu || '');
  setVal('varietyPlantApiId', v.maNguonDuLieu || '');
  setVal('varietyName', v.tenGiongCay || '');
  setVal('varietyPrice', v.donGia ?? 30000);
  setVal('varietyCategory', String(v.maDanhMuc || '1'));
  setVal('varietyOrigin', v.xuatXu || '');
  setVal('varietyGrowingDays', v.thoiGianSinhTruong || '');
  setVal('varietySeason', v.muaVuTrong || '');
  setVal('varietySoil', v.loaiDatPhuHop || '');
  setVal('varietyTemp', v.nhietDoPhuHop || '');
  setVal('varietyCharacteristics', v.dacDiem || v.moTa || '');
  setVal('varietySunlight', v.anhSang || '');
  setVal('varietyWatering', v.nhuCauNuoc || '');
  setVal('varietySpecSourceUrl', v.duongDanThongSo || '');
  setVal('varietyGuideSourceUrl', v.duongDanCamNang || '');
  setVal('varietyPestSourceUrl', v.duongDanSauBenh || '');
  syncVarietySourceLinkButtons();
  clearSeedlingVisionBox();
  clearVarietyImageCandidates();
  setVarietySeedlingPreview(v.hinhAnhGiong || '');
  finishVarietyAiProgress(false);

  const linkedGuide = v.maCamNang
    ? GUIDES.find(g => Number(g.maCamNang) === Number(v.maCamNang))
    : GUIDES.find(g => Number(g.maGiongCay) === Number(v.maGiongCay));
  setVal('varietyGuideTitle', linkedGuide?.tieuDe || '');
  setVal('varietyGuideDetail', _formatGuideStepsToEditableText(linkedGuide));
  setVal('varietyGuidePest', linkedGuide?.noiDung || '');
  toggleVarietyGuideSection(Boolean(linkedGuide?.tieuDe || linkedGuide?.noiDungChiTiet));

  const bannerEl = document.getElementById('varietyAiPrefillBanner');
  if (bannerEl) {
    if (v.trangThaiDongBo === 'DaDongBo') {
      bannerEl.innerHTML = `Đã đồng bộ (${escGuideHtml((v.nguonDuLieu || 'Nguồn VN').toUpperCase())}${v.maNguonDuLieu ? ' #' + escGuideHtml(v.maNguonDuLieu) : ''})`;
      bannerEl.classList.remove('hidden');
    } else {
      bannerEl.classList.add('hidden');
    }
  }
  const sugEl = document.getElementById('varietyLiveSuggestions');
  if (sugEl) sugEl.classList.add('hidden');

  const titleEl = document.getElementById('varietyFormTitle');
  if (titleEl) {
    titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square text-amber-600"></i> Đang Cập Nhật Cây Giống #${v.maGiongCay} (${escGuideHtml(v.tenGiongCay)})`;
  }
  const btnEl = document.getElementById('varietySubmitBtn');
  if (btnEl) {
    btnEl.disabled = false;
    btnEl.innerHTML = ` Cập Nhật Cây Giống &amp; Cẩm Nang #${v.maGiongCay}`;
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
        maGiongCay: g.maGiongCay || g.maCamNang,
        maDanhMuc: g.maDanhMuc,
        tenDanhMuc: g.tenDanhMuc || 'Giống cây trồng',
        tenGiongCay: g.tenGiongCay,
        xuatXu: g.xuatXu || '',
        dacDiem: g.dacDiem || '',
        thoiGianSinhTruong: null,
        muaVuTrong: g.thoiGianSinhTruongHienThi || '',
        loaiDatPhuHop: g.loaiDatPhuHop || '',
        nhietDoPhuHop: g.nhietDoPhuHop || '',
        moTa: g.moTaNgan || '',
        maCamNang: g.maCamNang,
        soLuongDotTrong: 0
      }));

  const q = (document.getElementById('varietySearchInput')?.value || '').trim().toLowerCase();
  const catFilter = document.getElementById('varietyFilterCategory')?.value || 'all';

  const filtered = sourceList.filter(v => {
    const okCat = catFilter === 'all' || String(v.maDanhMuc) === String(catFilter);
    const hay = `${v.maGiongCay} gc-${v.maGiongCay} ${v.tenGiongCay || ''} ${v.xuatXu || ''} ${v.tenDanhMuc || ''} ${v.dacDiem || ''} ${v.moTa || ''} ${v.muaVuTrong || ''} ${v.loaiDatPhuHop || ''}`.toLowerCase();
    const okSearch = !q || hay.includes(q);
    return okCat && okSearch;
  });

  const badgeEl = document.getElementById('varietyCountBadge');
  if (badgeEl) {
    badgeEl.textContent = `(${filtered.length}/${sourceList.length} cây giống)`;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <tr>
        <td colspan="6" class="p-8 text-center text-xs text-slate-400">
          Không tìm thấy cây giống nào khớp từ khóa hoặc danh mục đang chọn.
        </td>
      </tr>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(v => {
    const linkedGuide = v.maCamNang
      ? GUIDES.find(g => Number(g.maCamNang) === Number(v.maCamNang))
      : GUIDES.find(g => Number(g.maGiongCay) === Number(v.maGiongCay));
    const targetGuideId = linkedGuide ? linkedGuide.maCamNang : v.maCamNang;
    const thumbUrl = v.hinhAnh || '/static/images/hoanong-placeholder.svg';
    const priceFormatted = Number(v.donGia || 0) > 0
      ? Number(v.donGia).toLocaleString('vi-VN') + 'đ'
      : 'Liên hệ';

    const growthLine = [
      v.thoiGianSinhTruong ? `${v.thoiGianSinhTruong} ngày` : '',
      v.muaVuTrong || ''
    ].filter(Boolean).join(' • ') || '—';

    return `
      <tr class="transition align-middle">
        <td class="px-3 py-2.5 max-w-[300px]">
          <div class="inline-flex items-center gap-2.5 min-w-0 text-left max-w-full">
            <img src="${escGuideHtml(thumbUrl)}" alt="${escGuideHtml(v.tenGiongCay)}" onerror="this.onerror=null;this.src='/static/images/hoanong-placeholder.svg'" class="w-11 h-11 rounded object-cover border border-slate-200 bg-slate-50 shrink-0">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="font-mono text-[10px] font-bold text-slate-400 shrink-0">#GC-${String(v.maGiongCay).padStart(2, '0')}</span>
                <span class="font-heading font-bold text-slate-900 truncate" title="${escGuideHtml(v.tenGiongCay)}">${escGuideHtml(v.tenGiongCay)}</span>
              </div>
              ${v.xuatXu ? `<div class="text-[11px] text-slate-500 truncate mt-0.5">${escGuideHtml(v.xuatXu)}</div>` : ''}
            </div>
          </div>
        </td>
        <td class="px-3 py-2.5 whitespace-nowrap">
          <span class="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-bold">${escGuideHtml(v.tenDanhMuc)}</span>
        </td>
        <td class="px-3 py-2.5 whitespace-nowrap font-bold text-brand-700">${priceFormatted}</td>
        <td class="px-3 py-2.5 max-w-[220px]">
          <div class="text-[11px] font-semibold text-slate-800 line-clamp-1" title="${escGuideHtml(growthLine)}">${escGuideHtml(growthLine)}</div>
        </td>
        <td class="px-3 py-2.5 text-center whitespace-nowrap">
          <span class="px-2 py-0.5 rounded text-[10.5px] font-bold ${v.soLuongDotTrong > 0 ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'bg-slate-100 text-slate-500'}">
            ${v.soLuongDotTrong > 0 ? `${v.soLuongDotTrong} đợt` : 'Chưa có'}
          </span>
        </td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <div class="inline-flex items-center gap-1">
            ${targetGuideId ? `
              <button type="button" onclick="openGuideDetailModal(${targetGuideId})" class="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded text-[11px] font-bold transition" title="Xem chi tiết cẩm nang">
                <i class="fa-solid fa-eye mr-1"></i>Xem
              </button>
            ` : ''}
            <button type="button" onclick="loadVarietyIntoForm(${v.maGiongCay})" class="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-[11px] font-bold transition" title="Sửa giống & cẩm nang">
              <i class="fa-solid fa-pen-to-square mr-1"></i>Sửa
            </button>
            <button type="button" onclick="handleDeleteVariety(${v.maGiongCay})" class="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-bold transition" title="Xóa giống cây">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function handleSaveVariety() {
  const getVal = id => (document.getElementById(id)?.value || '').trim();
  const editId = getVal('varietyEditId');
  const tenGiongCay = getVal('varietyName');
  const priceRaw = parseInt(getVal('varietyPrice') || '30000', 10);
  const donGia = Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : -1;
  const tenTiengAnh = null;
  const tenKhoaHoc = null;
  const nguonDuLieu = getVal('varietyPlantApiSource') || null;
  const maNguonDuLieu = getVal('varietyPlantApiId') || null;
  const duongDanThongSo = getVal('varietySpecSourceUrl');
  const duongDanCamNang = getVal('varietyGuideSourceUrl');
  const duongDanSauBenh = getVal('varietyPestSourceUrl');
  const catSelEl = document.getElementById('varietyCategory');
  const catRawVal = (catSelEl?.value || '').trim();
  const isCreatingNewCat = catRawVal === '__NEW__';
  const selectedCatOpt = catSelEl?.selectedOptions?.[0];
  const tenDanhMucMoi = isCreatingNewCat ? (selectedCatOpt?.dataset?.newCatName || '').trim() || null : null;
  const moTaDanhMucMoi = isCreatingNewCat ? (selectedCatOpt?.dataset?.newCatDesc || '').trim() || null : null;
  const maDanhMuc = isCreatingNewCat ? null : (parseInt(catRawVal || '0', 10) || null);
  const xuatXu = getVal('varietyOrigin') || 'Nông trại Hoa Nông';
  const growingDaysRaw = parseInt(getVal('varietyGrowingDays') || '45', 10);
  const thoiGianSinhTruong = Number.isFinite(growingDaysRaw) && growingDaysRaw > 0 ? growingDaysRaw : 45;
  const muaVuTrong = getVal('varietySeason') || 'Quanh năm';
  const loaiDatPhuHop = getVal('varietySoil') || 'Đất tơi xốp, giàu mùn';
  const nhietDoPhuHop = getVal('varietyTemp') || '20°C - 30°C';
  const dacDiem = getVal('varietyCharacteristics');
  const moTa = dacDiem;
  const hinhAnh = getVal('varietyImageUrl');
  const chuKySong = null;
  const doPhDat = null;
  const anhSang = getVal('varietySunlight') || null;
  const nhuCauNuoc = getVal('varietyWatering') || null;
  const luuYDocTinh = null;
  const tieuDeCamNang = getVal('varietyGuideTitle') || null;
  const moTaNganCamNang = dacDiem ? dacDiem.slice(0, 220) : null;
  const noiDungChiTietCamNang = getVal('varietyGuideDetail') || null;
  const noiDungSauBenh = getVal('varietyGuidePest') || null;

  if (tenGiongCay.length < 2) {
    showToast('Vui lòng nhập tên cây giống (tối thiểu 2 ký tự)!', 'error');
    return;
  }
  if (donGia < 0) {
    showToast('Đơn giá bán phải lớn hơn hoặc bằng 0!', 'error');
    return;
  }
  if ((!maDanhMuc || maDanhMuc <= 0) && !tenDanhMucMoi) {
    showToast('Vui lòng chọn danh mục cây giống hợp lệ!', 'error');
    return;
  }

  const payload = {
    maDanhMuc,
    tenDanhMucMoi,
    moTaDanhMucMoi,
    tenGiongCay,
    donGia,
    tenTiengAnh,
    tenKhoaHoc,
    xuatXu,
    thoiGianSinhTruong,
    muaVuTrong,
    loaiDatPhuHop,
    nhietDoPhuHop,
    dacDiem,
    moTa,
    hinhAnh,
    chuKySong,
    anhSang,
    nhuCauNuoc,
    doPhDat,
    luuYDocTinh,
    nguonDuLieu,
    maNguonDuLieu,
    duongDanThongSo,
    duongDanCamNang,
    duongDanSauBenh,
    tieuDeCamNang,
    moTaNganCamNang,
    noiDungChiTietCamNang,
    noiDungSauBenh
  };

  const staffName = currentUser?.hoTen || 'Kỹ sư Hoa Nông';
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
  const v = VARIETIES.find(item => Number(item.maGiongCay) === Number(varietyId));
  const label = v ? `${v.tenGiongCay} (#GC-${String(v.maGiongCay).padStart(2, '0')})` : `#${varietyId}`;
  const meta = v ? `Danh mục: ${v.tenDanhMuc || '—'} • Xuất xứ: ${v.xuatXu || 'Nông trại Hoa Nông'}` : '';
  const warnings = [
    'Thao tác này sẽ xóa vĩnh viễn hồ sơ cây giống và cẩm nang canh tác liên quan khỏi MySQL, không thể hoàn tác.'
  ];
  if (v && Number(v.soLuongDotTrong) > 0) {
    warnings.unshift(`Cảnh báo: Cây giống này hiện đang có ${v.soLuongDotTrong} đợt cây trồng liên kết — hệ thống sẽ chặn xóa cho đến khi bạn xóa hết cây trồng liên quan trước.`);
  } else {
    warnings.push('Nếu giống này đang được tham chiếu bởi các đợt cây trồng hiện có, hệ thống sẽ tự động ngăn xóa để đảm bảo toàn vẹn dữ liệu.');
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
        const p = Array.isArray(PRODUCTS) ? PRODUCTS.find(item => Number(item.maGiongCay) === Number(v.maGiongCay)) : null;
        return {
          maGiongCay: v.maGiongCay,
          tenGiongCay: v.tenGiongCay,
          soLuongTon: p?.soLuongTon ?? INVENTORY[v.maGiongCay] ?? 0
        };
      })
    : (Array.isArray(PRODUCTS) ? PRODUCTS.map(p => ({ maGiongCay: p.maGiongCay, tenGiongCay: p.tenGiongCay, soLuongTon: p.soLuongTon ?? 0 })) : []);

  if (formSel) {
    const currentVal = formSel.value;
    formSel.innerHTML = `<option value="">-- Chọn cây giống cần trồng --</option>` +
      sourceItems.map(p => `<option value="${p.maGiongCay}">#${p.maGiongCay} - ${escGuideHtml(p.tenGiongCay)} (SL bán: ${p.soLuongTon ?? INVENTORY[p.maGiongCay] ?? 0})</option>`).join('');
    if (currentVal && sourceItems.some(p => String(p.maGiongCay) === String(currentVal))) {
      formSel.value = currentVal;
    } else {
      formSel.value = '';
    }
    handleBatchProductSelectChange();
  }
  if (filterSel) {
    const currentFilter = filterSel.value || 'all';
    filterSel.innerHTML = `<option value="all">Tất cả cây giống</option>` +
      sourceItems.map(p => `<option value="${p.maGiongCay}">${escGuideHtml(p.tenGiongCay)}</option>`).join('');
    filterSel.value = currentFilter;
  }
  const sownInput = document.getElementById('batchSownDate');
  if (sownInput && !sownInput.value) {
    sownInput.value = new Date().toISOString().split('T')[0];
  }
}

function handleBatchProductSelectChange() {
  const prodId = parseInt(document.getElementById('batchProductSelect')?.value);
  const variety = Array.isArray(VARIETIES) ? VARIETIES.find(v => Number(v.maGiongCay) === Number(prodId)) : null;
  const prod = Array.isArray(PRODUCTS) ? PRODUCTS.find(p => Number(p.maGiongCay) === Number(prodId)) : null;
  const priceInput = document.getElementById('batchPrice');
  if (!priceInput) return;
  const unitPrice = Number(variety?.donGia || prod?.giaGoc || prod?.donGia || 0);
  priceInput.value = unitPrice > 0 ? `${unitPrice.toLocaleString('vi-VN')}đ` : 'Chưa đặt giá';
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
  document.getElementById('batchPrice').value = 'Tự động theo giống cây';
  document.getElementById('batchStatus').value = 'DangGieo';
  document.getElementById('batchFormTitle').innerHTML = ` Tạo Cây Trồng Mới`;
  document.getElementById('batchSubmitBtn').innerHTML = ` Lưu Cây Trồng`;
  if (hideCard) {
    document.getElementById('batchFormCard')?.classList.add('hidden');
  }
}

function handleClearBatchForm() {
  populateBatchProductSelects();
  resetBatchForm(false);
  document.getElementById('batchProductSelect')?.focus();
  showToast('Đã xóa trắng dữ liệu trong form đợt cây trồng!', 'info');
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
  const b = BATCHES.find(item => Number(item.maGiongTrong) === Number(batchId));
  if (!b) return;
  document.getElementById('batchEditId').value = b.maGiongTrong;
  populateBatchProductSelects();
  document.getElementById('batchProductSelect').value = b.maGiongCay;
  document.getElementById('batchArea').value = b.khuVucTrong || '';
  document.getElementById('batchSownDate').value = b.ngayGieo || '';
  document.getElementById('batchHarvestDate').value = b.ngayThuHoach || '';
  document.getElementById('batchConsumeDate').value = b.thoiGianTieuThu || '';
  document.getElementById('batchSownQty').value = b.soLuongGieo || 1;
  document.getElementById('batchHarvestQty').value = b.soLuongThuHoach || 0;
  document.getElementById('batchPrice').value = Number(b.donGia || 0) > 0 ? `${Number(b.donGia).toLocaleString('vi-VN')}đ` : 'Chưa đặt giá';
  document.getElementById('batchStatus').value = normalizeBatchStatus(b.trangThai);
  document.getElementById('batchFormTitle').innerHTML = `<i class="fa-solid fa-pen-to-square text-amber-600"></i> Đang Cập Nhật Cây Trồng #${b.maLoHienThi} (${b.tenGiongCay})`;
  document.getElementById('batchSubmitBtn').innerHTML = ` Cập Nhật Cây Trồng #${b.maLoHienThi}`;
  const card = document.getElementById('batchFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function renderCultivationBatches() {
  const listEl = document.getElementById('guideBatchesList');
  if (!listEl) return;

  populateBatchProductSelects();

  const statusFilter = document.getElementById('batchFilterStatus')?.value || 'all';
  const productFilter = document.getElementById('batchFilterProduct')?.value || 'all';
  const batchSearch = (document.getElementById('batchSearchInput')?.value || '').trim().toLowerCase();

  const filtered = BATCHES.filter(b => {
    const normSt = normalizeBatchStatus(b.trangThai);
    const okStatus = statusFilter === 'all' || normSt === statusFilter;
    const okProd = productFilter === 'all' || String(b.maGiongCay) === String(productFilter);
    const hay = `${b.maGiongTrong} ${b.maLoHienThi || ''} ${b.maGiongCay} ${b.tenGiongCay || ''} ${b.khuVucTrong || ''}`.toLowerCase();
    const okSearch = !batchSearch || hay.includes(batchSearch);
    return okStatus && okProd && okSearch;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <tr>
        <td colspan="7" class="p-8 text-center text-xs text-slate-400">
          Chưa có đợt giống trồng nào khớp bộ lọc. Hãy bấm "Thêm giống trồng" trên thanh tiêu đề để tạo mới.
        </td>
      </tr>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(b => {
    const normSt = normalizeBatchStatus(b.trangThai);
    const meta = BATCH_STATUS_META[normSt] || { label: normSt, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
    const priceFormatted = (b.donGia || 0).toLocaleString('vi-VN') + 'đ';
    const totalStock = b.tonKhoHienTai ?? INVENTORY[b.maGiongCay] ?? 0;
    return `
      <tr class="transition align-middle">
        <td class="px-3 py-2.5">
          <div class="inline-flex items-center gap-1.5 max-w-full">
            <span class="font-mono font-extrabold text-[10.5px] px-1.5 py-0.5 rounded bg-slate-900 text-white shrink-0">#${escGuideHtml(b.maLoHienThi)}</span>
            <span class="font-heading font-bold text-slate-900 truncate max-w-[200px]" title="${escGuideHtml(b.tenGiongCay)}">${escGuideHtml(b.tenGiongCay)}</span>
          </div>
        </td>
        <td class="px-3 py-2.5 text-slate-700 max-w-[180px] truncate" title="${escGuideHtml(b.khuVucTrong)}">${escGuideHtml(b.khuVucTrong)}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-xs font-semibold text-slate-700">
          ${escGuideHtml(b.thoiGianTieuThuHienThi || '—')}
        </td>
        <td class="px-3 py-2.5 text-center whitespace-nowrap">
          <span class="font-extrabold text-emerald-700">${totalStock}</span> <span class="text-[10.5px] text-slate-400">bầu</span>
        </td>
        <td class="px-3 py-2.5 text-right font-bold text-amber-800 whitespace-nowrap">${priceFormatted}</td>
        <td class="px-3 py-2.5 whitespace-nowrap">
          <span class="inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-bold border ${meta.cls}">
            ${meta.label}
          </span>
        </td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <div class="inline-flex items-center gap-1">
            <button type="button" onclick="loadBatchIntoForm(${b.maGiongTrong})" class="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition">
              <i class="fa-solid fa-pen-to-square mr-1"></i>Sửa
            </button>
            <button type="button" onclick="handleDeleteCultivationBatch(${b.maGiongTrong})" class="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition" title="Xóa đợt trồng">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function handleSaveCultivationBatch() {
  const editId = document.getElementById('batchEditId').value.trim();
  const maGiongCay = parseInt(document.getElementById('batchProductSelect').value);
  const khuVucTrong = document.getElementById('batchArea').value.trim();
  const ngayGieo = document.getElementById('batchSownDate').value;
  const ngayThuHoach = document.getElementById('batchHarvestDate').value || null;
  const thoiGianTieuThu = document.getElementById('batchConsumeDate').value || null;
  const soLuongGieo = parseInt(document.getElementById('batchSownQty').value);
  const soLuongThuHoach = parseInt(document.getElementById('batchHarvestQty').value) || 0;
  const trangThai = document.getElementById('batchStatus').value;

  if (!maGiongCay || !khuVucTrong || !ngayGieo) {
    showToast('Vui lòng chọn giống cây, nhập khu vực trồng và ngày gieo!', 'error');
    return;
  }
  if (!soLuongGieo || soLuongGieo <= 0) {
    showToast('Số lượng gieo phải lớn hơn 0!', 'error');
    return;
  }
  if (soLuongThuHoach < 0) {
    showToast('Số lượng thu hoạch / bán không được nhỏ hơn 0!', 'error');
    return;
  }
  if (ngayThuHoach && ngayThuHoach < ngayGieo) {
    showToast('Ngày thu hoạch không được nhỏ hơn ngày gieo!', 'error');
    return;
  }
  if (thoiGianTieuThu && ngayThuHoach && thoiGianTieuThu < ngayThuHoach) {
    showToast('Hạn tiêu thụ không được nhỏ hơn ngày thu hoạch!', 'error');
    return;
  }

  const payload = { maGiongCay, khuVucTrong, ngayGieo, ngayThuHoach, thoiGianTieuThu, soLuongGieo, soLuongThuHoach, trangThai };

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
  const b = BATCHES.find(item => Number(item.maGiongTrong) === Number(batchId));
  if (!b) return;
  const meta = `Khu vực: ${b.khuVucTrong || '—'} • SL thu hoạch/bán: ${(b.soLuongThuHoach || 0).toLocaleString('vi-VN')} • Trạng thái: ${(BATCH_STATUS_META[b.trangThai]?.label || b.trangThai)}`;
  const warnings = [
    'Hành động này sẽ xóa vĩnh viễn đợt cây trồng khỏi bảng GiongTrong và không thể khôi phục.'
  ];
  if ((b.trangThai === 'DangBan' || b.trangThai === 'DaThuHoach') && (b.soLuongThuHoach || 0) > 0) {
    warnings.unshift(`Cảnh báo: Đợt cây trồng này đang mở bán ${b.soLuongThuHoach.toLocaleString('vi-VN')} cây — sau khi xóa, số lượng mở bán trên cửa hàng sẽ giảm tương ứng.`);
  }
  warnings.push('Nếu đợt cây trồng này đã có đơn hàng hoặc đánh giá liên kết, hệ thống sẽ chặn xóa để bảo vệ lịch sử giao dịch.');

  const confirmed = await showDeleteConfirmModal({
    title: 'Xác nhận xóa cây trồng?',
    targetLabel: `#${b.maLoHienThi} — ${b.tenGiongCay}`,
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
      BATCHES = BATCHES.filter(item => Number(item.maGiongTrong) !== Number(batchId));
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

let _guideAnalyticsData = null;

async function loadGuideAnalytics(showRefreshToast = false) {
  populateVarietyCategorySelects();
  const kpiEl = document.getElementById('guideAnalyticsKpiCards');
  if (!kpiEl) return;
  if (!isApiConnected) {
    kpiEl.innerHTML = `<div class="col-span-full p-4 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-800 font-semibold">Vui lòng kết nối máy chủ Backend để xem thống kê canh tác.</div>`;
    return;
  }

  const daysVal = document.getElementById('guideStatsDaysFilter')?.value || 'all';
  const catVal = document.getElementById('guideStatsCategoryFilter')?.value || 'all';
  const params = new URLSearchParams();
  if (daysVal !== 'all') params.set('days', daysVal);
  if (catVal !== 'all') params.set('category', catVal);
  const qs = params.toString() ? `?${params.toString()}` : '';

  try {
    const res = await fetch(`${API_BASE}/api/guides/analytics${qs}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Không thể tải dữ liệu thống kê canh tác!', 'error');
      return;
    }
    _guideAnalyticsData = data;
    renderGuideAnalytics(data);
    if (showRefreshToast) {
      showToast('Đã cập nhật số liệu thống kê canh tác mới nhất!', 'success');
    }
  } catch (e) {
    showToast('Lỗi kết nối khi tải thống kê canh tác!', 'error');
  }
}

function jumpToEditBatchFromAnalytics(batchId) {
  switchSubTab('guide', 'batches');
  renderCultivationBatches();
  setTimeout(() => loadBatchIntoForm(batchId), 80);
}

function renderGuideAnalytics(data) {
  const kpi = data?.kpi || {};
  const alerts = Array.isArray(data?.cayQuaHanVaSapHetHan) ? data.cayQuaHanVaSapHetHan : [];
  const best = Array.isArray(data?.banChayNhat) ? data.banChayNhat : [];
  const slow = Array.isArray(data?.banChamNhat) ? data.banChamNhat : [];

  const kpiEl = document.getElementById('guideAnalyticsKpiCards');
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="p-3.5 rounded-md bg-white border border-slate-200 shadow-2xs">
        <div class="text-[11px] font-semibold text-slate-500">Đợt đang bán / Tổng tồn</div>
        <div class="mt-1 flex items-baseline gap-2">
          <span class="font-heading font-extrabold text-xl text-brand-700">${(kpi.dotDangBan || 0).toLocaleString('vi-VN')} đợt</span>
          <span class="text-xs font-bold text-slate-600">• ${(kpi.tongTonHienTai || 0).toLocaleString('vi-VN')} bầu</span>
        </div>
        <div class="text-[10.5px] text-slate-400 mt-0.5">Trên tổng ${kpi.tongGiongCay || 0} giống cây</div>
      </div>

      <div class="p-3.5 rounded-md bg-rose-50/80 border border-rose-200 shadow-2xs">
        <div class="text-[11px] font-semibold text-rose-700">Quá hạn &amp; Sắp hết hạn</div>
        <div class="mt-1 flex items-baseline gap-2">
          <span class="font-heading font-extrabold text-xl text-rose-700">${kpi.dotQuaHan || 0} quá hạn</span>
          <span class="text-xs font-bold text-amber-700">• ${kpi.dotSapHetHan || 0} sắp hạn</span>
        </div>
        <div class="text-[10.5px] text-rose-600 mt-0.5">Tổng ${(kpi.tongBauRuiRo || 0).toLocaleString('vi-VN')} bầu tồn kẹt / rủi ro</div>
      </div>

      <div class="p-3.5 rounded-md bg-emerald-50/80 border border-emerald-200 shadow-2xs">
        <div class="text-[11px] font-semibold text-emerald-700">Tổng đã bán / Tiêu thụ</div>
        <div class="mt-1 flex items-baseline gap-2">
          <span class="font-heading font-extrabold text-xl text-emerald-800">${(kpi.tongDaBan || 0).toLocaleString('vi-VN')} bầu</span>
          <span class="text-xs font-bold text-emerald-700">• ${kpi.tiLeTieuThuChung || 0}%</span>
        </div>
        <div class="text-[10.5px] text-emerald-600 mt-0.5">Tính trên các đơn hàng hợp lệ</div>
      </div>

      <div class="p-3.5 rounded-md bg-amber-50/80 border border-amber-200 shadow-2xs">
        <div class="text-[11px] font-semibold text-amber-800">Cần chú ý chọn giống</div>
        <div class="mt-1 flex items-baseline gap-2">
          <span class="font-heading font-extrabold text-xl text-amber-800">${kpi.giongCanGieoGap || 0} gieo gấp</span>
          <span class="text-xs font-bold text-slate-600">• ${kpi.giongBanCham || 0} bán chậm</span>
        </div>
        <div class="text-[10.5px] text-amber-700 mt-0.5">Cân đối đợt gieo tiếp theo</div>
      </div>
    `;
  }

  const alertsCountEl = document.getElementById('guideAnalyticsAlertsCount');
  if (alertsCountEl) alertsCountEl.textContent = `${alerts.length} đợt`;
  const alertsBody = document.getElementById('guideAnalyticsAlertsBody');
  if (alertsBody) {
    if (alerts.length === 0) {
      alertsBody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-xs text-slate-400">Không có đợt cây nào quá hạn hoặc sắp hết hạn trong 7 ngày tới.</td></tr>`;
    } else {
      alertsBody.innerHTML = alerts.map(a => {
        const isExpired = a.mucDo === 'qua_han';
        const statusBadge = isExpired
          ? `<span class="inline-flex items-center px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10.5px] font-bold">Quá hạn ${Math.abs(a.soNgayConLai || 0)} ngày</span>`
          : `<span class="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[10.5px] font-bold">Còn ${a.soNgayConLai} ngày</span>`;
        return `
          <tr class="align-middle">
            <td class="px-3 py-2">
              <div class="flex items-center gap-1.5">
                <span class="font-mono font-extrabold text-[10.5px] px-1.5 py-0.5 rounded bg-slate-900 text-white shrink-0">#${escGuideHtml(a.maLoHienThi)}</span>
                <span class="font-bold text-slate-900">${escGuideHtml(a.tenGiongCay)}</span>
              </div>
            </td>
            <td class="px-3 py-2 text-slate-700">${escGuideHtml(a.khuVucTrong || '—')}</td>
            <td class="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">${escGuideHtml(a.thoiGianTieuThuHienThi)}</td>
            <td class="px-3 py-2 whitespace-nowrap">${statusBadge}</td>
            <td class="px-3 py-2 font-bold ${a.soLuongTonKet > 0 ? 'text-rose-700' : 'text-slate-400'} whitespace-nowrap">${(a.soLuongTonKet || 0).toLocaleString('vi-VN')} bầu</td>
            <td class="px-3 py-2 whitespace-nowrap">
              <button type="button" onclick="jumpToEditBatchFromAnalytics(${a.maGiongTrong})" class="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition">
                Xử lý đợt
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  const bestCountEl = document.getElementById('guideAnalyticsBestCount');
  if (bestCountEl) bestCountEl.textContent = `${best.length} giống`;
  const bestBody = document.getElementById('guideAnalyticsBestBody');
  if (bestBody) {
    if (best.length === 0) {
      bestBody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-xs text-slate-400">Chưa có dữ liệu đơn bán trong khoảng thời gian đã chọn.</td></tr>`;
    } else {
      bestBody.innerHTML = best.map((item, idx) => {
        const recCls = item.loaiKhuyenNghi === 'urgent'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : item.loaiKhuyenNghi === 'good'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-slate-100 text-slate-700 border-slate-200';
        return `
          <tr class="align-middle">
            <td class="px-3 py-2">
              <div class="flex items-center gap-1.5">
                <span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">#${idx + 1}</span>
                <span class="font-bold text-slate-900">${escGuideHtml(item.tenGiongCay)}</span>
              </div>
            </td>
            <td class="px-3 py-2 text-slate-600 whitespace-nowrap">${escGuideHtml(item.tenDanhMuc)}</td>
            <td class="px-3 py-2 font-bold text-brand-700 whitespace-nowrap">${Number(item.donGia || 0).toLocaleString('vi-VN')}đ</td>
            <td class="px-3 py-2 font-extrabold text-emerald-700 whitespace-nowrap">${(item.soLuongDaBan || 0).toLocaleString('vi-VN')} bầu</td>
            <td class="px-3 py-2 font-semibold ${item.tonKhoHienTai <= 15 ? 'text-rose-700 font-bold' : 'text-slate-700'} whitespace-nowrap">${(item.tonKhoHienTai || 0).toLocaleString('vi-VN')} bầu</td>
            <td class="px-3 py-2 font-bold text-slate-800 whitespace-nowrap">${item.tiLeTieuThu || 0}%</td>
            <td class="px-3 py-2 whitespace-nowrap">
              <span class="inline-flex items-center px-2 py-0.5 rounded border text-[10.5px] font-bold ${recCls}">${escGuideHtml(item.khuyenNghi)}</span>
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  const slowCountEl = document.getElementById('guideAnalyticsSlowCount');
  if (slowCountEl) slowCountEl.textContent = `${slow.length} giống`;
  const slowBody = document.getElementById('guideAnalyticsSlowBody');
  if (slowBody) {
    if (slow.length === 0) {
      slowBody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-xs text-slate-400">Tất cả các giống đang tiêu thụ ổn định, không có giống tồn đọng đáng lo ngại.</td></tr>`;
    } else {
      slowBody.innerHTML = slow.map(item => {
        const recCls = item.loaiKhuyenNghi === 'danger'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : item.loaiKhuyenNghi === 'warn'
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : 'bg-slate-100 text-slate-600 border-slate-200';
        return `
          <tr class="align-middle">
            <td class="px-3 py-2 font-bold text-slate-900">${escGuideHtml(item.tenGiongCay)}</td>
            <td class="px-3 py-2 text-slate-600 whitespace-nowrap">${escGuideHtml(item.tenDanhMuc)}</td>
            <td class="px-3 py-2 font-bold text-brand-700 whitespace-nowrap">${Number(item.donGia || 0).toLocaleString('vi-VN')}đ</td>
            <td class="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">${(item.soLuongDaBan || 0).toLocaleString('vi-VN')} bầu</td>
            <td class="px-3 py-2 font-bold text-amber-800 whitespace-nowrap">${(item.tonKhoHienTai || 0).toLocaleString('vi-VN')} bầu</td>
            <td class="px-3 py-2 font-bold ${item.soDotQuaHan > 0 ? 'text-rose-700' : 'text-slate-400'} whitespace-nowrap">${item.soDotQuaHan || 0} đợt</td>
            <td class="px-3 py-2 whitespace-nowrap">
              <span class="inline-flex items-center px-2 py-0.5 rounded border text-[10.5px] font-bold ${recCls}">${escGuideHtml(item.khuyenNghi)}</span>
            </td>
          </tr>
        `;
      }).join('');
    }
  }
}

