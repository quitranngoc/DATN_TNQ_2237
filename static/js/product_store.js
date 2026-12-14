// ============================================================================
// PRODUCT STORE: Gian hàng, Bộ lọc, Tìm kiếm, Ưu đãi mùa giống, Yêu thích & Chi tiết
// ============================================================================

// ================= SIDEBAR FILTER (TRẠNG THÁI + DANH MỤC ĐA CHỌN) =================
function _getProductAvailStock(product) {
  return Number(product.soLuongTon ?? INVENTORY[product.maGiongCay] ?? 0);
}

function setCatalogStatusFilter(statusKey = 'all') {
  currentStatusFilter = statusKey;
  renderProducts();
}

function toggleCatalogCategoryFilter(catId) {
  const idStr = String(catId);
  isWishlistFilterActive = false;
  if (idStr === 'all') {
    selectedCategories = [];
    currentCategory = 'all';
  } else {
    const idx = selectedCategories.indexOf(idStr);
    if (idx >= 0) selectedCategories.splice(idx, 1);
    else selectedCategories.push(idStr);
    currentCategory = selectedCategories.length === 1 ? selectedCategories[0] : 'all';
  }
  renderProducts();
}

function onCatalogCategorySearch(val) {
  catalogCategorySearchTerm = (val || '').trim().toLowerCase();
  renderCatalogSidebarFilters();
}

function toggleMobileCatalogFilter() {
  const aside = document.getElementById('catalogFilterSidebar');
  if (!aside) return;
  aside.classList.toggle('hidden');
}

function renderCatalogSidebarFilters(filteredCount = null) {
  const statusEl = document.getElementById('catalogStatusFilterList');
  const catEl = document.getElementById('catalogCategoryFilterList');
  const resetBtn = document.getElementById('catalogSidebarResetBtn');
  const chipsEl = document.getElementById('catalogActiveFilterChips');
  const summaryEl = document.getElementById('catalogResultSummary');
  const mobileBadgeEl = document.getElementById('mobileFilterActiveCount');

  // Lọc nền theo wishlist + search (để đếm số lượng chính xác cho từng nhóm lọc)
  const baseBySearchWishlist = PRODUCTS.filter(p => {
    const matchesWishlist = !isWishlistFilterActive || wishlist.some(id => String(id) === String(p.maGiongCay));
    const matchesSearch = currentSearchTerm === '' ||
      p.tenGiongCay.toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      (p.moTa || '').toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      (p.tenDanhMuc || '').toLowerCase().includes(currentSearchTerm.toLowerCase());
    return matchesWishlist && matchesSearch;
  });

  // Đếm theo trạng thái (có tính các danh mục đang chọn)
  const forStatusCounts = baseBySearchWishlist.filter(p =>
    selectedCategories.length === 0 || selectedCategories.includes(String(p.maDanhMuc))
  );
  const totalAll = forStatusCounts.length;
  const totalInStock = forStatusCounts.filter(p => _getProductAvailStock(p) > 0).length;
  const totalOutStock = forStatusCounts.filter(p => _getProductAvailStock(p) <= 0).length;

  if (statusEl) {
    const statusOptions = [
      { key: 'all', label: 'Tất cả cây giống', count: totalAll, dot: 'bg-slate-400' },
      { key: 'in_stock', label: 'Đang bán', count: totalInStock, dot: 'bg-emerald-500' },
      { key: 'out_of_stock', label: 'Tạm hết đợt', count: totalOutStock, dot: 'bg-amber-500' }
    ];
    statusEl.innerHTML = statusOptions.map(opt => {
      const checked = currentStatusFilter === opt.key;
      const rowCls = checked
        ? 'bg-emerald-50/80 border-brand-300 text-brand-900 font-bold'
        : 'bg-white hover:bg-slate-50 border-transparent text-slate-700 font-medium';
      return `
        <label class="flex items-center justify-between gap-2 px-2.5 py-2 rounded border cursor-pointer text-xs transition ${rowCls}">
          <span class="flex items-center gap-2 min-w-0">
            <input type="radio" name="catalogStatusRadio" ${checked ? 'checked' : ''} class="catalog-filter-checkbox w-3.5 h-3.5 cursor-pointer" onchange="setCatalogStatusFilter('${opt.key}')">
            <span class="w-2 h-2 rounded-full ${opt.dot} shrink-0"></span>
            <span class="truncate">${opt.label}</span>
          </span>
          <span class="text-[11px] font-bold px-1.5 py-0.5 rounded ${checked ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'}">${opt.count}</span>
        </label>
      `;
    }).join('');
  }

  // Đếm theo danh mục (có tính trạng thái đang chọn)
  const forCatCounts = baseBySearchWishlist.filter(p => {
    const stock = _getProductAvailStock(p);
    if (currentStatusFilter === 'in_stock') return stock > 0;
    if (currentStatusFilter === 'out_of_stock') return stock <= 0;
    return true;
  });

  if (catEl) {
    const realCats = (Array.isArray(CATEGORIES) ? CATEGORIES : []).filter(c => String(c.maDanhMuc) !== 'all');
    const visibleCats = realCats.filter(c =>
      !catalogCategorySearchTerm || (c.tenDanhMuc || '').toLowerCase().includes(catalogCategorySearchTerm)
    );

    if (visibleCats.length === 0) {
      catEl.innerHTML = `<p class="text-[11px] text-slate-400 text-center py-3">Không tìm thấy danh mục phù hợp.</p>`;
    } else {
      catEl.innerHTML = visibleCats.map(cat => {
        const idStr = String(cat.maDanhMuc);
        const checked = selectedCategories.includes(idStr);
        const cnt = forCatCounts.filter(p => String(p.maDanhMuc) === idStr).length;
        const rowCls = checked
          ? 'bg-emerald-50/80 border-brand-300 text-brand-900 font-bold'
          : 'bg-white hover:bg-slate-50 border-transparent text-slate-700 font-medium';
        return `
          <label class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border cursor-pointer text-xs transition ${rowCls}">
            <span class="flex items-center gap-2 min-w-0">
              <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleCatalogCategoryFilter('${idStr}')" class="catalog-filter-checkbox w-3.5 h-3.5 rounded cursor-pointer shrink-0">
              <span class="truncate">${escGuideHtml(cat.tenDanhMuc)}</span>
            </span>
            <span class="text-[11px] font-bold px-1.5 py-0.5 rounded ${checked ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'} shrink-0">${cnt}</span>
          </label>
        `;
      }).join('');
    }
  }

  // Active filter count + Reset button + Chips
  const activeCount = (currentStatusFilter !== 'all' ? 1 : 0) + selectedCategories.length + (currentSearchTerm ? 1 : 0) + (isWishlistFilterActive ? 1 : 0);
  if (resetBtn) resetBtn.classList.toggle('hidden', activeCount === 0);
  if (mobileBadgeEl) {
    mobileBadgeEl.textContent = String(activeCount);
    mobileBadgeEl.classList.toggle('hidden', activeCount === 0);
  }

  if (chipsEl) {
    const chips = [];
    if (currentStatusFilter === 'in_stock') {
      chips.push(`<button type="button" onclick="setCatalogStatusFilter('all')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold hover:bg-emerald-100 transition">Đang bán <i class="fa-solid fa-xmark text-[10px]"></i></button>`);
    } else if (currentStatusFilter === 'out_of_stock') {
      chips.push(`<button type="button" onclick="setCatalogStatusFilter('all')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold hover:bg-amber-100 transition">Tạm hết đợt <i class="fa-solid fa-xmark text-[10px]"></i></button>`);
    }
    selectedCategories.forEach(cid => {
      const catObj = CATEGORIES.find(c => String(c.maDanhMuc) === String(cid));
      const cname = catObj ? catObj.tenDanhMuc : `Danh mục #${cid}`;
      chips.push(`<button type="button" onclick="toggleCatalogCategoryFilter('${cid}')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-brand-50 text-brand-800 border border-brand-200 text-[11px] font-bold hover:bg-brand-100 transition">${escGuideHtml(cname)} <i class="fa-solid fa-xmark text-[10px]"></i></button>`);
    });
    if (chips.length > 0) {
      chips.push(`<button type="button" onclick="resetFilters()" class="text-[11px] font-bold text-rose-600 hover:underline ml-1">Đặt lại</button>`);
    }
    chipsEl.innerHTML = chips.join('');
  }

  if (summaryEl && filteredCount !== null) {
    summaryEl.innerHTML = `Hiển thị <strong class="text-brand-700">${filteredCount}</strong> / ${PRODUCTS.length} cây giống`;
  }
}

