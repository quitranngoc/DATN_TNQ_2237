// ================= HOMEPAGE PUBLIC RENDERING (ARTICLES, GUIDES, REVIEWS) =================
function renderArticles() {
  const container = document.getElementById('articlesGrid');
  if (!container) return;

  container.innerHTML = ARTICLES.map(a => `
    <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col sm:flex-row gap-4">
      <img src="${a.thumbnail}" alt="${a.title}" class="w-full sm:w-36 h-32 rounded-xl object-cover flex-shrink-0">
      <div class="flex-1 flex flex-col justify-between">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 uppercase tracking-wider">${a.category}</span>
            <span class="text-[10px] text-slate-400">• ${a.publishedAt}</span>
          </div>
          <h4 class="font-heading font-bold text-slate-900 text-sm line-clamp-2 hover:text-brand-700 transition cursor-pointer leading-snug" onclick="openArticleModal(${a.id})">
            ${a.title}
          </h4>
          <p class="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
            ${a.summary}
          </p>
        </div>
        <div class="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
          <span class="text-slate-400"><i class="fa-regular fa-eye"></i> ${a.views} lượt đọc</span>
          <button onclick="openArticleModal(${a.id})" class="text-brand-700 font-bold hover:underline flex items-center gap-1">
            Đọc toàn bộ 
          </button>
        </div>
      </div>
    </div>
  `).join('');
}

// ================= FULL-SCREEN ARTICLE READER (ĐỌC BÁO TOÀN MÀN HÌNH + SIDEBAR) =================
let articleReaderState = { currentId: null, fromAdmin: false };

function getArticleReaderPool() {
  if (articleReaderState.fromAdmin && Array.isArray(ADMIN_ARTICLES) && ADMIN_ARTICLES.length > 0) {
    return ADMIN_ARTICLES;
  }
  return Array.isArray(ARTICLES) ? ARTICLES : [];
}

function getFilteredReaderArticles() {
  const pool = getArticleReaderPool();
  const q = (document.getElementById('articleSidebarSearch')?.value || '').trim().toLowerCase();
  const cat = document.getElementById('articleSidebarCategory')?.value || 'all';
  return pool.filter(item => {
    const okCat = cat === 'all' || (item.category || 'Tin tức') === cat;
    const hay = `${item.title || ''} ${item.category || ''} ${item.summary || ''} ${item.sourceName || ''}`.toLowerCase();
    return okCat && (!q || hay.includes(q));
  });
}

function toggleArticleReaderSidebar(show) {
  const sidebar = document.getElementById('articleReaderSidebar');
  const backdrop = document.getElementById('articleMobileSidebarBackdrop');
  if (!sidebar) return;
  if (show) {
    sidebar.classList.remove('-translate-x-full');
    backdrop?.classList.remove('hidden');
  } else {
    sidebar.classList.add('-translate-x-full');
    backdrop?.classList.add('hidden');
  }
}

function populateArticleReaderCategories() {
  const sel = document.getElementById('articleSidebarCategory');
  if (!sel) return;
  const pool = getArticleReaderPool();
  const prev = sel.value || 'all';
  const cats = Array.from(new Set(pool.map(a => a.category || 'Tin tức')));
  sel.innerHTML = `<option value="all">Tất cả chuyên mục (${pool.length})</option>` +
    cats.map(c => `<option value="${escGuideHtml(c)}">${escGuideHtml(c)}</option>`).join('');
  if (Array.from(sel.options).some(o => o.value === prev)) {
    sel.value = prev;
  }
}