// ================= RENDER PRODUCTS =================
function renderProducts() {
  const container = document.getElementById('productsGrid');
  const emptyState = document.getElementById('emptyState');

  // Đồng bộ nếu filterByCategory bên ngoài set currentCategory
  if (currentCategory !== 'all' && selectedCategories.length === 0) {
    selectedCategories = [String(currentCategory)];
  }

  let filtered = PRODUCTS.filter(p => {
    const stock = _getProductAvailStock(p);
    const matchesWishlist = !isWishlistFilterActive || wishlist.some(id => String(id) === String(p.maGiongCay));
    const matchesStatus = currentStatusFilter === 'all'
      || (currentStatusFilter === 'in_stock' && stock > 0)
      || (currentStatusFilter === 'out_of_stock' && stock <= 0);
    const matchesCategory = selectedCategories.length === 0 || selectedCategories.includes(String(p.maDanhMuc));
    const matchesSearch = currentSearchTerm === '' ||
      p.tenGiongCay.toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      (p.moTa || '').toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      (p.tenDanhMuc || '').toLowerCase().includes(currentSearchTerm.toLowerCase());
    return matchesWishlist && matchesStatus && matchesCategory && matchesSearch;
  });

  // Sorting
  if (currentSort === 'price-asc') {
    filtered.sort((a, b) => a.donGia - b.donGia);
  } else if (currentSort === 'price-desc') {
    filtered.sort((a, b) => b.donGia - a.donGia);
  } else if (currentSort === 'name') {
    filtered.sort((a, b) => a.tenGiongCay.localeCompare(b.tenGiongCay));
  }

  renderCatalogSidebarFilters(filtered.length);

  // Update Active Search / Wishlist Filter Banner
  const searchBanner = document.getElementById('activeSearchBanner');
  if (searchBanner) {
    if (isWishlistFilterActive) {
      searchBanner.classList.remove('hidden');
      searchBanner.innerHTML = `
        <div class="flex items-center justify-between w-full flex-wrap gap-2">
          <span class="flex items-center gap-2 text-rose-800 font-bold">
            <i class="fa-solid fa-heart text-rose-500 text-sm"></i>
            <span>Đang hiển thị danh sách sản phẩm yêu thích: <strong class="text-rose-600">${filtered.length}</strong> sản phẩm</span>
          </span>
          <button onclick="clearWishlistFilter()" class="text-xs text-rose-600 font-bold hover:underline flex items-center gap-1 bg-white px-3 py-1 rounded border border-rose-200 shadow-sm">
            <i class="fa-solid fa-xmark"></i> Thoát xem yêu thích (Xem tất cả)
          </button>
        </div>
      `;
    } else if (currentSearchTerm) {
      searchBanner.classList.remove('hidden');
      searchBanner.innerHTML = `
        <div class="flex items-center justify-between w-full">
          <span>Đang lọc cây giống theo từ khóa: <strong class="text-brand-800 text-sm">"${escGuideHtml(currentSearchTerm)}"</strong> (${filtered.length} kết quả tìm thấy)</span>
          <button onclick="resetFilters()" class="text-xs text-rose-600 font-bold hover:underline flex items-center gap-1">
            <i class="fa-solid fa-xmark"></i> Xóa tìm kiếm
          </button>
        </div>
      `;
    } else {
      searchBanner.classList.add('hidden');
      searchBanner.innerHTML = '';
    }
  }

  if (filtered.length === 0) {
    container.innerHTML = '';
    emptyState.classList.remove('hidden');
    const emptyTitle = emptyState.querySelector('h3');
    const emptyDesc = emptyState.querySelector('p');
    if (isWishlistFilterActive) {
      if (emptyTitle) emptyTitle.innerText = 'Danh sách yêu thích trống';
      if (emptyDesc) emptyDesc.innerText = 'Bạn chưa lưu cây giống nào vào danh sách yêu thích. Hãy bấm biểu tượng trái tim trên sản phẩm để lưu lại!';
    } else {
      if (emptyTitle) emptyTitle.innerText = 'Không tìm thấy cây giống phù hợp';
      if (emptyDesc) emptyDesc.innerText = 'Hãy thử thay đổi trạng thái, danh mục hoặc từ khóa tìm kiếm.';
    }
    return;
  }

  emptyState.classList.add('hidden');
  container.innerHTML = filtered.map(product => {
    const isWished = wishlist.some(id => String(id) === String(product.maGiongCay));
    const discountPercent = product.giaGoc > product.donGia
      ? Math.round(((product.giaGoc - product.donGia) / product.giaGoc) * 100)
      : 0;
    const revStats = getProductReviewStats(product.maGiongCay);
    const displayAvg = revStats.count > 0 ? revStats.avg : (Number(product.soLuotDanhGia) > 0 ? Number(product.soSaoTrungBinh) : 0);
    const displayCount = revStats.count > 0 ? revStats.count : Number(product.soLuotDanhGia || 0);
    const availStock = _getProductAvailStock(product);
    const isOutOfBatch = availStock <= 0;

    return `
      <div class="seedling-card bg-white rounded-md border border-emerald-200/85 hover:border-brand-500 overflow-hidden shadow-[0_3px_14px_-4px_rgba(15,23,42,0.08)] flex flex-col group relative">

        <!-- Product Image + Ninseeds-Style Hover Actions -->
        <div class="relative overflow-hidden aspect-[4/3] bg-slate-100 border-b border-emerald-100/80">
          <!-- Top-Left Status / Discount Badges -->
          <div class="absolute top-2.5 left-2.5 z-10 flex flex-col gap-1 items-start pointer-events-none">
            ${isOutOfBatch
              ? `<span class="bg-slate-900/85 text-amber-300 font-bold text-[10px] px-2 py-0.5 rounded uppercase tracking-wider shadow-xs">Tạm hết đợt</span>`
              : `<span class="bg-brand-600/95 text-white font-bold text-[10px] px-2 py-0.5 rounded uppercase tracking-wider shadow-xs">Đang bán</span>`
            }
            ${!isOutOfBatch && discountPercent > 0 ? `<span class="bg-rose-500 text-white font-bold text-[10px] px-2 py-0.5 rounded shadow-xs">-${discountPercent}%</span>` : ''}
          </div>

          <!-- Top-Right Hover Stack (Yêu thích + Xem nhanh chi tiết — cặp 2 nút gọn chuẩn Ninseeds) -->
          <div class="seedling-hover-tools absolute top-2.5 right-2.5 z-10 flex flex-col gap-1.5">
            <button
              type="button"
              onclick="event.stopPropagation(); toggleWishlist(${product.maGiongCay});"
              class="seedling-tool-btn ${isWished ? 'is-pinned bg-rose-50 text-rose-500 border-rose-200' : 'bg-white/95 text-slate-600 hover:bg-brand-600 hover:text-white border-slate-200/90 hover:border-brand-600'} w-8 h-8 rounded shadow-sm border flex items-center justify-center"
              title="${isWished ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}"
            >
              <i class="${isWished ? 'fa-solid fa-heart text-xs' : 'fa-regular fa-heart text-xs'}"></i>
            </button>
            <button
              type="button"
              onclick="event.stopPropagation(); openQuickView(${product.maGiongCay});"
              class="seedling-tool-btn bg-white/95 text-slate-700 hover:bg-brand-600 hover:text-white border border-slate-200/90 hover:border-brand-600 w-8 h-8 rounded shadow-sm flex items-center justify-center"
              title="Xem nhanh chi tiết cây giống"
            >
              <i class="fa-regular fa-eye text-xs"></i>
            </button>
          </div>

          <!-- Clickable Image with Smooth Zoom -->
          <img
            onclick="openQuickView(${product.maGiongCay})"
            src="${product.hinhAnh}"
            alt="${escGuideHtml(product.tenGiongCay)}"
            class="seedling-card-img w-full h-full object-cover cursor-pointer"
            loading="lazy"
            onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';"
          >

          <!-- Subtle Hover Overlay -->
          <div class="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/10 transition-colors duration-300 pointer-events-none"></div>
        </div>

        <!-- Product Body -->
        <div class="p-4 flex-1 flex flex-col justify-between">
          <div>
            <span class="inline-block px-2 py-0.5 rounded bg-emerald-50 text-brand-700 border border-emerald-200/70 text-[10px] font-bold uppercase tracking-wide mb-1.5">
              ${escGuideHtml(product.tenDanhMuc)}
            </span>

            <h3
              onclick="openQuickView(${product.maGiongCay})"
              class="font-heading font-extrabold text-slate-900 text-[15px] group-hover:text-brand-700 transition cursor-pointer line-clamp-2 leading-snug"
            >
              ${escGuideHtml(product.tenGiongCay)}
            </h3>

            <!-- Rating -->
            <div onclick="openQuickView(${product.maGiongCay}, true)" class="flex items-center gap-1 mt-1.5 cursor-pointer group/rate" title="Xem chi tiết đánh giá khách hàng">
              ${displayCount > 0 ? `
                <div class="flex items-center gap-0.5 text-[10px]">
                  ${renderStarsHtml(displayAvg, 'text-[10px]')}
                </div>
                <span class="text-[11px] font-bold text-slate-800 group-hover/rate:text-brand-700">${displayAvg.toFixed(1)}</span>
                <span class="text-[10px] text-slate-400">(${displayCount})</span>
              ` : `
                <div class="flex items-center gap-0.5 text-[10px]">
                  ${renderStarsHtml(0, 'text-[10px]')}
                </div>
                <span class="text-[10px] text-slate-400">Chưa có đánh giá</span>
              `}
            </div>
          </div>

          <!-- Quà tặng cẩm nang -->
          <div class="mt-2.5 pt-2 border-t border-dashed border-emerald-100">
            <p style="background: linear-gradient(90deg, #F6573D 0%, #F54950 100%);" class="text-[10.5px] text-white font-semibold rounded px-2.5 py-1.5 leading-snug shadow-sm">
              <span class="inline-block bg-white text-[#E8433D] font-extrabold text-[9.5px] px-1.5 py-0.5 rounded mr-1.5 uppercase tracking-wide align-middle">Quà tặng</span><span class="align-middle">Tặng kèm cẩm nang gieo trồng chuẩn kỹ sư.</span>
            </p>
          </div>

          <!-- Price & CTA -->
          <div class="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-baseline gap-1.5 whitespace-nowrap">
                <span class="font-heading font-extrabold text-brand-700 text-lg leading-none">
                  ${product.donGia > 0 ? formatVND(product.donGia) : 'Liên hệ'}
                </span>
                ${product.giaGoc > product.donGia && product.donGia > 0 ? `
                  <span class="text-slate-400 text-[11px] line-through">
                    ${formatVND(product.giaGoc)}
                  </span>
                ` : ''}
              </div>
              <span class="text-[11px] font-medium block mt-1 whitespace-nowrap truncate">
                ${isOutOfBatch
                  ? `<span class="text-amber-700 font-semibold">Tạm hết đợt</span>`
                  : `<span class="text-slate-500">Còn <strong class="text-emerald-700">${availStock}</strong> bầu</span>`
                }
              </span>
            </div>

            ${isOutOfBatch ? `
              <button
                type="button"
                onclick="openQuickView(${product.maGiongCay})"
                class="h-9 px-3 rounded bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-brand-700 border border-slate-200 hover:border-emerald-300 text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition"
                title="Xem thông số & cẩm nang giống cây"
              >
                <i class="fa-regular fa-eye text-[11px]"></i> Xem chi tiết
              </button>
            ` : `
              <button
                onclick="addToCart(${product.maGiongCay})"
                class="h-9 px-3 rounded bg-gradient-to-r from-brand-600 to-emerald-600 hover:from-brand-700 hover:to-emerald-700 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-sm hover:scale-[1.03] active:scale-95 transition whitespace-nowrap shrink-0"
                title="Thêm vào giỏ hàng"
              >
                <i class="fa-solid fa-cart-plus text-xs"></i>
                <span>Thêm giỏ</span>
              </button>
            `}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// ================= RENDER FLASH SALE (ƯU ĐÃI MÙA GIỐNG THỰC TỪ MYSQL) =================
let _flashSaleCountdownInterval = null;
let _flashSaleExpiredReloaded = false;

function renderFlashSale() {
  const section = document.getElementById('flashSaleSection');
  const container = document.getElementById('flashSaleContainer');
  if (!container) return;

  const camp = FLASH_SALE_CAMPAIGN;
  const titleEl = document.getElementById('flashSaleTitle');
  const descEl = document.getElementById('flashSaleDesc');

  if (camp && camp.tenChuongTrinh && titleEl) titleEl.innerText = camp.tenChuongTrinh;
  if (camp && descEl) {
    descEl.innerText = camp.moTa || 'Ưu đãi mùa giống áp dụng trực tiếp trên giá bán cho các đợt bầu ươm F1 tuyển chọn';
  }

  let flashItems = [];
  if (camp) {
    if (!camp.dangHoatDong || !Array.isArray(camp.danhSachSanPham) || camp.danhSachSanPham.length === 0) {
      if (section) section.classList.add('hidden');
      container.innerHTML = '';
      return;
    }
    flashItems = camp.danhSachSanPham;
  } else {
    flashItems = PRODUCTS.filter(p => p.dangUuDai);
    if (flashItems.length === 0) {
      if (section) section.classList.add('hidden');
      container.innerHTML = '';
      return;
    }
  }

  if (section) section.classList.remove('hidden');

  container.innerHTML = flashItems.map(item => {
    const itemId = item.maGiongCay;
    const itemName = item.tenGiongCay;
    const itemImg = item.hinhAnh;
    const liveProd = PRODUCTS.find(p => Number(p.maGiongCay) === Number(itemId));
    const itemStock = Number(liveProd?.soLuongTon ?? item.soLuongTon ?? INVENTORY[itemId] ?? 0);
    const quota = Math.max(1, Number(item.soLuongUuDai ?? 50));
    const sold = Math.min(quota, Math.max(0, Number(item.soLuongDaBan ?? item.soLuongUuDaiDaBan ?? 0)));
    const quotaRemaining = Math.max(0, quota - sold);
    const discountPct = Number(item.phanTramGiam ?? 0);
    const salePrice = Number(item.giaUuDai ?? item.donGia ?? 0);
    const basePrice = Number(item.giaGoc ?? salePrice);
    const isOutOfBatch = itemStock <= 0;
    const isQuotaSoldOut = !isOutOfBatch && quotaRemaining <= 0;
    const percentSold = Math.min(100, Math.round((sold / quota) * 100));

    return `
      <div class="bg-white rounded-md p-3 text-slate-800 shadow-lg relative overflow-hidden group flex flex-col justify-between">
        <div>
          <div onclick="openQuickView(${itemId})" class="relative rounded overflow-hidden aspect-[4/3] mb-2.5 cursor-pointer bg-slate-100">
            <img src="${itemImg}" alt="${itemName}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
            <span class="absolute top-2 left-2 ${isOutOfBatch ? 'bg-slate-900/90 text-amber-300' : (isQuotaSoldOut ? 'bg-slate-700 text-white' : 'bg-rose-600 text-white')} text-[10px] font-extrabold px-2 py-0.5 rounded uppercase shadow-xs">
              ${isOutOfBatch ? 'Chờ đợt mới' : (isQuotaSoldOut ? 'Hết suất ưu đãi' : (discountPct > 0 ? `Giảm -${discountPct}%` : 'Ưu đãi mùa giống'))}
            </span>
          </div>

          <h4 onclick="openQuickView(${itemId})" class="font-heading font-bold text-xs sm:text-sm text-slate-900 line-clamp-1 group-hover:text-brand-600 transition cursor-pointer">
            ${itemName}
          </h4>

          <div class="flex items-baseline gap-1.5 mt-0.5">
            <span class="font-heading font-extrabold text-rose-600 text-sm sm:text-base">${formatVND(isQuotaSoldOut ? basePrice : salePrice)}</span>
            ${!isQuotaSoldOut && basePrice > salePrice ? `<span class="text-[11px] text-slate-400 line-through">${formatVND(basePrice)}</span>` : ''}
          </div>

          <!-- Progress Bar thực theo suất ưu đãi MySQL -->
          <div class="mt-2">
            <div class="flex justify-between text-[10px] font-bold text-slate-500 mb-1">
              <span>${isOutOfBatch ? 'Tạm hết đợt hiện tại' : (isQuotaSoldOut ? 'Đã hết suất giảm giá' : `Đã bán ${sold}/${quota} suất`)}</span>
              <span class="text-rose-600">${isOutOfBatch ? '0 bầu' : (isQuotaSoldOut ? '100%' : `Còn ${Math.min(itemStock, quotaRemaining)}`)}</span>
            </div>
            <div class="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div class="bg-gradient-to-r from-amber-500 to-rose-500 h-1.5 rounded-full transition-all duration-300" style="width: ${(isOutOfBatch || isQuotaSoldOut) ? 100 : Math.max(percentSold, sold > 0 ? 8 : 0)}%"></div>
            </div>
          </div>
        </div>

        ${isOutOfBatch ? `
          <button type="button" onclick="openQuickView(${itemId})" class="w-full mt-2.5 py-1.5 px-2 rounded bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-[11px] font-bold flex items-center justify-center gap-1.5 transition">
            <i class="fa-regular fa-eye text-[11px]"></i> Xem chi tiết giống
          </button>
        ` : isQuotaSoldOut ? `
          <button type="button" onclick="addToCart(${itemId})" class="w-full mt-2.5 py-1.5 px-2 rounded bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition">
            <i class="fa-solid fa-cart-plus text-[11px]"></i> Mua giá gốc (${formatVND(basePrice)})
          </button>
        ` : `
          <button
            type="button"
            onclick="addToCart(${itemId})"
            class="w-full mt-2.5 py-1.5 rounded text-white text-xs font-extrabold transition flex items-center justify-center gap-1.5 shadow flash-cta-blink"
          >
            <i class="fa-solid fa-cart-plus text-[11px]"></i> Chớp Lấy Giá Sốc
          </button>
        `}
      </div>
    `;
  }).join('');

  startCountdownTimer();
}

// ================= FLASH SALE TIMER (ĐỒNG HỒ THỰC THEO MYSQL ngayKetThucIso) =================
function startCountdownTimer() {
  if (_flashSaleCountdownInterval) {
    clearInterval(_flashSaleCountdownInterval);
    _flashSaleCountdownInterval = null;
  }
  _flashSaleExpiredReloaded = false;

  const daysWrap = document.getElementById('daysTimerWrap');
  const daysColon = document.getElementById('daysTimerColon');
  const daysEl = document.getElementById('daysTimer');
  const hoursEl = document.getElementById('hoursTimer');
  const minEl = document.getElementById('minutesTimer');
  const secEl = document.getElementById('secondsTimer');

  const computeRemaining = () => {
    const endIso = FLASH_SALE_CAMPAIGN?.ngayKetThucIso;
    if (endIso) {
      const targetMs = new Date(endIso).getTime();
      if (!Number.isNaN(targetMs)) {
        return Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      }
    }
    if (typeof FLASH_SALE_CAMPAIGN?.soGiayConLai === 'number') {
      return Math.max(0, FLASH_SALE_CAMPAIGN.soGiayConLai);
    }
    return 0;
  };

  const renderTick = () => {
    const totalSeconds = computeRemaining();
    const d = Math.floor(totalSeconds / 86400);
    const h = Math.floor((totalSeconds % 86400) / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;

    if (daysWrap && daysColon) {
      daysWrap.classList.toggle('hidden', d <= 0);
      daysColon.classList.toggle('hidden', d <= 0);
    }
    if (daysEl) daysEl.innerText = String(d).padStart(2, '0');
    if (hoursEl) hoursEl.innerText = String(h).padStart(2, '0');
    if (minEl) minEl.innerText = String(m).padStart(2, '0');
    if (secEl) secEl.innerText = String(s).padStart(2, '0');

    if (totalSeconds <= 0 && FLASH_SALE_CAMPAIGN?.dangHoatDong && !_flashSaleExpiredReloaded) {
      _flashSaleExpiredReloaded = true;
      clearInterval(_flashSaleCountdownInterval);
      _flashSaleCountdownInterval = null;
      loadProductsFromApi();
    }
  };

  renderTick();
  _flashSaleCountdownInterval = setInterval(renderTick, 1000);
}

// ================= CATEGORY FILTER & SEARCH =================
function filterByCategory(cat) {
  isWishlistFilterActive = false;
  const catStr = String(cat || 'all');
  currentCategory = catStr;
  selectedCategories = catStr === 'all' ? [] : [catStr];
  renderProducts();
  const sec = document.getElementById('productsSection');
  if (sec && window.scrollY < 100) {
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function showLiveDropdown(term) {
  const dropdown = document.getElementById('searchLiveResults');
  if (!dropdown) return;
  const cleanTerm = (term || '').trim().toLowerCase();
  if (!cleanTerm) {
    dropdown.classList.add('hidden');
    dropdown.innerHTML = '';
    return;
  }

  const matches = PRODUCTS.filter(p => 
    p.tenGiongCay.toLowerCase().includes(cleanTerm) ||
    (p.moTa || '').toLowerCase().includes(cleanTerm) ||
    (p.tenDanhMuc || '').toLowerCase().includes(cleanTerm)
  ).slice(0, 5);

  if (matches.length === 0) {
    dropdown.innerHTML = `
      <div class="p-3 text-xs text-slate-500 text-center">
        Không tìm thấy giống cây nào khớp với "<strong>${cleanTerm}</strong>"
      </div>
    `;
    dropdown.classList.remove('hidden');
    return;
  }

  dropdown.innerHTML = `
    <div class="p-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] font-bold text-slate-600">
      <span>Đang tìm: "<strong>${cleanTerm}</strong>" (${matches.length} cây giống)</span>
      <span class="text-brand-700 cursor-pointer hover:underline" onclick="handleSearchSubmit()">Xem tất cả &rarr;</span>
    </div>
    <div class="divide-y divide-slate-100">
      ${matches.map(p => `
        <div onclick="openQuickView(${p.maGiongCay}); document.getElementById('searchLiveResults')?.classList.add('hidden');" class="p-2.5 hover:bg-emerald-50/60 cursor-pointer flex items-center gap-3 transition">
          <img src="${p.hinhAnh}" alt="${p.tenGiongCay}" class="w-10 h-10 rounded object-cover border border-emerald-100 shrink-0">
          <div class="flex-1 min-w-0">
            <p class="text-xs font-bold text-slate-800 truncate">${p.tenGiongCay}</p>
            <p class="text-[11px] font-semibold text-brand-700">${formatVND(p.donGia)}</p>
          </div>
        </div>
      `).join('')}
    </div>
  `;
  dropdown.classList.remove('hidden');
}

// Close live search dropdown when clicking outside
document.addEventListener('click', function(e) {
  const searchBox = document.getElementById('desktopSearchInput');
  const dropdown = document.getElementById('searchLiveResults');
  if (dropdown && searchBox && !searchBox.contains(e.target) && !dropdown.contains(e.target)) {
    dropdown.classList.add('hidden');
  }
});

function handleSearch(term) {
  if (term.trim()) {
    isWishlistFilterActive = false;
  }
  currentSearchTerm = term.trim();
  // Synchronize desktop & mobile input values
  const dInput = document.getElementById('desktopSearchInput');
  const mInput = document.getElementById('mobileSearchInput');
  if (dInput && dInput.value !== term) dInput.value = term;
  if (mInput && mInput.value !== term) mInput.value = term;
  showLiveDropdown(term);
  renderProducts();
}


function handleSearchSubmit(e) {
  if (e) e.preventDefault();
  closeAllFullPageViews();
  const dInput = document.getElementById('desktopSearchInput');
  const mInput = document.getElementById('mobileSearchInput');
  const term = (dInput?.value || mInput?.value || '').trim();
  currentSearchTerm = term;
  const dropdown = document.getElementById('searchLiveResults');
  if (dropdown) dropdown.classList.add('hidden');
  renderProducts();
  
  navigateHomeSection('productsSection');
  if (term) {
    showToast(`Đang hiển thị kết quả cho từ khóa: "${term}"`, 'info');
  }
}

function handleSort(sortType) {
  currentSort = sortType;
  const desk = document.getElementById('sortSelect');
  const mob = document.getElementById('sortSelectMobile');
  if (desk && desk.value !== sortType) desk.value = sortType;
  if (mob && mob.value !== sortType) mob.value = sortType;
  renderProducts();
}

function resetFilters() {
  isWishlistFilterActive = false;
  currentCategory = 'all';
  selectedCategories = [];
  currentStatusFilter = 'all';
  catalogCategorySearchTerm = '';
  currentSearchTerm = '';
  const desktopSearch = document.getElementById('desktopSearchInput');
  const mobileSearch = document.getElementById('mobileSearchInput');
  const catSearch = document.getElementById('catalogCategorySearch');
  if (desktopSearch) desktopSearch.value = '';
  if (mobileSearch) mobileSearch.value = '';
  if (catSearch) catSearch.value = '';
  const dropdown = document.getElementById('searchLiveResults');
  if (dropdown) dropdown.classList.add('hidden');
  renderProducts();
}


// ================= WISHLIST =================
function loadUserWishlist() {
  if (!currentUser) {
    wishlist = [];
    updateWishlistUI();
    return;
  }
  try {
    const userKey = `hoanong_wishlist_${currentUser.maNguoiDung}`;
    const saved = localStorage.getItem(userKey);
    if (saved) {
      wishlist = JSON.parse(saved);
    } else {
      const generalWish = localStorage.getItem('hoanong_wishlist') || localStorage.getItem('ngocqui_wishlist');
      wishlist = generalWish ? JSON.parse(generalWish) : [];
      if (wishlist.length > 0) {
        localStorage.setItem(userKey, JSON.stringify(wishlist));
      }
    }
  } catch (e) {
    wishlist = [];
  }
  updateWishlistUI();
}

function saveUserWishlist() {
  if (!currentUser) return;
  try {
    const userKey = `hoanong_wishlist_${currentUser.maNguoiDung}`;
    localStorage.setItem(userKey, JSON.stringify(wishlist));
    localStorage.setItem('hoanong_wishlist', JSON.stringify(wishlist));
  } catch (e) {}
}

function toggleWishlist(productId) {
  if (!currentUser) {
    showToast('Bạn đang duyệt với tư cách Khách Vãng Lai. Vui lòng đăng nhập để lưu sản phẩm yêu thích!', 'error');
    openLoginModal('customer');
    return;
  }

  const idx = wishlist.findIndex(id => String(id) === String(productId));
  const product = PRODUCTS.find(p => String(p.maGiongCay) === String(productId));
  if (idx > -1) {
    wishlist.splice(idx, 1);
    if (product) showToast(`Đã bỏ ${product.tenGiongCay} khỏi yêu thích`, 'info');
  } else {
    wishlist.push(productId);
    if (product) showToast(`Đã thêm ${product.tenGiongCay} vào yêu thích`, 'success');
  }

  saveUserWishlist();
  updateWishlistUI();
  renderProducts();
}

function updateWishlistUI() {
  const wishEl = document.getElementById('wishlistCount');
  if (wishEl) wishEl.innerText = currentUser ? wishlist.length : 0;
}

function toggleWishlistModal() {
  if (!currentUser) {
    showToast('Bạn đang duyệt với tư cách Khách Vãng Lai. Vui lòng đăng nhập để xem danh sách sản phẩm yêu thích!', 'error');
    openLoginModal('customer');
    return;
  }

  if (isWishlistFilterActive) {
    isWishlistFilterActive = false;
    renderProducts();
    showToast('Đã quay lại hiển thị tất cả cây giống', 'info');
    return;
  }

  if (wishlist.length === 0) {
    showToast('Danh sách yêu thích của bạn chưa có sản phẩm nào. Hãy bấm biểu tượng trái tim trên sản phẩm để lưu lại!', 'info');
    return;
  }

  // Kích hoạt chế độ chỉ hiển thị sản phẩm yêu thích
  closeAllFullPageViews();
  isWishlistFilterActive = true;
  currentCategory = 'all';
  currentSearchTerm = '';

  const buttons = document.querySelectorAll('.cat-btn');
  buttons.forEach(btn => {
    if (btn.dataset.category === 'all') {
      btn.className = 'cat-btn active px-4 py-2 rounded text-xs font-bold transition bg-brand-600 text-white shadow-sm';
    } else {
      btn.className = 'cat-btn px-4 py-2 rounded text-xs font-bold transition bg-white text-slate-600 hover:bg-brand-50 border border-slate-200';
    }
  });

  renderProducts();

  const pSection = document.getElementById('productsSection');
  if (pSection) {
    pSection.scrollIntoView({ behavior: 'smooth' });
  }

  const count = PRODUCTS.filter(p => wishlist.some(id => String(id) === String(p.maGiongCay))).length;
  showToast(`Đang hiển thị ${count} sản phẩm bạn đã yêu thích`, 'success');
}

function clearWishlistFilter() {
  isWishlistFilterActive = false;
  renderProducts();
}


// Quick View Modal (Chi tiết sản phẩm + Điểm sao trung bình & Đánh giá khách hàng)
let quickReviewRating = 5;
let quickReviewUploadedMedia = [];

function renderReviewMediaHtml(mediaList, indentCls = '') {
  if (!Array.isArray(mediaList) || mediaList.length === 0) return '';
  return `
    <div class="${indentCls} flex flex-wrap gap-2 pt-1">
      ${mediaList.map(m => {
        const url = resolveUploadedImageUrl(m.url);
        if (m.type === 'video') {
          return `
            <div class="relative w-36 h-24 rounded overflow-hidden bg-slate-900 border border-slate-200 shadow-2xs">
              <video src="${escGuideHtml(url)}" controls preload="metadata" class="w-full h-full object-cover"></video>
            </div>
          `;
        }
        return `
          <a href="${escGuideHtml(url)}" target="_blank" rel="noopener noreferrer" class="block w-24 h-24 rounded overflow-hidden border border-slate-200 hover:border-brand-400 shadow-2xs transition group" title="Bấm để xem ảnh lớn">
            <img src="${escGuideHtml(url)}" alt="Ảnh đánh giá" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=300&q=80';">
          </a>
        `;
      }).join('')}
    </div>
  `;
}

function renderQuickReviewMediaPreview() {
  const box = document.getElementById('quickReviewMediaPreview');
  if (!box) return;
  if (quickReviewUploadedMedia.length === 0) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = quickReviewUploadedMedia.map((m, idx) => {
    const url = resolveUploadedImageUrl(m.url);
    return `
      <div class="relative rounded overflow-hidden border border-emerald-200 bg-white h-20 group">
        ${m.type === 'video'
          ? `<video src="${escGuideHtml(url)}" muted class="w-full h-full object-cover"></video><span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-bold">Video</span>`
          : `<img src="${escGuideHtml(url)}" alt="Preview" class="w-full h-full object-cover">`
        }
        <button type="button" onclick="removeQuickReviewMedia(${idx})" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] flex items-center justify-center shadow hover:bg-rose-700" title="Xóa tệp này">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    `;
  }).join('');
}