function renderArticleReaderSidebar() {
  const listEl = document.getElementById('articleSidebarList');
  const countEl = document.getElementById('articleSidebarCount');
  if (!listEl) return;

  const pool = getArticleReaderPool();
  const filtered = getFilteredReaderArticles();

  if (countEl) {
    countEl.textContent = `${filtered.length}/${pool.length} bài viết${articleReaderState.fromAdmin ? ' (Quản trị)' : ''}`;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="p-6 text-center rounded-2xl bg-white border border-dashed border-slate-300 text-xs text-slate-400">
        Không tìm thấy bài viết nào khớp bộ lọc.
      </div>
    `;
    updateArticleReaderNavButtons();
    return;
  }

  listEl.innerHTML = filtered.map(item => {
    const isCurrent = Number(item.id) === Number(articleReaderState.currentId);
    const isPending = item.status === 'ChoDuyet';
    const isRejected = item.status === 'TuChoi';
    return `
      <button type="button" onclick="openArticleModal(${item.id})"
        class="w-full text-left p-2.5 rounded-2xl border transition flex items-start gap-2.5 ${
          isCurrent
            ? 'bg-emerald-50/90 border-brand-500 border-l-4 shadow-xs'
            : 'bg-white border-slate-200/80 hover:border-brand-300 hover:bg-slate-50/80'
        }">
        <img src="${escGuideHtml(resolveUploadedImageUrl(item.thumbnail))}" alt="${escGuideHtml(item.title)}"
          class="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-100"
          onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=200&q=80';">
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex items-center gap-1 flex-wrap">
            ${isCurrent ? `<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-brand-600 text-white uppercase">Đang đọc</span>` : ''}
            ${isPending ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">Chờ duyệt</span>` : ''}
            ${isRejected ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">Từ chối</span>` : ''}
            <span class="text-[10px] font-bold text-brand-700 truncate">${escGuideHtml(item.category || 'Tin tức')}</span>
          </div>
          <p class="font-heading font-bold text-xs ${isCurrent ? 'text-brand-900' : 'text-slate-800'} line-clamp-2 leading-snug">
            ${escGuideHtml(item.title)}
          </p>
          <span class="text-[10px] text-slate-400 block">${escGuideHtml(item.publishedAt || '')}</span>
        </div>
      </button>
    `;
  }).join('');

  updateArticleReaderNavButtons();
}

function updateArticleReaderNavButtons() {
  const list = getFilteredReaderArticles();
  const idx = list.findIndex(item => Number(item.id) === Number(articleReaderState.currentId));
  const prevBtn = document.getElementById('articlePrevBtn');
  const nextBtn = document.getElementById('articleNextBtn');
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx === -1 || idx >= list.length - 1;
}

function navigateArticleReader(delta) {
  const list = getFilteredReaderArticles();
  const idx = list.findIndex(item => Number(item.id) === Number(articleReaderState.currentId));
  if (idx === -1) return;
  const target = list[idx + delta];
  if (target) openArticleModal(target.id);
}

async function approveCurrentReaderArticle() {
  if (!articleReaderState.currentId) return;
  await handleAdminChangeArticleStatus(articleReaderState.currentId, 'HienThi');
  openArticleModal(articleReaderState.currentId, true);
}

function openArticleModal(articleId, fromAdmin = null) {
  if (fromAdmin !== null) {
    articleReaderState.fromAdmin = Boolean(fromAdmin);
    const searchInp = document.getElementById('articleSidebarSearch');
    const catSel = document.getElementById('articleSidebarCategory');
    if (searchInp) searchInp.value = '';
    if (catSel) catSel.value = 'all';
  } else if (document.getElementById('articleDetailModalBackdrop')?.classList.contains('hidden')) {
    articleReaderState.fromAdmin = false;
  }

  const pool = getArticleReaderPool();
  const a = pool.find(item => Number(item.id) === Number(articleId))
    || ARTICLES.find(item => Number(item.id) === Number(articleId))
    || (Array.isArray(ADMIN_ARTICLES) ? ADMIN_ARTICLES.find(item => Number(item.id) === Number(articleId)) : null);
  if (!a) return;

  articleReaderState.currentId = a.id;
  a.views = (a.views || 0) + 1;

  populateArticleReaderCategories();
  renderArticleReaderSidebar();

  // Top bar metadata & approve shortcut for Admin
  const topCat = document.getElementById('articleReaderTopCategory');
  const topTitle = document.getElementById('articleReaderTopTitle');
  const approveBtn = document.getElementById('articleReaderApproveBtn');
  if (topCat) topCat.textContent = a.category || 'Tin tức';
  if (topTitle) topTitle.textContent = a.title || '';
  if (approveBtn) {
    const showApprove = articleReaderState.fromAdmin && a.status === 'ChoDuyet';
    approveBtn.classList.toggle('hidden', !showApprove);
  }

  const rawLines = (a.content || '')
    .split(/\n+/)
    .map(line => line.trim())
    .filter(Boolean);

  const bodyLines = a.sourceUrl
    ? rawLines.filter(line =>
        line !== '---' &&
        !line.startsWith('Nguồn tham khảo:') &&
        !line.startsWith('Đường dẫn bài gốc:')
      )
    : rawLines;

  const wordCount = bodyLines.join(' ').split(/\s+/).filter(Boolean).length;
  const readMinutes = Math.max(1, Math.round(wordCount / 180));

  const formattedBody = bodyLines
    .map(line => {
      if (line.startsWith('▸') || line.startsWith('•')) {
        return `<h4 class="font-heading font-extrabold text-lg sm:text-xl text-brand-800 pt-4 flex items-center gap-2">${escGuideHtml(line)}</h4>`;
      }
      if (line === '---') return `<hr class="border-slate-200 my-4">`;
      return `<p class="text-[15px] sm:text-base text-slate-700 leading-8">${escGuideHtml(line)}</p>`;
    })
    .join('');

  const relProds = Array.isArray(a.relatedProducts) ? a.relatedProducts : [];
  const relatedHtml = relProds.length > 0 ? `
    <div class="mt-8 p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-emerald-50/90 to-white border border-emerald-200 shadow-xs space-y-4">
      <div class="flex items-center justify-between gap-2">
        <h4 class="font-heading font-extrabold text-base text-emerald-950 flex items-center gap-2">
          Sản Phẩm / Cây Giống Liên Quan Trong Bài Viết
        </h4>
        <span class="text-xs font-bold text-brand-700 bg-white px-3 py-0.5 rounded-full border border-emerald-200">${relProds.length} gợi ý</span>
      </div>
      <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        ${relProds.map(p => `
          <div class="p-3.5 rounded-2xl bg-white border border-emerald-100 hover:border-brand-300 hover:shadow-md flex flex-col justify-between gap-3 transition">
            <div class="flex items-center gap-3 min-w-0">
              <img src="${escGuideHtml(resolveUploadedImageUrl(p.image))}" alt="${escGuideHtml(p.name)}" class="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-100" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
              <div class="min-w-0">
                <p class="font-bold text-xs sm:text-sm text-slate-900 line-clamp-2 leading-snug">${escGuideHtml(p.name)}</p>
                <p class="text-xs font-extrabold text-brand-700 mt-1">${formatVND(p.price)}</p>
              </div>
            </div>
            <button type="button" onclick="closeArticleModal(); closeRoleModal(); openQuickView(${p.id});" class="w-full py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-xs transition flex items-center justify-center gap-1.5">
              <i class="fa-solid fa-bag-shopping text-[11px]"></i> Xem chi tiết &amp; Đặt mua
            </button>
          </div>
        `).join('')}
      </div>
    </div>
  ` : '';

  const sourceBoxHtml = a.sourceUrl ? `
    <div class="mt-6 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center shrink-0">
          <i class="fa-solid fa-rss"></i>
        </div>
        <div class="min-w-0">
          <span class="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">Nguồn tham khảo &amp; Bản quyền</span>
          <strong class="text-slate-800 truncate block text-xs sm:text-sm">${escGuideHtml(a.sourceName || 'Báo chí nông nghiệp')}</strong>
        </div>
      </div>
      <a href="${escGuideHtml(a.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="px-4 py-2 rounded-xl bg-white hover:bg-brand-50 text-brand-700 border border-brand-200 font-bold text-xs transition flex items-center gap-1.5 shrink-0">
        Đọc bài gốc 
      </a>
    </div>
  ` : '';

  // Thẻ điều hướng Bài trước / Bài tiếp theo ở cuối bài
  const filteredList = getFilteredReaderArticles();
  const curIdx = filteredList.findIndex(item => Number(item.id) === Number(a.id));
  const prevArt = curIdx > 0 ? filteredList[curIdx - 1] : null;
  const nextArt = (curIdx !== -1 && curIdx < filteredList.length - 1) ? filteredList[curIdx + 1] : null;
  const bottomNavHtml = (prevArt || nextArt) ? `
    <div class="mt-8 pt-6 border-t border-slate-200 grid sm:grid-cols-2 gap-3">
      ${prevArt ? `
        <button type="button" onclick="openArticleModal(${prevArt.id})" class="p-4 rounded-2xl bg-white hover:bg-emerald-50/60 border border-slate-200 hover:border-brand-300 text-left transition group">
          <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
            <i class="fa-solid fa-arrow-left text-brand-600"></i> Bài viết trước
          </span>
          <p class="font-heading font-bold text-xs sm:text-sm text-slate-800 group-hover:text-brand-800 line-clamp-2">${escGuideHtml(prevArt.title)}</p>
        </button>
      ` : `<div></div>`}
      ${nextArt ? `
        <button type="button" onclick="openArticleModal(${nextArt.id})" class="p-4 rounded-2xl bg-white hover:bg-emerald-50/60 border border-slate-200 hover:border-brand-300 text-right transition group">
          <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-end gap-1 mb-1">
            Bài viết tiếp theo 
          </span>
          <p class="font-heading font-bold text-xs sm:text-sm text-slate-800 group-hover:text-brand-800 line-clamp-2">${escGuideHtml(nextArt.title)}</p>
        </button>
      ` : `<div></div>`}
    </div>
  ` : '';

  const contentEl = document.getElementById('articleModalContent');
  contentEl.innerHTML = `
    <div class="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
      <!-- Ảnh bìa lớn -->
      <div class="relative w-full h-64 sm:h-80 lg:h-96 bg-slate-900 overflow-hidden">
        <img src="${escGuideHtml(resolveUploadedImageUrl(a.thumbnail))}" alt="${escGuideHtml(a.title)}" class="w-full h-full object-cover block" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=1000&q=80';">
        <div class="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent"></div>
        <div class="absolute bottom-5 left-6 right-6 sm:left-10 sm:right-10 flex items-center gap-2 flex-wrap">
          <span class="text-xs font-bold px-3.5 py-1 rounded-full bg-brand-600 text-white uppercase tracking-wider shadow">${escGuideHtml(a.category)}</span>
          ${a.status === 'ChoDuyet' ? `<span class="text-xs font-bold px-3 py-1 rounded-full bg-amber-400 text-slate-950 shadow">Bản xem trước (Chờ duyệt)</span>` : ''}
        </div>
      </div>

      <!-- Nội dung bài báo chuẩn tạp chí -->
      <div class="px-6 py-7 sm:px-10 sm:py-9 space-y-6">
        <div class="space-y-3">
          <h1 class="font-heading font-extrabold text-2xl sm:text-3xl lg:text-[32px] text-slate-900 leading-snug tracking-tight">
            ${escGuideHtml(a.title)}
          </h1>
          <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 pb-4 border-b border-slate-200">
            <span class="flex items-center gap-1.5">${escGuideHtml(a.publishedAt)}</span>
            <span class="flex items-center gap-1.5">~${readMinutes} phút đọc</span>
            <span class="flex items-center gap-1.5"><i class="fa-regular fa-eye text-slate-400"></i> ${(a.views || 0).toLocaleString('vi-VN')} lượt xem</span>
          </div>
        </div>

        <!-- Sapo mở đầu -->
        <div class="p-4 sm:p-5 bg-emerald-50/60 rounded-2xl border-l-4 border-brand-600 text-[15px] sm:text-base font-semibold text-slate-800 leading-relaxed">
          ${escGuideHtml(a.summary)}
        </div>

        <!-- Thân bài -->
        <article class="space-y-4">
          ${formattedBody}
        </article>

        ${sourceBoxHtml}
        ${relatedHtml}
        ${bottomNavHtml}
      </div>
    </div>
  `;

  const scrollBox = document.getElementById('articleModalScrollBox');
  if (scrollBox) scrollBox.scrollTop = 0;
  toggleArticleReaderSidebar(false);
  // Nếu mở bài báo từ ngoài trang chủ -> đóng các trang toàn màn hình khác; nếu mở từ Admin duyệt bài -> giữ Workspace phía sau để quay lại
  if (!articleReaderState.fromAdmin) {
    closeAllFullPageViews('articleDetailModalBackdrop');
  } else {
    document.getElementById('quickViewBackdrop')?.classList.add('hidden');
  }
  syncSiteTopShellOffset();
  document.getElementById('articleDetailModalBackdrop').classList.remove('hidden');
  syncBodyScrollLock();
  if (typeof pushAppRoute === 'function') {
    pushAppRoute(`/bai-viet/${article.id}${articleReaderState.fromAdmin ? '?admin=1' : ''}`);
  }
}

function closeArticleModal() {
  document.getElementById('articleDetailModalBackdrop').classList.add('hidden');
  toggleArticleReaderSidebar(false);
  syncBodyScrollLock();
  if (typeof pushAppRoute === 'function') {
    const roleOpen = !document.getElementById('roleCenterModalBackdrop')?.classList.contains('hidden');
    if (roleOpen && typeof currentActiveRole !== 'undefined') {
      const tab = (typeof WORKSPACE_ACTIVE_TABS !== 'undefined' && WORKSPACE_ACTIVE_TABS[currentActiveRole]) || 'articles';
      pushAppRoute(`/phan-he/${currentActiveRole}/${tab}`);
    } else {
      pushAppRoute('/');
    }
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !_deleteConfirmResolver) {
    const readerOpen = !document.getElementById('articleDetailModalBackdrop')?.classList.contains('hidden');
    if (readerOpen) closeArticleModal();
  }
});

function openProductGuideModal(productId) {
  const prod = PRODUCTS.find(p => String(p.id) === String(productId));
  if (!prod) return;

  let guide = GUIDES.find(g => (g.productId && String(g.productId) === String(productId)) || String(g.id) === String(productId));
  if (!guide) {
    guide = GUIDES.find(g => g.plantName && prod.name && (g.plantName.toLowerCase().includes(prod.name.toLowerCase()) || prod.name.toLowerCase().includes(g.plantName.toLowerCase())));
  }

  if (!guide) {
    guide = {
      id: 9000 + Number(productId),
      productId: prod.id,
      plantName: prod.name,
      scientificName: `${prod.name} (Chuẩn F1 Đầu Dòng)`,
      category: prod.category,
      growingPeriod: "Sinh trưởng nhanh, năng suất cao, tỷ lệ nảy mầm >98%",
      soilType: "Đất thịt nhẹ, tơi xốp, giàu mùn hữu cơ, thoát nước tốt (pH 5.5 - 6.8)",
      climate: "Thích hợp khí hậu nhiệt đới gió mùa tại Việt Nam",
      watering: "Tưới giữ ẩm 1-2 lần/ngày khi mới xuống bầu giống",
      guideSummary: `${prod.description} Bầu cây giống chuẩn rễ cám khỏe mạnh, khả năng thích nghi cao, bảo hành chuẩn giống F1.`,
      guideDetail: "1. Chuẩn bị giá thể tơi xốp, bón lót phân chuồng hoai mục và lân nung chảy. 2. Nhẹ nhàng rạch bỏ túi bầu ươm tránh tổn thương rễ non. 3. Đặt cây giống thẳng đứng, lấp đất ngang cổ rễ và nén nhẹ xung quanh. 4. Cắm cọc chéo cố định thân chống gió lay và che lưới 50% trong 5-7 ngày đầu.",
      pestManagement: "Sử dụng chế phẩm sinh học Trichoderma định kỳ tưới gốc; bẫy dính vàng phòng ngừa bọ trĩ và ruồi đục lá.",
      updatedBy: "Kỹ sư Giống Cây Hoa Nông",
      updatedAt: "Tháng 03/2026"
    };
    GUIDES.push(guide);
  }

  openGuideDetailModal(guide.id);
}

function showGuideDetailPanel(heading = 'Chi Tiết Cây Giống & Cẩm Nang', parentLabel = '') {
  const modal = document.getElementById('guideDetailModalBackdrop');
  if (!modal) return;
  if (typeof syncSiteTopShellOffset === 'function') syncSiteTopShellOffset();

  // Nếu đang mở trong Workspace (Đơn hàng / Cây giống & Cẩm nang) -> gắn lg:left-72 để giữ nguyên thanh chức năng bên trái
  const roleOpen = !document.getElementById('roleCenterModalBackdrop')?.classList.contains('hidden');
  modal.classList.toggle('lg:left-72', roleOpen);
  modal.classList.toggle('left-0', true);

  const headingEl = document.getElementById('guidePanelHeading');
  const bcEl = document.getElementById('guidePanelBreadcrumb');
  const parentEl = document.getElementById('guidePanelBreadcrumbParent');
  if (headingEl) headingEl.textContent = heading;
  if (bcEl) bcEl.textContent = heading;
  if (parentEl) {
    const activeTabText = document.getElementById('workspaceBreadcrumbTab')?.textContent?.trim();
    parentEl.textContent = parentLabel || (roleOpen && activeTabText ? activeTabText : 'Cẩm nang Hoa Nông');
  }

  const scrollBox = document.getElementById('guideModalScrollBox');
  if (scrollBox) scrollBox.scrollTop = 0;

  modal.classList.remove('hidden');
  if (typeof syncBodyScrollLock === 'function') syncBodyScrollLock();
}

function _pushGuideRoute(guideId, orderId) {
  if (typeof pushAppRoute !== 'function' || !guideId) return;
  const roleOpen = !document.getElementById('roleCenterModalBackdrop')?.classList.contains('hidden');
  const q = orderId ? `?order=${encodeURIComponent(orderId)}` : '';
  if (roleOpen && typeof currentActiveRole !== 'undefined') {
    const tab = (typeof WORKSPACE_ACTIVE_TABS !== 'undefined' && WORKSPACE_ACTIVE_TABS[currentActiveRole]) || 'plants';
    pushAppRoute(`/phan-he/${currentActiveRole}/${tab}/cam-nang/${guideId}${q}`);
  } else {
    pushAppRoute(`/cam-nang/${guideId}${q}`);
  }
}

function openGuideDetailModal(guideId, orderId) {
  const g = GUIDES.find(item => item.id === guideId);
  if (!g) return;

  const modal = document.getElementById('guideDetailModalBackdrop');
  const contentEl = document.getElementById('guideModalContent');
  if (!modal || !contentEl) return;

  const prodId = g.productId || g.id;
  const isStaffOrAdmin = currentUser && (currentUser.role === 'admin' || currentUser.role === 'guide');
  const parentLabel = orderId ? `Đơn hàng #${orderId}` : '';

  // 1. Staff / Admin preview mode
  if (isStaffOrAdmin) {
    renderFullGuideContent(g, null, true);
    showGuideDetailPanel(g.plantName || 'Chi Tiết Cây Giống & Cẩm Nang', parentLabel);
    _pushGuideRoute(g.id, orderId);
    return;
  }

  // 2. Unauthenticated / Guest: Strictly Block
  if (!currentUser) {
    showAccessDeniedModal(g, 'guest');
    showGuideDetailPanel(g.plantName || 'Chi Tiết Cẩm Nang', parentLabel);
    _pushGuideRoute(g.id, orderId);
    return;
  }

  // 3. Logged-in buyer: Find order belonging to THIS user
  let customerOrder = null;
  if (orderId) {
    customerOrder = ORDERS.find(o => o.orderId === orderId && String(o.customerId) === String(currentUser.id));
  } else {
    customerOrder = findUserLatestOrderForProduct(prodId);
  }

  // If user has never ordered this plant
  if (!customerOrder) {
    showAccessDeniedModal(g, 'not_purchased');
    showGuideDetailPanel(g.plantName || 'Chi Tiết Cẩm Nang', parentLabel);
    _pushGuideRoute(g.id, orderId);
    return;
  }

  // Strictly check payment & confirmation rule
  if (!isOrderGuideUnlocked(customerOrder)) {
    showAccessDeniedModal(g, getOrderGuideLockReason(customerOrder), customerOrder);
    showGuideDetailPanel(g.plantName || 'Chi Tiết Cẩm Nang', parentLabel);
    _pushGuideRoute(g.id, orderId);
    return;
  }

  // 4. Authorized buyer with paid order: Display full cultivation guide
  renderFullGuideContent(g, customerOrder, false);
  showGuideDetailPanel(g.plantName || 'Chi Tiết Cây Giống & Cẩm Nang', parentLabel);
  _pushGuideRoute(g.id, orderId);
}

function showAccessDeniedModal(g, reason, order = null) {
  const contentEl = document.getElementById('guideModalContent');
  if (!contentEl) return;

  const prodId = g.productId || g.id;
  const prod = PRODUCTS.find(p => String(p.id) === String(prodId)) || {
    id: prodId,
    name: g.plantName,
    price: 95000,
    originalPrice: 120000,
    unit: "Bầu cây giống chuẩn F1",
    image: "/static/images/hoanong-placeholder.svg"
  };

  const isGuest = reason === 'guest';
  const prodStock = Number(prod.stock ?? INVENTORY[prod.id] ?? 0);
  const isOutOfBatch = prodStock <= 0;

  // Không hiển thị mã hay trạng thái đơn hàng cụ thể trên thẻ chi tiết giống cây
  const statusNotice = `
    <div class="p-4 bg-gradient-to-r from-amber-50 via-emerald-50/50 to-orange-50 border-2 border-dashed border-amber-300 rounded-2xl text-xs text-slate-800 text-left space-y-2 shadow-sm">
      <div class="flex items-center gap-2 font-bold text-amber-900 text-sm">
        
        <span>ĐẶC QUYỀN KHI MUA &amp; NHẬN CÂY GIỐNG F1</span>
      </div>
      <p class="text-xs text-slate-700 leading-relaxed">
        Cẩm nang canh tác chuyên sâu của <strong>${g.plantName}</strong> là tài liệu độc quyền từ Kỹ sư Nông học Hoa Nông. Toàn bộ phác đồ từng bước sẽ <strong>MỞ KHÓA TỰ ĐỘNG</strong> tại mục <strong>Lịch sử đơn hàng</strong> sau khi bạn nhận cây giống và bấm <strong>Xác nhận đã nhận hàng</strong>.
      </p>
      <div class="flex items-center gap-2 text-[11px] font-semibold text-emerald-800 pt-0.5">
        
        <span>Bảo hành chuẩn giống 100% • Hỗ trợ kỹ thuật trọn đời vụ mùa</span>
      </div>
    </div>
  `;

  contentEl.innerHTML = `
    <div class="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-4">
      <!-- Seedling Hero Card Preview -->
      <div class="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-sm flex flex-col sm:flex-row gap-4 items-center">
        <img 
          src="${prod.image}" 
          alt="${prod.name}" 
          class="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover shadow-sm shrink-0 border-2 border-emerald-100"
          onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';"
        >
        <div class="flex-1 text-center sm:text-left space-y-1">
          <span class="inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 uppercase tracking-wider">
            Giống Cây Chuẩn F1
          </span>
          <h3 class="font-heading font-extrabold text-lg sm:text-xl text-slate-900 leading-snug">
            ${g.plantName}
          </h3>
          <p class="text-xs text-slate-500 font-serif italic">${g.scientificName || ''}</p>
          <div class="flex items-baseline justify-center sm:justify-start gap-2 pt-1">
            <span class="font-heading font-extrabold text-base sm:text-lg text-brand-700">${formatVND(prod.price)}</span>
            ${prod.originalPrice ? `<span class="text-xs text-slate-400 line-through">${formatVND(prod.originalPrice)}</span>` : ''}
            <span class="text-[11px] text-slate-500 font-medium">(${prod.unit || 'Bầu giống'})</span>
          </div>
        </div>
      </div>

      <!-- Teaser Technical Specs -->
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-left text-xs">
        <div class="p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl">
          <span class="text-[10px] text-slate-400 font-bold block">Chu kỳ sinh trưởng:</span>
          <span class="font-semibold text-slate-800 text-[11px] line-clamp-2">${g.growingPeriod || 'Nhanh cho bói'}</span>
        </div>
        <div class="p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl">
          <span class="text-[10px] text-slate-400 font-bold block">Loại đất & Giá thể:</span>
          <span class="font-semibold text-slate-800 text-[11px] line-clamp-2">${g.soilType || 'Tơi xốp, thoát nước'}</span>
        </div>
        <div class="p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl col-span-2 sm:col-span-1">
          <span class="text-[10px] text-slate-400 font-bold block">Chế độ tưới nước:</span>
          <span class="font-semibold text-slate-800 text-[11px] line-clamp-2">${g.watering || 'Tưới ẩm 1-2 lần/ngày'}</span>
        </div>
      </div>

      <!-- Teaser Locked Steps -->
      <div class="p-4 bg-slate-50/90 rounded-2xl border border-slate-200 text-left space-y-2.5">
        <div class="flex items-center justify-between">
          <h4 class="font-bold text-xs text-slate-900 flex items-center gap-1.5">
            
            <span>Nội dung cẩm nang chuyển giao kỹ thuật:</span>
          </h4>
          <span class="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full flex items-center gap-1">
            4 Chương Độc Quyền
          </span>
        </div>
        
        <p class="text-xs text-slate-600 italic bg-white p-2.5 rounded-xl border border-slate-200/70">
          "${g.guideSummary}"
        </p>

        <div class="space-y-1.5 pt-1 text-xs">
          ${(Array.isArray(g.steps) && g.steps.length > 0)
            ? g.steps.map(s => `
                <div class="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-100 text-slate-500">
                  <span class="flex items-center gap-2"><strong>Bước ${s.stepOrder}:</strong> ${s.title}</span>
                  <span class="text-[10px] text-slate-400 italic">Khóa</span>
                </div>
              `).join('')
            : `
                <div class="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-100 text-slate-500">
                  <span class="flex items-center gap-2"><strong>Chương 1:</strong> Xử lý hạt giống, chuẩn bị giá thể & bón lót</span>
                  <span class="text-[10px] text-slate-400 italic">Khóa</span>
                </div>
                <div class="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-100 text-slate-500">
                  <span class="flex items-center gap-2"><strong>Chương 2:</strong> Gieo hạt, giữ ẩm & kỹ thuật chăm sóc cây con</span>
                  <span class="text-[10px] text-slate-400 italic">Khóa</span>
                </div>
                <div class="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-100 text-slate-500">
                  <span class="flex items-center gap-2"><strong>Chương 3:</strong> Bón thúc dinh dưỡng & phòng trừ sâu bệnh sinh học</span>
                  <span class="text-[10px] text-slate-400 italic">Khóa</span>
                </div>
              `
          }
        </div>
      </div>

      <!-- Purchase Call to Action Advisory -->
      ${statusNotice}

      <!-- Action Buttons or Out-of-Batch Warning -->
      ${isOutOfBatch ? `
        <div class="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs text-left flex items-start gap-2.5">
          
          <div class="space-y-0.5">
            <p class="font-bold text-rose-800">Tạm ngưng bán — Hết đợt thu hoạch / Đang chờ đợt mới</p>
            <p class="text-[11px] text-rose-700 leading-relaxed">
              Giống cây <strong>${g.plantName}</strong> hiện đã tạm hết đợt thu hoạch. Vui lòng chờ nông trại mở bán đợt thu hoạch tiếp theo!
            </p>
          </div>
        </div>
      ` : `
        <div class="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button 
            onclick="closeGuideDetailModal(); addToCart(${prod.id}, 1); openCheckoutModal();" 
            class="w-full sm:w-auto flex-1 px-5 py-3 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-lg shadow-brand-600/30 transition flex items-center justify-center gap-2"
          >
            <i class="fa-solid fa-cart-shopping"></i>
            <span>Đặt Mua Cây Giống Này Ngay (${formatVND(prod.price)})</span>
          </button>

          <button 
            onclick="closeGuideDetailModal(); addToCart(${prod.id}, 1);" 
            class="w-full sm:w-auto px-4 py-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs transition flex items-center justify-center gap-1.5"
          >
            <i class="fa-solid fa-cart-plus"></i>
            <span>Thêm Giỏ Hàng</span>
          </button>

          ${isGuest ? `
            <button 
              onclick="closeGuideDetailModal(); openLoginModal('customer');" 
              class="w-full sm:w-auto px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition flex items-center justify-center gap-1.5"
            >
              <i class="fa-solid fa-right-to-bracket"></i>
              <span>Đăng Nhập</span>
            </button>
          ` : ''}
        </div>
      `}
    </div>
  `;
}

function renderFullGuideContent(g, order, isStaffOrAdmin) {
  const contentEl = document.getElementById('guideModalContent');
  if (!contentEl) return;

  let orderBanner = '';
  if (order) {
    const isOnline = isOnlinePaymentMethod(order.paymentMethod);
    orderBanner = `
      <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <div>
            <strong>Đã xác thực thanh toán:</strong> Đơn hàng <strong class="font-mono">#${order.orderId}</strong> (${order.status}) ${isOnline ? 'đã thanh toán qua VietQR / SePay.' : 'đã được Nhân viên bán hàng xác nhận nhận tiền COD.'}
          </div>
        </div>
      </div>
    `;
  }

  const targetProdId = g.productId || g.id;
  const linkedProd = PRODUCTS.find(p => Number(p.id) === Number(targetProdId));
  const linkedVariety = Array.isArray(VARIETIES) ? VARIETIES.find(v => Number(v.id) === Number(targetProdId)) : null;

  const plantImg = linkedProd?.image || '/static/images/hoanong-placeholder.svg';
  const englishName = g.englishName || linkedVariety?.englishName || '';
  const sciRaw = g.scientificNameRaw || linkedVariety?.scientificName || '';
  const categoryName = g.categoryName || linkedVariety?.categoryName || linkedProd?.categoryLabel || 'Giống cây trồng';
  const originText = g.origin || linkedVariety?.origin || linkedProd?.origin || 'Nông trại Hoa Nông';
  const lifeCycle = g.lifeCycle || linkedVariety?.lifeCycle || linkedProd?.chuKySong || 'Đang cập nhật';
  const soilPh = g.soilPh || linkedVariety?.soilPh || linkedProd?.doPhDat || '6.0 - 6.8';
  const sunlight = g.sunlight || linkedVariety?.sunlight || linkedProd?.anhSang || 'Ưa sáng tự nhiên';
  const characteristics = g.characteristics || linkedVariety?.characteristics || linkedProd?.description || '';
  const toxicityNote = g.toxicityNote || linkedVariety?.toxicityNote || linkedProd?.luuYDocTinh || '';

  contentEl.innerHTML = `
    <div class="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-5">
      <!-- Header cẩm nang rộng toàn chiều ngang -->
      <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div class="flex items-center gap-3.5 min-w-0">
          <div class="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-700 to-emerald-500 text-white flex items-center justify-center text-xl shadow-md shadow-brand-500/20 shrink-0">
            <i class="fa-solid fa-seedling"></i>
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="font-heading font-extrabold text-xl sm:text-2xl text-slate-900 leading-tight">${escGuideHtml(g.plantName)}</h3>
              <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">${escGuideHtml(categoryName)}</span>
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 mt-1">
              ${sciRaw ? `<span class="italic font-serif font-semibold text-slate-700">${escGuideHtml(sciRaw)}${englishName ? ` (${escGuideHtml(englishName)})` : ''}</span>` : `<span class="italic font-serif">${escGuideHtml(g.scientificName || '')}</span>`}
              <span>Xuất xứ: <strong>${escGuideHtml(originText)}</strong></span>
            </div>
          </div>
        </div>
        <div class="text-[11px] text-slate-400 text-right hidden md:block shrink-0">
          <div>Biên soạn: <strong class="text-slate-600">${escGuideHtml(g.updatedBy || 'Kỹ sư Hoa Nông')}</strong></div>
          <div>Cập nhật: <strong class="text-slate-600">${escGuideHtml(g.updatedAt || '')}</strong></div>
        </div>
      </div>

      ${orderBanner}

      <!-- Bố cục 2 cột rộng rãi sang 2 bên -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- CỘT TRÁI (4/12): Ảnh giống + Đầy đủ 8 thông số sinh trưởng + Đặc điểm + Mua nhanh -->
        <div class="lg:col-span-4 space-y-4">
          <div class="rounded-2xl overflow-hidden border border-emerald-100 bg-emerald-50/40 aspect-[4/3] shadow-xs">
            <img src="${escGuideHtml(plantImg)}" alt="${escGuideHtml(g.plantName)}" class="w-full h-full object-cover" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
          </div>

          <div class="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-100 space-y-3">
            <h4 class="font-heading font-bold text-xs uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
              Thông Số Sinh Trưởng Đầy Đủ
            </h4>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 text-xs text-slate-700">
              <div class="p-2.5 rounded-xl bg-white border border-emerald-100/80"><strong class="text-emerald-800 block text-[11px]">Thời gian sinh trưởng &amp; Mùa vụ</strong>${escGuideHtml(g.growingPeriod || 'Đang cập nhật')}</div>
              <div class="p-2.5 rounded-xl bg-white border border-emerald-100/80"><strong class="text-emerald-800 block text-[11px]">Chu kỳ sống</strong>${escGuideHtml(lifeCycle)}</div>
              <div class="p-2.5 rounded-xl bg-white border border-emerald-100/80"><strong class="text-emerald-800 block text-[11px]">Loại đất phù hợp</strong>${escGuideHtml(g.soilType || 'Đang cập nhật')}</div>
              <div class="p-2.5 rounded-xl bg-white border border-emerald-100/80"><strong class="text-emerald-800 block text-[11px]">Độ pH đất</strong>${escGuideHtml(soilPh)}</div>
              <div class="p-2.5 rounded-xl bg-white border border-emerald-100/80"><strong class="text-emerald-800 block text-[11px]">Nhiệt độ thích hợp</strong>${escGuideHtml(g.climate || 'Đang cập nhật')}</div>
              <div class="p-2.5 rounded-xl bg-white border border-emerald-100/80"><strong class="text-emerald-800 block text-[11px]">Ánh sáng</strong>${escGuideHtml(sunlight)}</div>
              <div class="p-2.5 rounded-xl bg-white border border-emerald-100/80"><strong class="text-emerald-800 block text-[11px]">Nhu cầu nước tưới</strong>${escGuideHtml(g.watering || 'Đang cập nhật')}</div>
              ${toxicityNote ? `<div class="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200/70 text-amber-950"><strong class="text-amber-800 block text-[11px]">Lưu ý an toàn</strong>${escGuideHtml(toxicityNote)}</div>` : ''}
            </div>
          </div>

          ${characteristics ? `
            <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 leading-relaxed space-y-1">
              <h4 class="font-bold text-slate-900 flex items-center gap-1.5">Đặc Điểm Giống Cây</h4>
              <p class="whitespace-pre-line">${escGuideHtml(characteristics)}</p>
            </div>
          ` : ''}

          ${linkedProd ? `
            <div class="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-brand-50 border border-emerald-200 space-y-3">
              <div>
                <p class="text-[11px] font-bold text-emerald-800">Giống cây tương ứng tại Hoa Nông</p>
                <p class="font-heading font-extrabold text-sm text-slate-900 mt-0.5">${escGuideHtml(linkedProd.name)}</p>
                <p class="text-sm font-extrabold text-brand-700 mt-0.5">${linkedProd.price > 0 ? formatVND(linkedProd.price) : 'Đang chờ đợt mới'} <span class="text-[11px] font-normal text-slate-500">(${escGuideHtml(linkedProd.unit || 'Bầu cây chuẩn F1')})</span></p>
              </div>
              <button type="button" onclick="closeGuideDetailModal(); if (typeof closeRoleModal === 'function') closeRoleModal(); openQuickView(${linkedProd.id});" class="w-full px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-1.5">
                <i class="fa-solid fa-cart-shopping"></i> Xem chi tiết &amp; Đặt mua giống
              </button>
            </div>
          ` : ''}
        </div>

        <!-- CỘT PHẢI (8/12): Tóm tắt + Quy trình 4 bước chi tiết đầy đủ số liệu + Sâu bệnh -->
        <div class="lg:col-span-8 space-y-4 text-xs leading-relaxed text-slate-700">
          <div>
            <h4 class="font-bold text-slate-900 text-sm mb-1.5 flex items-center gap-1.5">
              Tóm Tắt Quy Trình Canh Tác
            </h4>
            <p class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 whitespace-pre-line">${escGuideHtml(g.guideSummary || '')}</p>
          </div>

          <div>
            <h4 class="font-bold text-slate-900 text-sm mb-1.5 flex items-center gap-1.5">
              Chi Tiết Kỹ Thuật Canh Tác Từng Bước
            </h4>
            <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
              ${(() => {
                if (!Array.isArray(g.steps) || g.steps.length === 0) {
                  return `<p class="whitespace-pre-line p-2">${escGuideHtml(g.guideDetail || '')}</p>`;
                }
                const grouped = [];
                for (const s of g.steps) {
                  const titleKey = (s.title || '').trim();
                  const last = grouped[grouped.length - 1];
                  if (last && last.title === titleKey) {
                    last.contents.push(s.content);
                  } else {
                    grouped.push({
                      index: grouped.length + 1,
                      title: titleKey || `Bước ${s.stepOrder}`,
                      contents: [s.content]
                    });
                  }
                }
                return grouped.map(sec => {
                  const bodyText = sec.contents.some(c => String(c).includes('\n'))
                    ? sec.contents.join('\n')
                    : sec.contents.join(' ');
                  return `
                    <div class="p-4 bg-white rounded-2xl border border-emerald-100 shadow-2xs space-y-2">
                      <p class="font-bold text-emerald-800 text-xs sm:text-sm flex items-center gap-2">
                        <span class="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-extrabold flex items-center justify-center shrink-0">${sec.index}</span>
                        <span>${escGuideHtml(sec.title)}</span>
                      </p>
                      <p class="text-slate-700 text-xs sm:text-[13px] leading-relaxed pl-8 whitespace-pre-line">${escGuideHtml(bodyText)}</p>
                    </div>
                  `;
                }).join('');
              })()}
            </div>
          </div>

          <div>
            <h4 class="font-bold text-rose-800 text-sm mb-1.5 flex items-center gap-1.5">
              Phác Đồ Phòng Trừ Sâu Bệnh &amp; Cách Ly An Toàn
            </h4>
            <p class="p-4 rounded-2xl bg-rose-50 border border-rose-100 text-rose-950 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line">${escGuideHtml(g.pestManagement || '')}</p>
          </div>

          <p class="text-[11px] text-slate-400 pt-2 border-t border-slate-100 flex items-center justify-between md:hidden">
            <span>Biên soạn: <strong>${escGuideHtml(g.updatedBy || 'Kỹ sư Hoa Nông')}</strong></span>
            <span>Cập nhật: <strong>${escGuideHtml(g.updatedAt || '')}</strong></span>
          </p>
        </div>
      </div>
    </div>
  `;
}

function closeGuideDetailModal(skipRouteUpdate = false) {
  const modal = document.getElementById('guideDetailModalBackdrop');
  const wasOpen = modal && !modal.classList.contains('hidden');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('lg:left-72');
  }
  if (typeof syncBodyScrollLock === 'function') syncBodyScrollLock();
  if (wasOpen && !skipRouteUpdate && typeof pushAppRoute === 'function') {
    const roleOpen = !document.getElementById('roleCenterModalBackdrop')?.classList.contains('hidden');
    if (roleOpen && typeof currentActiveRole !== 'undefined') {
      const tab = (typeof WORKSPACE_ACTIVE_TABS !== 'undefined' && WORKSPACE_ACTIVE_TABS[currentActiveRole]) || 'plants';
      pushAppRoute(`/phan-he/${currentActiveRole}/${tab}`);
    } else {
      pushAppRoute('/');
    }
  }
}

let showAllHomeReviews = false;

let currentHomeReviewFilter = 'all'; // 'all' | '5' | '4' | '3' | '2' | '1' | 'media'

function setHomeReviewFilter(filterKey = 'all') {
  currentHomeReviewFilter = filterKey;
  showAllHomeReviews = false;
  renderDynamicReviews();
}

function toggleHomeReviewsExpand() {
  showAllHomeReviews = !showAllHomeReviews;
  renderDynamicReviews();
}

function renderDynamicReviews() {
  const container = document.getElementById('dynamicReviewsGrid');
  const toggleWrap = document.getElementById('dynamicReviewsToggleWrap');
  const filterBar = document.getElementById('homeReviewsFilterBar');
  if (!container) return;

  const allList = Array.isArray(REVIEWS) ? REVIEWS : [];

  if (filterBar) {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let mediaCnt = 0;
    allList.forEach(r => {
      const s = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5)));
      counts[s]++;
      if (Array.isArray(r.media) && r.media.length > 0) mediaCnt++;
    });
    const pills = [
      { key: 'all', label: `Tất cả (${allList.length})` },
      ...[5, 4, 3, 2, 1].map(star => ({ key: String(star), label: `${star} sao (${counts[star]})` })),
      { key: 'media', label: `Có hình ảnh / video (${mediaCnt})` }
    ];
    filterBar.innerHTML = pills.map(p => {
      const active = currentHomeReviewFilter === p.key;
      const cls = active
        ? 'px-3.5 py-1.5 rounded-full text-xs font-bold bg-brand-600 text-white border border-brand-600 shadow-xs transition flex items-center gap-1.5'
        : 'px-3.5 py-1.5 rounded-full text-xs font-semibold bg-slate-50 hover:bg-emerald-50 text-slate-700 border border-slate-200 hover:border-brand-300 transition flex items-center gap-1.5';
      return `<button type="button" onclick="setHomeReviewFilter('${p.key}')" class="${cls}">${p.icon ? `<i class="${p.icon}"></i>` : ''}${p.label}</button>`;
    }).join('');
  }

  const list = allList.filter(r => {
    if (currentHomeReviewFilter === 'all') return true;
    if (currentHomeReviewFilter === 'media') return Array.isArray(r.media) && r.media.length > 0;
    return Math.round(Number(r.rating) || 0) === Number(currentHomeReviewFilter);
  });

  if (list.length === 0) {
    container.innerHTML = `
      <div class="col-span-full p-8 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 space-y-2">
        
        <p>Chưa có đánh giá nào khớp bộ lọc đang chọn.</p>
        ${currentHomeReviewFilter !== 'all' ? `<button type="button" onclick="setHomeReviewFilter('all')" class="px-3.5 py-1.5 rounded-full bg-white hover:bg-emerald-50 text-brand-700 border border-emerald-200 font-bold text-xs transition">Xem tất cả đánh giá</button>` : ''}
      </div>
    `;
    if (toggleWrap) toggleWrap.classList.add('hidden');
    return;
  }

  const visibleReviews = showAllHomeReviews ? list : list.slice(0, 3);

  container.innerHTML = visibleReviews.map(r => `
    <div class="p-4 rounded-2xl bg-[#fcfdfa] border border-emerald-100 shadow-sm hover:shadow-md transition flex flex-col justify-between space-y-3">
      <div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="text-amber-400 text-xs">${'★'.repeat(r.rating)}</span>
          <span class="text-[10px] text-slate-400">${escGuideHtml(r.createdAt || '')}</span>
        </div>
        <p class="text-[11px] font-bold text-brand-700 mb-1">Sản phẩm: ${escGuideHtml(r.productName || '')}</p>
        <p class="text-slate-600 text-xs sm:text-[13px] italic leading-relaxed">
          "${escGuideHtml(r.comment || '')}"
        </p>
        ${renderReviewMediaHtml(r.media, 'mt-2')}
      </div>

      ${r.reply ? `
        <div class="p-3 rounded-2xl bg-blue-50/70 border border-blue-100 text-xs text-blue-900">
          <p class="font-bold flex items-center gap-1 text-[11px] text-blue-700">
            ${escGuideHtml(r.repliedBy || 'Nhân viên bán hàng')}:
          </p>
          <p class="mt-0.5">${escGuideHtml(r.reply)}</p>
        </div>
      ` : ''}

      <div class="pt-3 border-t border-slate-100 flex items-center gap-3">
        <div class="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-xs">
          ${escGuideHtml((r.customerName || 'K').charAt(0).toUpperCase())}
        </div>
        <div>
          <h5 class="font-bold text-xs text-slate-900">${escGuideHtml(r.customerName || 'Khách hàng')}</h5>
          <p class="text-[10px] text-slate-400">Khách hàng đã mua hàng</p>
        </div>
      </div>
    </div>
  `).join('');

  if (toggleWrap) {
    if (list.length > 3) {
      const remaining = list.length - 3;
      toggleWrap.classList.remove('hidden');
      toggleWrap.innerHTML = showAllHomeReviews
        ? `<button type="button" onclick="toggleHomeReviewsExpand()" class="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition inline-flex items-center gap-1.5">Thu gọn về 3 đánh giá mới nhất</button>`
        : `<button type="button" onclick="toggleHomeReviewsExpand()" class="px-4 py-2 rounded-full bg-emerald-50 hover:bg-emerald-100 text-brand-700 border border-emerald-200 text-xs font-bold transition inline-flex items-center gap-1.5">Xem thêm đánh giá (còn ${remaining} đánh giá)</button>`;
    } else {
      toggleWrap.classList.add('hidden');
      toggleWrap.innerHTML = '';
    }
  }
}