function removeQuickReviewMedia(idx) {
  quickReviewUploadedMedia.splice(idx, 1);
  renderQuickReviewMediaPreview();
}

async function handleUploadQuickReviewMedia(fileInput) {
  const files = Array.from(fileInput?.files || []);
  if (files.length === 0) return;
  const remaining = Math.max(0, 4 - quickReviewUploadedMedia.length);
  if (remaining === 0) {
    showToast('Tối đa 4 ảnh / video cho mỗi đánh giá!', 'warning');
    fileInput.value = '';
    return;
  }
  const btn = document.getElementById('quickReviewMediaUploadBtn');
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Đang tải...`;
  }
  try {
    for (const file of files.slice(0, remaining)) {
      const uploaded = await uploadSingleReviewMediaFile(file);
      if (uploaded) quickReviewUploadedMedia.push(uploaded);
    }
    renderQuickReviewMediaPreview();
  } finally {
    fileInput.value = '';
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

function setQuickReviewRating(val) {
  quickReviewRating = val;
  const container = document.getElementById('quickStarRatingSelect');
  const valEl = document.getElementById('quickStarRatingValue');
  if (valEl) valEl.innerText = `${val} / 5 sao`;
  if (container) {
    const btns = container.querySelectorAll('button[data-star]');
    btns.forEach(btn => {
      const s = Number(btn.dataset.star);
      btn.className = s <= val
        ? 'text-xl text-amber-400 hover:scale-110 transition'
        : 'text-xl text-slate-300 hover:text-amber-300 hover:scale-110 transition';
    });
  }
}

async function handleSubmitQuickViewReview(productId) {
  if (!currentUser) {
    showToast('Vui lòng đăng nhập để đánh giá sản phẩm!', 'error');
    openLoginModal('customer');
    return;
  }
  const quota = getCurrentUserProductReviewQuota(productId);
  if (quota.purchasedCount <= 0) {
    showToast('Bạn chỉ có thể đánh giá sau khi đơn hàng giao thành công và bạn đã bấm "Xác nhận đã nhận hàng"!', 'warning');
    return;
  }
  if (quota.remainingCount <= 0) {
    showToast(`Mỗi lượt mua chỉ được đánh giá 1 lần! Bạn đã đánh giá đủ ${quota.reviewedCount}/${quota.purchasedCount} lượt mua cho giống cây này.`, 'warning');
    return;
  }

  const commentInput = document.getElementById('quickReviewComment');
  const comment = (commentInput?.value || '').trim();
  if (!comment) {
    showToast('Vui lòng nhập nội dung nhận xét của bạn!', 'error');
    return;
  }

  const mediaPayload = quickReviewUploadedMedia.map(m => ({ url: m.url, type: m.type }));
  const product = PRODUCTS.find(p => Number(p.maGiongCay) === Number(productId));
  let savedReview = null;
  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/customer/reviews?customer_id=${currentUser.maNguoiDung}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maGiongCay: productId, soSao: quickReviewRating, noiDung: comment, hinhAnhVideo: mediaPayload })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Không thể gửi đánh giá sản phẩm!', 'error');
        return;
      }
      savedReview = data;
    } catch (err) {
      showToast('Lỗi kết nối máy chủ khi gửi đánh giá!', 'error');
      return;
    }
  }

  const newRev = savedReview || {
    maDanhGia: Date.now(),
    maGiongCay: productId,
    tenGiongCay: product ? product.tenGiongCay : 'Cây giống Hoa Nông Seedlings',
    maNguoiDung: currentUser.maNguoiDung,
    hoTen: currentUser.hoTen || 'Khách hàng',
    soSao: quickReviewRating,
    noiDung: comment,
    hinhAnhVideo: mediaPayload,
    ngayDanhGia: new Date().toLocaleDateString('vi-VN') + ' ' + new Date().toLocaleTimeString('vi-VN'),
    phanHoi: null,
    nguoiPhanHoi: null,
    ngayPhanHoi: null
  };

  REVIEWS.unshift(newRev);
  quickReviewUploadedMedia = [];
  if (isApiConnected) {
    await loadProductsFromApi();
  } else {
    renderProducts();
  }
  renderDynamicReviews();
  renderCustomerOrders();
  if (typeof renderCustomerReviewOrders === 'function') renderCustomerReviewOrders();
  if (typeof renderSalesReviews === 'function') renderSalesReviews();
  showToast('Cảm ơn bạn đã gửi đánh giá sản phẩm!', 'success');
  openQuickView(productId, true);
}

let currentQuickViewProductId = null;
let currentQuickViewReviewFilter = 'all'; // 'all' | '5' | '4' | '3' | '2' | '1' | 'media'

function _buildQuickViewReviewFilterBarHtml(revStats) {
  const mediaCount = revStats.reviews.filter(r => Array.isArray(r.hinhAnhVideo) && r.hinhAnhVideo.length > 0).length;
  const pills = [
    { key: 'all', label: `Tất cả (${revStats.count})` },
    ...[5, 4, 3, 2, 1].map(star => ({
      key: String(star),
      label: `${star} sao (${revStats.breakdown[star] || 0})`
    })),
    { key: 'media', label: `Có hình ảnh / video (${mediaCount})` }
  ];

  return pills.map(p => {
    const active = currentQuickViewReviewFilter === p.key;
    const cls = active
      ? 'px-3 py-1.5 rounded text-xs font-bold bg-brand-600 text-white border border-brand-600 shadow-xs transition flex items-center gap-1.5'
      : 'px-3 py-1.5 rounded text-xs font-semibold bg-white hover:bg-emerald-50 text-slate-700 border border-slate-200 hover:border-brand-300 transition flex items-center gap-1.5';
    return `<button type="button" onclick="setQuickViewReviewFilter('${p.key}')" class="${cls}">${p.icon ? `<i class="${p.icon}"></i>` : ''}${p.label}</button>`;
  }).join('');
}

function _buildQuickViewReviewsListHtml(revStats) {
  const filtered = revStats.reviews.filter(r => {
    if (currentQuickViewReviewFilter === 'all') return true;
    if (currentQuickViewReviewFilter === 'media') return Array.isArray(r.hinhAnhVideo) && r.hinhAnhVideo.length > 0;
    return Math.round(Number(r.soSao) || 0) === Number(currentQuickViewReviewFilter);
  });

  if (revStats.reviews.length === 0) {
    return `
      <div class="p-6 text-center rounded-md bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-400">
        
        Chưa có đánh giá nào cho sản phẩm này. Hãy là người đầu tiên chia sẻ trải nghiệm sau khi nhận hàng!
      </div>
    `;
  }

  if (filtered.length === 0) {
    return `
      <div class="p-6 text-center rounded-md bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 space-y-2">
        
        <p>Không có đánh giá nào khớp bộ lọc đang chọn.</p>
        <button type="button" onclick="setQuickViewReviewFilter('all')" class="px-3 py-1.5 rounded bg-white hover:bg-emerald-50 text-brand-700 border border-emerald-200 font-bold text-[11px] transition">
          Xem tất cả đánh giá
        </button>
      </div>
    `;
  }

  return filtered.map(r => `
    <div class="p-4 rounded-md bg-white border border-slate-200/80 space-y-2 shadow-2xs">
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-full bg-brand-100 text-brand-700 font-bold text-xs flex items-center justify-center shrink-0">
            ${(r.hoTen || 'K').charAt(0).toUpperCase()}
          </div>
          <div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-bold text-xs text-slate-900">${escGuideHtml(r.hoTen)}</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã mua hàng</span>
            </div>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="flex items-center gap-0.5 text-[10px]">${renderStarsHtml(r.soSao, 'text-[10px]')}</span>
              <span class="text-[10px] text-slate-400">• ${escGuideHtml(r.ngayDanhGia || '')}</span>
            </div>
          </div>
        </div>
        <span class="text-xs font-extrabold text-amber-600 shrink-0">${r.soSao}.0 ★</span>
      </div>
      <p class="text-xs text-slate-700 leading-relaxed pl-10">"${escGuideHtml(r.noiDung)}"</p>
      ${renderReviewMediaHtml(r.hinhAnhVideo, 'pl-10')}
      ${r.phanHoi ? `
        <div class="ml-10 p-2.5 rounded bg-blue-50/80 border border-blue-100 text-xs text-blue-900">
          <p class="font-bold text-[11px] text-blue-700 flex items-center gap-1">
            ${escGuideHtml(r.nguoiPhanHoi || 'Nhân viên bán hàng')}:
          </p>
          <p class="mt-0.5">${escGuideHtml(r.phanHoi)}</p>
        </div>
      ` : ''}
    </div>
  `).join('');
}

function setQuickViewReviewFilter(filterKey = 'all') {
  currentQuickViewReviewFilter = filterKey;
  if (!currentQuickViewProductId) return;
  const revStats = getProductReviewStats(currentQuickViewProductId);
  const barEl = document.getElementById('quickViewReviewFilterBar');
  const listEl = document.getElementById('quickViewReviewsList');
  if (barEl) barEl.innerHTML = _buildQuickViewReviewFilterBarHtml(revStats);
  if (listEl) listEl.innerHTML = _buildQuickViewReviewsListHtml(revStats);
}

function _renderRecommendedSeedlingCard(item, badgeHtml = '') {
  const itemStock = Number(item.soLuongTon ?? INVENTORY[item.maGiongCay] ?? 0);
  const outOfBatch = itemStock <= 0;
  const itemRevStats = getProductReviewStats(item.maGiongCay);
  const itemAvg = itemRevStats.count > 0 ? itemRevStats.avg : (Number(item.soLuotDanhGia) > 0 ? Number(item.soSaoTrungBinh) : 0);
  const itemCount = itemRevStats.count > 0 ? itemRevStats.count : Number(item.soLuotDanhGia || 0);
  const itemSold = Number(item.soLuongDaBan || 0);
  const disc = item.giaGoc > item.donGia ? Math.round(((item.giaGoc - item.donGia) / item.giaGoc) * 100) : 0;

  return `
    <div onclick="openQuickView(${item.maGiongCay})" class="bg-white rounded-md border border-emerald-100 overflow-hidden shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col cursor-pointer group">
      <div class="relative aspect-[4/3] bg-slate-100 overflow-hidden">
        <img src="${item.hinhAnh}" alt="${escGuideHtml(item.tenGiongCay)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
        <div class="absolute top-2.5 left-2.5 flex flex-col gap-1 items-start">
          ${badgeHtml}
          ${!outOfBatch && disc > 0 ? `<span class="bg-rose-500 text-white font-bold text-[10px] px-2 py-0.5 rounded shadow-xs">-${disc}%</span>` : ''}
        </div>
        ${outOfBatch ? `
          <span class="absolute bottom-2 left-2 bg-slate-900/85 text-amber-300 text-[10px] font-bold px-2 py-0.5 rounded">Chờ đợt mới</span>
        ` : ''}
      </div>

      <div class="p-3.5 flex-1 flex flex-col justify-between space-y-2">
        <div>
          <span class="text-[10px] font-bold text-brand-700 uppercase tracking-wider block">${escGuideHtml(item.tenDanhMuc || 'Giống cây F1')}</span>
          <h5 class="font-heading font-bold text-sm text-slate-900 group-hover:text-brand-700 transition line-clamp-2 leading-snug mt-0.5">${escGuideHtml(item.tenGiongCay)}</h5>
          <div class="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-slate-500">
            <span class="flex items-center gap-1">
              ${renderStarsHtml(itemAvg, 'text-[10px]')}
              <span class="font-semibold text-slate-700">${itemCount > 0 ? itemAvg.toFixed(1) : 'Mới'}</span>
            </span>
            ${itemSold > 0 ? `<span class="text-[10px] font-semibold text-orange-600">Đã bán ${itemSold}</span>` : ''}
          </div>
        </div>

        <div class="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          <div>
            <span class="font-heading font-extrabold text-brand-700 text-base">${formatVND(item.donGia)}</span>
            ${item.giaGoc > item.donGia ? `<span class="text-[11px] text-slate-400 line-through ml-1">${formatVND(item.giaGoc)}</span>` : ''}
          </div>
          <span class="text-[11px] font-bold text-brand-700 group-hover:translate-x-0.5 transition flex items-center gap-1">
            Xem 
          </span>
        </div>
      </div>
    </div>
  `;
}

function openQuickView(productId, scrollToReviews = false) {
  const product = PRODUCTS.find(p => Number(p.maGiongCay) === Number(productId));
  if (!product) return;

  closeAllFullPageViews('quickViewBackdrop');
  syncSiteTopShellOffset();
  currentQuickViewProductId = product.maGiongCay;
  if (typeof pushAppRoute === 'function') pushAppRoute(`/san-pham/${product.maGiongCay}`);
  currentQuickViewReviewFilter = 'all';
  quickReviewRating = 5;
  quickReviewUploadedMedia = [];
  const revStats = getProductReviewStats(product.maGiongCay);
  const reviewQuota = getCurrentUserProductReviewQuota(product.maGiongCay);
  const canReview = reviewQuota.canReview;
  const availStock = Number(product.soLuongTon ?? INVENTORY[product.maGiongCay] ?? 0);
  const isOutOfBatch = availStock <= 0;
  const isWished = wishlist.some(id => String(id) === String(product.maGiongCay));
  const discountPercent = product.giaGoc > product.donGia
    ? Math.round(((product.giaGoc - product.donGia) / product.giaGoc) * 100)
    : 0;
  const soldTotal = Number(product.soLuongDaBan || 0);

  // Update top sticky bar breadcrumb
  const bcEl = document.getElementById('quickViewBreadcrumb');
  if (bcEl) {
    bcEl.innerHTML = `
      <span onclick="closeQuickView()" class="hover:text-brand-700 cursor-pointer transition shrink-0">Trang chủ</span>
      <span class="text-slate-300">/</span>
      <span onclick="closeQuickView(); filterByCategory('${escGuideHtml(product.maDanhMuc)}');" class="hover:text-brand-700 cursor-pointer transition shrink-0">${escGuideHtml(product.tenDanhMuc)}</span>
      <span class="text-slate-300">/</span>
      <span class="font-bold text-slate-800 truncate">${escGuideHtml(product.tenGiongCay)}</span>
    `;
  }

  // Compute Related Seedlings (same category, up to 4) & Best-Selling Seedlings (sorted by real soLuongDaBan + reviews, up to 4)
  const otherProducts = PRODUCTS.filter(p => Number(p.maGiongCay) !== Number(product.maGiongCay));
  const sameCategory = otherProducts.filter(p => String(p.maDanhMuc) === String(product.maDanhMuc));
  const fallbackRelated = otherProducts.filter(p => String(p.maDanhMuc) !== String(product.maDanhMuc));
  const relatedProducts = [...sameCategory, ...fallbackRelated].slice(0, 4);

  const bestSellingProducts = [...otherProducts]
    .sort((a, b) => {
      const soldDiff = Number(b.soLuongDaBan || 0) - Number(a.soLuongDaBan || 0);
      if (soldDiff !== 0) return soldDiff;
      const revDiff = Number(b.soLuotDanhGia || 0) - Number(a.soLuotDanhGia || 0);
      if (revDiff !== 0) return revDiff;
      return Number(b.soSaoTrungBinh || 0) - Number(a.soSaoTrungBinh || 0);
    })
    .slice(0, 4);

  const breakdownHtml = [5, 4, 3, 2, 1].map(star => {
    const cnt = revStats.breakdown[star] || 0;
    const pct = revStats.count > 0 ? Math.round((cnt / revStats.count) * 100) : 0;
    return `
      <button type="button" onclick="setQuickViewReviewFilter('${star}')" class="w-full flex items-center gap-2 text-[11px] px-1.5 py-1 rounded hover:bg-white transition text-left" title="Lọc đánh giá ${star} sao">
        <span class="w-8 font-bold text-slate-600 flex items-center gap-0.5">${star}<i class="fa-solid fa-star text-amber-400 text-[10px]"></i></span>
        <div class="flex-1 h-2 bg-slate-200/80 rounded-full overflow-hidden">
          <div class="h-full bg-amber-400 rounded transition-all" style="width: ${pct}%"></div>
        </div>
        <span class="w-6 text-right text-slate-500 font-semibold">${cnt}</span>
      </button>
    `;
  }).join('');

  let writeReviewBoxHtml = '';
  if (canReview) {
    writeReviewBoxHtml = `
      <div class="p-4 rounded-md bg-emerald-50/70 border border-emerald-200 space-y-2.5">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <h5 class="font-bold text-xs text-emerald-950 flex items-center gap-1.5">
              <i class="fa-solid fa-pen-to-square text-emerald-600"></i> Viết đánh giá của bạn
            </h5>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-white text-emerald-800 border border-emerald-200">
              Còn ${reviewQuota.remainingCount} lượt (đã dùng ${reviewQuota.reviewedCount}/${reviewQuota.purchasedCount} lượt mua)
            </span>
          </div>
          <span id="quickStarRatingValue" class="text-xs font-extrabold text-amber-700">5 / 5 sao</span>
        </div>
        <div id="quickStarRatingSelect" class="flex items-center gap-1.5">
          ${[1, 2, 3, 4, 5].map(s => `
            <button type="button" data-star="${s}" onclick="setQuickReviewRating(${s})" class="text-xl text-amber-400 hover:scale-110 transition">★</button>
          `).join('')}
        </div>
        <textarea id="quickReviewComment" rows="2" placeholder="Chia sẻ cảm nhận thực tế về cây giống, bầu ươm, tỷ lệ sống..." class="w-full px-3 py-2 rounded border border-emerald-200 bg-white text-xs focus:ring-2 focus:ring-brand-500 focus:outline-none"></textarea>
        <div id="quickReviewMediaPreview" class="hidden grid grid-cols-4 gap-2"></div>
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <input type="file" id="quickReviewMediaInput" accept="image/*,video/*" multiple class="hidden" onchange="handleUploadQuickReviewMedia(this)">
            <button type="button" id="quickReviewMediaUploadBtn" onclick="document.getElementById('quickReviewMediaInput').click()" class="px-3 py-1.5 rounded bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5">
              <i class="fa-solid fa-cloud-arrow-up"></i> Thêm ảnh / video
            </button>
          </div>
          <button type="button" onclick="handleSubmitQuickViewReview(${product.maGiongCay})" class="px-4 py-2 rounded bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-sm transition flex items-center gap-1.5">
            Gửi Đánh Giá
          </button>
        </div>
      </div>
    `;
  } else if (reviewQuota.purchasedCount > 0) {
    writeReviewBoxHtml = `
      <div class="p-3.5 rounded-md bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2.5">
        
        <span>Bạn đã đánh giá đủ <strong>${reviewQuota.reviewedCount}/${reviewQuota.purchasedCount} lượt mua</strong> cho giống cây này. Mỗi lượt mua mới sau khi xác nhận nhận hàng sẽ mở thêm 1 lượt đánh giá.</span>
      </div>
    `;
  } else {
    writeReviewBoxHtml = `
      <div class="p-3.5 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
        
        <span>Chỉ khách hàng đã mua giống cây này và xác nhận đã nhận hàng tại mục <strong>Lịch sử đơn hàng</strong> mới có thể gửi đánh giá (1 lượt mua = 1 lượt đánh giá).</span>
      </div>
    `;
  }

  const reviewFilterBarHtml = _buildQuickViewReviewFilterBarHtml(revStats);
  const reviewsListHtml = _buildQuickViewReviewsListHtml(revStats);

  const content = document.getElementById('quickViewContent');
  content.innerHTML = `
    <!-- KHỐI 1: THÔNG TIN CHÍNH CÂY GIỐNG (2 CỘT RỘNG RÃI) -->
    <div class="bg-white rounded-lg border border-emerald-100 shadow-sm overflow-hidden">
      <div class="grid lg:grid-cols-12 gap-6 lg:gap-8 p-5 sm:p-7">
        <!-- Cột trái: Ảnh cây giống & cam kết ngắn -->
        <div class="lg:col-span-5 space-y-3.5">
          <div class="relative bg-slate-100 rounded-md aspect-[4/3] overflow-hidden border border-emerald-100 shadow-xs">
            <img src="${product.hinhAnh}" alt="${escGuideHtml(product.tenGiongCay)}" class="w-full h-full object-cover block" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
            <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <span class="bg-brand-600 text-white font-bold text-[11px] px-3 py-1 rounded uppercase tracking-wider shadow-sm">
                ${escGuideHtml(product.tenDanhMuc)}
              </span>
              ${!isOutOfBatch && discountPercent > 0 ? `
                <span class="bg-rose-500 text-white font-bold text-[11px] px-2.5 py-1 rounded shadow-sm">-${discountPercent}%</span>
              ` : ''}
            </div>
            <button type="button" onclick="toggleWishlist(${product.maGiongCay}); openQuickView(${product.maGiongCay});" class="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 hover:bg-white shadow-md flex items-center justify-center transition" title="Lưu vào yêu thích">
              <i class="${isWished ? 'fa-solid fa-heart text-rose-500' : 'fa-regular fa-heart text-slate-500 hover:text-rose-500'}"></i>
            </button>
          </div>

          <!-- 3 ô cam kết gọn dưới ảnh (đồng bộ tông xanh pastel chuẩn F1) -->
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="p-2.5 rounded bg-emerald-50/70 border border-emerald-100">
              
              <p class="text-[11px] font-bold text-slate-800">Chuẩn F1</p>
              <p class="text-[10px] text-slate-500">Thuần giống 100%</p>
            </div>
            <div class="p-2.5 rounded bg-emerald-50/70 border border-emerald-100">
              
              <p class="text-[11px] font-bold text-slate-800">Tươi khỏe xuất vườn</p>
              <p class="text-[10px] text-slate-500">Tỷ lệ sống cao</p>
            </div>
            <div class="p-2.5 rounded bg-emerald-50/70 border border-emerald-100">
              
              <p class="text-[11px] font-bold text-slate-800">Tặng cẩm nang</p>
              <p class="text-[10px] text-slate-500">Chuẩn kỹ sư</p>
            </div>
          </div>
        </div>

        <!-- Cột phải: Thông tin giá, thông số sinh trưởng & đặt mua -->
        <div class="lg:col-span-7 flex flex-col justify-between space-y-4">
          <div class="space-y-3">
            <div class="flex items-center flex-wrap gap-x-4 gap-y-1 text-xs">
              <div onclick="document.getElementById('quickViewReviewsSection')?.scrollIntoView({ behavior: 'smooth' })" class="flex items-center gap-1.5 cursor-pointer hover:opacity-80 transition">
                <span class="flex items-center gap-0.5">${renderStarsHtml(revStats.avg, 'text-xs')}</span>
                ${revStats.count > 0
                  ? `<span class="font-extrabold text-slate-900">${revStats.avg.toFixed(1)}</span><span class="text-slate-500">(${revStats.count} đánh giá)</span>`
                  : `<span class="text-slate-400 font-medium">Chưa có đánh giá</span>`
                }
              </div>
              <span class="text-slate-300">|</span>
              <span class="text-slate-600 font-semibold">Đã bán: <strong class="text-slate-900">${soldTotal}</strong></span>
              <span class="text-slate-300">|</span>
              <span class="text-slate-600">${escGuideHtml(product.xuatXu)}</span>
            </div>

            <h1 class="font-heading font-extrabold text-2xl sm:text-3xl text-slate-900 leading-tight">${escGuideHtml(product.tenGiongCay)}</h1>

            ${product.moTa ? `<p class="text-xs sm:text-sm text-slate-600 leading-relaxed">${escGuideHtml(product.moTa)}</p>` : ''}

            <div class="flex items-baseline gap-2.5 flex-wrap p-3.5 rounded-md bg-gradient-to-r from-emerald-50/80 to-brand-50/50 border border-emerald-100">
              <span class="font-heading font-extrabold text-2xl sm:text-3xl text-brand-700">${formatVND(product.donGia)}</span>
              ${product.giaGoc > product.donGia ? `<span class="text-sm text-slate-400 line-through">${formatVND(product.giaGoc)}</span>` : ''}
              <span class="text-xs text-brand-800 font-semibold bg-white px-2.5 py-0.5 rounded border border-brand-200 ml-auto">Đơn vị: ${escGuideHtml(product.donVi)}</span>
            </div>

            <!-- Bảng Thông Số Sinh Trưởng Chuẩn Nông Học + Đợt thu hoạch & Bảo quản (gộp gọn 1 khung) -->
            ${(() => {
              const pSoil = product.loaiDatPhuHop || '';
              const pTemp = product.nhietDoPhuHop || '';
              const pSeason = product.muaVuTrong || '';
              const pDays = product.thoiGianSinhTruong || '';
              return `
                <div class="p-3.5 rounded-md bg-white border border-emerald-200/80 shadow-2xs space-y-2.5">
                  ${product.tenKhoaHoc ? `
                    <div class="text-[11px] text-slate-600 flex items-center gap-1.5 bg-emerald-50/50 px-2.5 py-1.5 rounded border border-emerald-100">
                      <span class="font-bold text-emerald-800">Tên khoa học:</span>
                      <span class="italic font-serif text-emerald-900 font-semibold">${escGuideHtml(product.tenKhoaHoc)}</span>
                      ${product.tenTiengAnh ? `<span class="text-slate-500">(${escGuideHtml(product.tenTiengAnh)})</span>` : ''}
                    </div>
                  ` : ''}
                  <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                    ${product.chuKySong ? `
                      <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100">
                        <span class="text-[10px] font-bold text-emerald-700 block">Chu kỳ sống</span>
                        <span class="text-slate-800 font-semibold">${escGuideHtml(product.chuKySong)}</span>
                      </div>
                    ` : ''}
                    ${product.anhSang ? `
                      <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100">
                        <span class="text-[10px] font-bold text-emerald-700 block">Ánh sáng</span>
                        <span class="text-slate-800 font-semibold">${escGuideHtml(product.anhSang)}</span>
                      </div>
                    ` : ''}
                    ${product.nhuCauNuoc ? `
                      <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100">
                        <span class="text-[10px] font-bold text-emerald-700 block">Nhu cầu tưới nước</span>
                        <span class="text-slate-800 font-semibold">${escGuideHtml(product.nhuCauNuoc)}</span>
                      </div>
                    ` : ''}
                    ${(product.doPhDat || pSoil) ? `
                      <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100">
                        <span class="text-[10px] font-bold text-emerald-700 block">Đất &amp; Độ pH</span>
                        <span class="text-slate-800 font-semibold">${escGuideHtml([pSoil, product.doPhDat ? (/^pH/i.test(product.doPhDat) ? product.doPhDat : `pH ${product.doPhDat}`) : ''].filter(Boolean).join(' • '))}</span>
                      </div>
                    ` : ''}
                    ${pTemp ? `
                      <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100">
                        <span class="text-[10px] font-bold text-emerald-700 block">Nhiệt độ lý tưởng</span>
                        <span class="text-slate-800 font-semibold">${escGuideHtml(pTemp)}</span>
                      </div>
                    ` : ''}
                    ${(pSeason || pDays) ? `
                      <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100">
                        <span class="text-[10px] font-bold text-emerald-700 block">Mùa vụ &amp; Thu hoạch</span>
                        <span class="text-slate-800 font-semibold">${escGuideHtml([pSeason, pDays ? `~${pDays} ngày` : ''].filter(Boolean).join(' • '))}</span>
                      </div>
                    ` : ''}
                  </div>
                  ${product.luuYDocTinh ? `
                    <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100 text-[11px] text-slate-700">
                      <strong class="text-emerald-800">An toàn với người &amp; vật nuôi:</strong> ${escGuideHtml(product.luuYDocTinh)}
                    </div>
                  ` : ''}
                  <!-- Đợt thu hoạch hiện tại & Bảo quản gieo trồng nằm phía dưới khung thông số -->
                  <div class="pt-2 border-t border-emerald-100 text-[11px] text-slate-700 space-y-1">
                    <p><strong>Đợt thu hoạch hiện tại:</strong> ${
                      isOutOfBatch
                        ? `<span class="text-rose-600 font-bold">Tạm hết đợt — Vui lòng chờ đợt thu hoạch mới</span>`
                        : `<strong class="text-emerald-700">Còn ${availStock} sản phẩm</strong>`
                    }</p>
                    <p><strong>Bảo quản &amp; Gieo trồng:</strong> Cây giống xuất vườn tươi mới theo từng đợt thu hoạch để đảm bảo sức nảy mầm và tỷ lệ sống cao nhất.</p>
                  </div>
                </div>
              `;
            })()}

            <!-- Banner kích cầu tặng cẩm nang gieo trồng độc quyền -->
            <div style="background: linear-gradient(90deg, #F6573D 0%, #F54950 100%);" class="p-3.5 rounded text-xs text-white leading-relaxed shadow-sm">
              <p class="font-bold text-white text-[11px] uppercase tracking-wide flex items-center gap-1.5">
                <span class="bg-white text-[#E8433D] text-[9.5px] font-extrabold px-1.5 py-0.5 rounded">QUÀ TẶNG</span>
                <span>Đặc quyền khi đặt mua giống cây F1</span>
              </p>
              <p class="text-[11px] text-white/95 mt-1">
                Mua ngay để nhận <strong>cẩm nang gieo trồng chuyên sâu</strong> dành cho giống cây của bạn <span class="underline decoration-white/70 font-semibold">(mở xem tại Lịch sử đơn hàng sau khi xác nhận đã nhận hàng)</span>.
              </p>
            </div>
          </div>

          <!-- Khu vực đặt mua -->
          <div class="pt-3 border-t border-slate-100">
            ${isOutOfBatch ? `
              <div class="p-3.5 rounded-md bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5">
                
                <div class="space-y-0.5">
                  <p class="font-bold text-rose-800">Tạm ngưng bán — Đang chờ đợt thu hoạch mới</p>
                  <p class="text-[11px] text-rose-700 leading-relaxed">
                    Giống cây này hiện đã tạm hết đợt thu hoạch nên chưa thể thêm vào giỏ hàng. Vui lòng quay lại khi nông trại xuất đợt thu hoạch tiếp theo!
                  </p>
                </div>
              </div>
            ` : `
              <div class="flex flex-wrap items-center gap-2.5">
                <div class="flex items-center border border-slate-200 rounded bg-slate-50 p-1">
                  <button type="button" onclick="changeModalQty(-1)" class="w-8 h-8 rounded flex items-center justify-center text-slate-700 hover:bg-slate-200 font-bold">-</button>
                  <input id="modalQtyInput" type="number" value="1" min="1" max="${availStock}" class="w-12 text-center text-xs font-bold bg-transparent focus:outline-none">
                  <button type="button" onclick="changeModalQty(1)" class="w-8 h-8 rounded flex items-center justify-center text-slate-700 hover:bg-slate-200 font-bold">+</button>
                </div>

                <button
                  type="button"
                  onclick="addFromModal(${product.maGiongCay})"
                  class="flex-1 min-w-[160px] py-3 px-4 bg-emerald-50 hover:bg-emerald-100 text-brand-800 border-2 border-brand-200 font-bold text-xs sm:text-sm rounded transition flex items-center justify-center gap-2"
                >
                  <i class="fa-solid fa-cart-plus"></i> Thêm Vào Giỏ Hàng
                </button>

                <button
                  type="button"
                  onclick="buyNowFromModal(${product.maGiongCay})"
                  class="flex-1 min-w-[160px] py-3 px-4 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs sm:text-sm rounded shadow-lg shadow-brand-600/25 transition flex items-center justify-center gap-2"
                >
                  Mua Ngay
                </button>
              </div>
            `}
          </div>
        </div>
      </div>
    </div>

    <!-- KHỐI 2: ĐÁNH GIÁ CỦA KHÁCH HÀNG -->
    <div id="quickViewReviewsSection" class="bg-white rounded-lg border border-emerald-100 shadow-sm p-5 sm:p-7 space-y-5">
      <div class="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100">
        <h3 class="font-heading font-extrabold text-lg text-slate-900 flex items-center gap-2">
          <i class="fa-solid fa-star text-amber-400"></i> Đánh Giá Từ Khách Hàng
        </h3>
        <span class="text-xs font-semibold text-slate-500">${revStats.count} nhận xét thực tế</span>
      </div>

      <div class="grid lg:grid-cols-12 gap-6 items-start">
        <!-- Tóm tắt điểm sao bên trái -->
        <div class="lg:col-span-4 bg-slate-50/90 p-5 rounded-md border border-slate-200/80 space-y-4">
          <div class="text-center pb-3 border-b border-slate-200/70">
            <p class="font-heading font-extrabold text-4xl text-slate-900">
              ${revStats.count > 0 ? revStats.avg.toFixed(1) : '0.0'}
              <span class="text-base font-bold text-slate-400">/ 5</span>
            </p>
            <div class="flex items-center justify-center gap-1 my-2">
              ${renderStarsHtml(revStats.avg, 'text-sm')}
            </div>
            <p class="text-xs text-slate-500">${revStats.count > 0 ? `Dựa trên ${revStats.count} đánh giá đã xác thực` : 'Chưa có đánh giá nào'}</p>
          </div>
          <div class="space-y-1.5">
            ${breakdownHtml}
          </div>
        </div>

        <!-- Viết đánh giá + bộ lọc + danh sách nhận xét bên phải -->
        <div class="lg:col-span-8 space-y-4">
          ${writeReviewBoxHtml}
          <div id="quickViewReviewFilterBar" class="flex flex-wrap items-center gap-2 bg-slate-50/80 p-3 rounded-md border border-slate-200/70">
            ${reviewFilterBarHtml}
          </div>
          <div id="quickViewReviewsList" class="space-y-3">
            ${reviewsListHtml}
          </div>
        </div>
      </div>
    </div>

    <!-- KHỐI 3: CÂY GIỐNG LIÊN QUAN (CÙNG DANH MỤC) -->
    ${relatedProducts.length > 0 ? `
      <div class="space-y-4">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 class="font-heading font-extrabold text-lg sm:text-xl text-slate-900 flex items-center gap-2">
              Cây Giống Liên Quan
            </h3>
            <p class="text-xs text-slate-500">Các giống cây cùng nhóm <strong>${escGuideHtml(product.tenDanhMuc)}</strong> có thể bạn cũng quan tâm</p>
          </div>
          <button type="button" onclick="closeQuickView(); filterByCategory('${escGuideHtml(product.maDanhMuc)}');" class="text-xs font-bold text-brand-700 hover:underline flex items-center gap-1">
            Xem tất cả danh mục 
          </button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          ${relatedProducts.map(item => _renderRecommendedSeedlingCard(
            item,
            `<span class="bg-brand-600/95 text-white font-bold text-[10px] px-2 py-0.5 rounded shadow-xs">Cùng danh mục</span>`
          )).join('')}
        </div>
      </div>
    ` : ''}

    <!-- KHỐI 4: CÂY GIỐNG ĐƯỢC NHIỀU NGƯỜI MUA NHẤT -->
    ${bestSellingProducts.length > 0 ? `
      <div class="space-y-4 pb-6">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 class="font-heading font-extrabold text-lg sm:text-xl text-slate-900 flex items-center gap-2">
              Cây Giống Nhiều Người Mua Nhất
            </h3>
            <p class="text-xs text-slate-500">Top giống cây chuẩn F1 bán chạy và được nhà vườn tin chọn nhiều nhất tại Hoa Nông</p>
          </div>
          <button type="button" onclick="closeQuickView(); filterByCategory('all');" class="text-xs font-bold text-brand-700 hover:underline flex items-center gap-1">
            Khám phá toàn bộ 
          </button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          ${bestSellingProducts.map((item, idx) => _renderRecommendedSeedlingCard(
            item,
            `<span class="bg-gradient-to-r from-orange-500 to-rose-500 text-white font-bold text-[10px] px-2 py-0.5 rounded shadow-xs">Top #${idx + 1} Bán chạy</span>`
          )).join('')}
        </div>
      </div>
    ` : ''}
  `;

  const backdrop = document.getElementById('quickViewBackdrop');
  const modalBox = document.getElementById('quickViewModalBox');
  backdrop.classList.remove('hidden');
  syncBodyScrollLock();

  if (scrollToReviews) {
    setTimeout(() => {
      document.getElementById('quickViewReviewsSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.getElementById('quickReviewComment')?.focus();
    }, 120);
  } else if (modalBox) {
    modalBox.scrollTo({ top: 0, behavior: 'instant' });
  }
}

function closeQuickView() {
  currentQuickViewProductId = null;
  document.getElementById('quickViewBackdrop').classList.add('hidden');
  syncBodyScrollLock();
  if (typeof pushAppRoute === 'function') pushAppRoute('/');
}

function changeModalQty(delta) {
  const input = document.getElementById('modalQtyInput');
  let val = parseInt(input.value) || 1;
  val = Math.max(1, val + delta);
  input.value = val;
}

function addFromModal(productId) {
  const input = document.getElementById('modalQtyInput');
  const qty = parseInt(input.value) || 1;
  addToCart(productId, qty);
  toggleCartDrawer();
}

function buyNowFromModal(productId) {
  const input = document.getElementById('modalQtyInput');
  const qty = parseInt(input.value) || 1;
  addToCart(productId, qty);
  closeQuickView();
  openCheckoutModal();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const qv = document.getElementById('quickViewBackdrop');
    if (qv && !qv.classList.contains('hidden')) {
      closeQuickView();
    }
  }
});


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
      const s = Math.min(5, Math.max(1, Math.round(Number(r.soSao) || 5)));
      counts[s]++;
      if (Array.isArray(r.hinhAnhVideo) && r.hinhAnhVideo.length > 0) mediaCnt++;
    });
    const pills = [
      { key: 'all', label: `Tất cả (${allList.length})` },
      ...[5, 4, 3, 2, 1].map(star => ({ key: String(star), label: `${star} sao (${counts[star]})` })),
      { key: 'media', label: `Có hình ảnh / video (${mediaCnt})` }
    ];
    filterBar.innerHTML = pills.map(p => {
      const active = currentHomeReviewFilter === p.key;
      const cls = active
        ? 'px-3.5 py-1.5 rounded text-xs font-bold bg-brand-600 text-white border border-brand-600 shadow-xs transition flex items-center gap-1.5'
        : 'px-3.5 py-1.5 rounded text-xs font-semibold bg-slate-50 hover:bg-emerald-50 text-slate-700 border border-slate-200 hover:border-brand-300 transition flex items-center gap-1.5';
      return `<button type="button" onclick="setHomeReviewFilter('${p.key}')" class="${cls}">${p.icon ? `<i class="${p.icon}"></i>` : ''}${p.label}</button>`;
    }).join('');
  }

  const list = allList.filter(r => {
    if (currentHomeReviewFilter === 'all') return true;
    if (currentHomeReviewFilter === 'media') return Array.isArray(r.hinhAnhVideo) && r.hinhAnhVideo.length > 0;
    return Math.round(Number(r.soSao) || 0) === Number(currentHomeReviewFilter);
  });

  if (list.length === 0) {
    container.innerHTML = `
      <div class="col-span-full p-8 text-center rounded-md bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 space-y-2">
        
        <p>Chưa có đánh giá nào khớp bộ lọc đang chọn.</p>
        ${currentHomeReviewFilter !== 'all' ? `<button type="button" onclick="setHomeReviewFilter('all')" class="px-3.5 py-1.5 rounded bg-white hover:bg-emerald-50 text-brand-700 border border-emerald-200 font-bold text-xs transition">Xem tất cả đánh giá</button>` : ''}
      </div>
    `;
    if (toggleWrap) toggleWrap.classList.add('hidden');
    return;
  }

  const visibleReviews = showAllHomeReviews ? list : list.slice(0, 3);

  container.innerHTML = visibleReviews.map(r => `
    <div class="p-4 rounded-md bg-[#fcfdfa] border border-emerald-100 shadow-sm hover:shadow-md transition flex flex-col justify-between space-y-3">
      <div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="text-amber-400 text-xs">${'★'.repeat(r.soSao)}</span>
          <span class="text-[10px] text-slate-400">${escGuideHtml(r.ngayDanhGia || '')}</span>
        </div>
        <p class="text-[11px] font-bold text-brand-700 mb-1">Sản phẩm: ${escGuideHtml(r.tenGiongCay || '')}</p>
        <p class="text-slate-600 text-xs sm:text-[13px] italic leading-relaxed">
          "${escGuideHtml(r.noiDung || '')}"
        </p>
        ${renderReviewMediaHtml(r.hinhAnhVideo, 'mt-2')}
      </div>

      ${r.phanHoi ? `
        <div class="p-3 rounded-md bg-blue-50/70 border border-blue-100 text-xs text-blue-900">
          <p class="font-bold flex items-center gap-1 text-[11px] text-blue-700">
            ${escGuideHtml(r.nguoiPhanHoi || 'Nhân viên bán hàng')}:
          </p>
          <p class="mt-0.5">${escGuideHtml(r.phanHoi)}</p>
        </div>
      ` : ''}

      <div class="pt-3 border-t border-slate-100 flex items-center gap-3">
        <div class="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-xs">
          ${escGuideHtml((r.hoTen || 'K').charAt(0).toUpperCase())}
        </div>
        <div>
          <h5 class="font-bold text-xs text-slate-900">${escGuideHtml(r.hoTen || 'Khách hàng')}</h5>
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
        ? `<button type="button" onclick="toggleHomeReviewsExpand()" class="px-4 py-2 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition inline-flex items-center gap-1.5">Thu gọn về 3 đánh giá mới nhất</button>`
        : `<button type="button" onclick="toggleHomeReviewsExpand()" class="px-4 py-2 rounded bg-emerald-50 hover:bg-emerald-100 text-brand-700 border border-emerald-200 text-xs font-bold transition inline-flex items-center gap-1.5">Xem thêm đánh giá (còn ${remaining} đánh giá)</button>`;
    } else {
      toggleWrap.classList.add('hidden');
      toggleWrap.innerHTML = '';
    }
  }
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