// ================= TOAST SYSTEM =================
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  
  let bg = 'bg-slate-900 text-white';
  let icon = '';
  
  if (type === 'success') {
    bg = 'bg-brand-900 text-white border border-brand-500/40';
    icon = '';
  } else if (type === 'error') {
    bg = 'bg-rose-900 text-white border border-rose-500/40';
    icon = '';
  }

  toast.className = `${bg} px-4 py-3 rounded-2xl shadow-2xl text-xs font-semibold flex items-center gap-2.5 transform translate-y-2 opacity-0 transition-all duration-300 pointer-events-auto max-w-sm`;
  toast.innerHTML = `${icon} <span>${message}</span>`;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  }, 20);

  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-x-4');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ================= HERO NURSERY SMOOTH SLIDESHOW =================
const HERO_NURSERY_CAPTIONS = [
  {
    badge: 'Mùa Ươm Giống 2026',
    title: 'Vườn Ươm Cây Giống Đầu Dòng F1',
    subtitle: 'Bầu ươm rễ khỏe, mầm mập, sẵn sàng xuất vườn'
  },
  {
    badge: 'Công Nghệ Cao',
    title: 'Nhà Màng Ươm Mầm Chuẩn Sạch Bệnh',
    subtitle: 'Kiểm soát nhiệt độ, độ ẩm và ánh sáng tự động 24/7'
  },
  {
    badge: 'Tuyển Chọn F1',
    title: 'Khay Bầu Giống Tỷ Lệ Sống >95%',
    subtitle: 'Giá thể xơ dừa & phân trùn quế hữu cơ giúp cây bén rễ nhanh'
  },
  {
    badge: 'Canh Tác Sạch',
    title: 'Khu Nhà Kính Nhân Giống Hoa Nông',
    subtitle: 'Tưới phun sương vi sinh, an toàn tuyệt đối cho vườn nhà'
  },
  {
    badge: 'Xuất Vườn Mỗi Ngày',
    title: 'Vườn Giống Rau Hoa Quả Bốn Mùa',
    subtitle: 'Cập nhật liên tục các đợt cây trồng mới theo từng mùa vụ'
  }
];

let heroNurseryIndex = 0;
let heroNurseryTimer = null;
let heroCaptionTimer = null;
const HERO_SLIDE_INTERVAL_MS = 2800;

function applyHeroNurserySlide(nextIndex) {
  const container = document.getElementById('heroNurserySlider');
  if (!container) return;
  const slides = container.querySelectorAll('.hero-nursery-slide');
  const dots = container.querySelectorAll('.hero-dot');
  if (!slides.length) return;

  const total = slides.length;
  const targetIdx = ((nextIndex % total) + total) % total;
  if (targetIdx === heroNurseryIndex && slides[targetIdx].classList.contains('is-active')) return;

  heroNurseryIndex = targetIdx;

  slides.forEach((img, idx) => {
    img.classList.toggle('is-active', idx === heroNurseryIndex);
  });
  dots.forEach((dot, idx) => {
    dot.classList.toggle('is-active', idx === heroNurseryIndex);
  });

  const capBox = document.getElementById('heroCaptionBox');
  const cap = HERO_NURSERY_CAPTIONS[heroNurseryIndex] || HERO_NURSERY_CAPTIONS[0];
  if (capBox) {
    if (heroCaptionTimer) clearTimeout(heroCaptionTimer);
    capBox.classList.add('is-switching');
    heroCaptionTimer = setTimeout(() => {
      const b = document.getElementById('heroSlideBadge');
      const t = document.getElementById('heroSlideTitle');
      const s = document.getElementById('heroSlideSubtitle');
      if (b) b.innerText = cap.badge;
      if (t) t.innerText = cap.title;
      if (s) s.innerText = cap.subtitle;
      capBox.classList.remove('is-switching');
      heroCaptionTimer = null;
    }, 160);
  }
}

function startHeroNurseryAutoplay() {
  stopHeroNurseryAutoplay();
  heroNurseryTimer = setInterval(() => {
    applyHeroNurserySlide(heroNurseryIndex + 1);
  }, HERO_SLIDE_INTERVAL_MS);
}

function stopHeroNurseryAutoplay() {
  if (heroNurseryTimer) {
    clearInterval(heroNurseryTimer);
    heroNurseryTimer = null;
  }
}

function goToHeroNurserySlide(idx) {
  applyHeroNurserySlide(idx);
  startHeroNurseryAutoplay();
}

function stepHeroNurserySlide(delta) {
  applyHeroNurserySlide(heroNurseryIndex + delta);
  startHeroNurseryAutoplay();
}

(function initHeroNurserySlider() {
  const container = document.getElementById('heroNurserySlider');
  if (!container) return;
  // Luôn tự động chạy luân phiên liên tục (không bị dừng khi di chuột ngang qua ảnh)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      startHeroNurseryAutoplay();
    } else {
      stopHeroNurseryAutoplay();
    }
  });
  startHeroNurseryAutoplay();
})();
