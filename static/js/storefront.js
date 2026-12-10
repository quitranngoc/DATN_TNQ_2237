// ================= TRẠNG THÁI ĐẶT LẠI ĐƠN ĐÃ HỦY (TÁCH RIÊNG GIỎ HÀNG) =================
let checkoutOverrideItems = null;
let checkoutReorderOrderId = null;

// ================= SIDEBAR FILTER (TRẠNG THÁI + DANH MỤC ĐA CHỌN) =================
function _getProductAvailStock(product) {
  return Number(product.stock ?? INVENTORY[product.id] ?? 0);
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
    const matchesWishlist = !isWishlistFilterActive || wishlist.some(id => String(id) === String(p.id));
    const matchesSearch = currentSearchTerm === '' ||
      p.name.toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      (p.description || '').toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      (p.categoryLabel || '').toLowerCase().includes(currentSearchTerm.toLowerCase());
    return matchesWishlist && matchesSearch;
  });

  // Đếm theo trạng thái (có tính các danh mục đang chọn)
  const forStatusCounts = baseBySearchWishlist.filter(p =>
    selectedCategories.length === 0 || selectedCategories.includes(String(p.category))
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
    const realCats = (Array.isArray(CATEGORIES) ? CATEGORIES : []).filter(c => String(c.id) !== 'all');
    const visibleCats = realCats.filter(c =>
      !catalogCategorySearchTerm || (c.name || '').toLowerCase().includes(catalogCategorySearchTerm)
    );

    if (visibleCats.length === 0) {
      catEl.innerHTML = `<p class="text-[11px] text-slate-400 text-center py-3">Không tìm thấy danh mục phù hợp.</p>`;
    } else {
      catEl.innerHTML = visibleCats.map(cat => {
        const idStr = String(cat.id);
        const checked = selectedCategories.includes(idStr);
        const cnt = forCatCounts.filter(p => String(p.category) === idStr).length;
        const rowCls = checked
          ? 'bg-emerald-50/80 border-brand-300 text-brand-900 font-bold'
          : 'bg-white hover:bg-slate-50 border-transparent text-slate-700 font-medium';
        return `
          <label class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border cursor-pointer text-xs transition ${rowCls}">
            <span class="flex items-center gap-2 min-w-0">
              <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleCatalogCategoryFilter('${idStr}')" class="catalog-filter-checkbox w-3.5 h-3.5 rounded cursor-pointer shrink-0">
              <span class="truncate">${escGuideHtml(cat.name)}</span>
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
      const catObj = CATEGORIES.find(c => String(c.id) === String(cid));
      const cname = catObj ? catObj.name : `Danh mục #${cid}`;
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
    const matchesWishlist = !isWishlistFilterActive || wishlist.some(id => String(id) === String(p.id));
    const matchesStatus = currentStatusFilter === 'all'
      || (currentStatusFilter === 'in_stock' && stock > 0)
      || (currentStatusFilter === 'out_of_stock' && stock <= 0);
    const matchesCategory = selectedCategories.length === 0 || selectedCategories.includes(String(p.category));
    const matchesSearch = currentSearchTerm === '' ||
      p.name.toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      (p.description || '').toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      (p.categoryLabel || '').toLowerCase().includes(currentSearchTerm.toLowerCase());
    return matchesWishlist && matchesStatus && matchesCategory && matchesSearch;
  });

  // Sorting
  if (currentSort === 'price-asc') {
    filtered.sort((a, b) => a.price - b.price);
  } else if (currentSort === 'price-desc') {
    filtered.sort((a, b) => b.price - a.price);
  } else if (currentSort === 'name') {
    filtered.sort((a, b) => a.name.localeCompare(b.name));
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
    const isWished = wishlist.some(id => String(id) === String(product.id));
    const discountPercent = product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;
    const revStats = getProductReviewStats(product.id);
    const displayAvg = revStats.count > 0 ? revStats.avg : (Number(product.reviewsCount) > 0 ? Number(product.rating) : 0);
    const displayCount = revStats.count > 0 ? revStats.count : Number(product.reviewsCount || 0);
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
              onclick="event.stopPropagation(); toggleWishlist(${product.id});"
              class="seedling-tool-btn ${isWished ? 'is-pinned bg-rose-50 text-rose-500 border-rose-200' : 'bg-white/95 text-slate-600 hover:bg-brand-600 hover:text-white border-slate-200/90 hover:border-brand-600'} w-8 h-8 rounded shadow-sm border flex items-center justify-center"
              title="${isWished ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}"
            >
              <i class="${isWished ? 'fa-solid fa-heart text-xs' : 'fa-regular fa-heart text-xs'}"></i>
            </button>
            <button
              type="button"
              onclick="event.stopPropagation(); openQuickView(${product.id});"
              class="seedling-tool-btn bg-white/95 text-slate-700 hover:bg-brand-600 hover:text-white border border-slate-200/90 hover:border-brand-600 w-8 h-8 rounded shadow-sm flex items-center justify-center"
              title="Xem nhanh chi tiết cây giống"
            >
              <i class="fa-regular fa-eye text-xs"></i>
            </button>
          </div>

          <!-- Clickable Image with Smooth Zoom -->
          <img
            onclick="openQuickView(${product.id})"
            src="${product.image}"
            alt="${escGuideHtml(product.name)}"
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
              ${escGuideHtml(product.categoryLabel)}
            </span>

            <h3
              onclick="openQuickView(${product.id})"
              class="font-heading font-extrabold text-slate-900 text-[15px] group-hover:text-brand-700 transition cursor-pointer line-clamp-2 leading-snug"
            >
              ${escGuideHtml(product.name)}
            </h3>

            <!-- Rating -->
            <div onclick="openQuickView(${product.id}, true)" class="flex items-center gap-1 mt-1.5 cursor-pointer group/rate" title="Xem chi tiết đánh giá khách hàng">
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
                  ${product.price > 0 ? formatVND(product.price) : 'Liên hệ'}
                </span>
                ${product.originalPrice > product.price && product.price > 0 ? `
                  <span class="text-slate-400 text-[11px] line-through">
                    ${formatVND(product.originalPrice)}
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
                onclick="openQuickView(${product.id})"
                class="h-9 px-3 rounded bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-brand-700 border border-slate-200 hover:border-emerald-300 text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition"
                title="Xem thông số & cẩm nang giống cây"
              >
                <i class="fa-regular fa-eye text-[11px]"></i> Xem chi tiết
              </button>
            ` : `
              <button
                onclick="addToCart(${product.id})"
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

  if (camp && camp.title && titleEl) titleEl.innerText = camp.title;
  if (camp && descEl) {
    descEl.innerText = camp.description || 'Ưu đãi mùa giống áp dụng trực tiếp trên giá bán cho các đợt bầu ươm F1 tuyển chọn';
  }

  let flashItems = [];
  if (camp) {
    if (!camp.isActive || !Array.isArray(camp.items) || camp.items.length === 0) {
      if (section) section.classList.add('hidden');
      container.innerHTML = '';
      return;
    }
    flashItems = camp.items;
  } else {
    flashItems = PRODUCTS.filter(p => p.isFlashSale);
    if (flashItems.length === 0) {
      if (section) section.classList.add('hidden');
      container.innerHTML = '';
      return;
    }
  }

  if (section) section.classList.remove('hidden');

  container.innerHTML = flashItems.map(item => {
    const liveProd = PRODUCTS.find(p => Number(p.id) === Number(item.id));
    const itemStock = Number(liveProd?.stock ?? item.stock ?? INVENTORY[item.id] ?? 0);
    const quota = Math.max(1, Number(item.quota ?? item.flashSaleTotal ?? 50));
    const sold = Math.min(quota, Math.max(0, Number(item.sold ?? item.flashSaleSold ?? 0)));
    const quotaRemaining = Math.max(0, quota - sold);
    const discountPct = Number(item.discountPercent ?? item.flashSaleDiscountPercent ?? 0);
    const salePrice = Number(item.salePrice ?? item.price ?? 0);
    const basePrice = Number(item.basePrice ?? item.originalPrice ?? salePrice);
    const isOutOfBatch = itemStock <= 0;
    const isQuotaSoldOut = !isOutOfBatch && quotaRemaining <= 0;
    const percentSold = Math.min(100, Math.round((sold / quota) * 100));

    return `
      <div class="bg-white rounded-md p-3 text-slate-800 shadow-lg relative overflow-hidden group flex flex-col justify-between">
        <div>
          <div onclick="openQuickView(${item.id})" class="relative rounded overflow-hidden aspect-[4/3] mb-2.5 cursor-pointer bg-slate-100">
            <img src="${item.image}" alt="${item.name}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
            <span class="absolute top-2 left-2 ${isOutOfBatch ? 'bg-slate-900/90 text-amber-300' : (isQuotaSoldOut ? 'bg-slate-700 text-white' : 'bg-rose-600 text-white')} text-[10px] font-extrabold px-2 py-0.5 rounded uppercase shadow-xs">
              ${isOutOfBatch ? 'Chờ đợt mới' : (isQuotaSoldOut ? 'Hết suất ưu đãi' : (discountPct > 0 ? `Giảm -${discountPct}%` : 'Ưu đãi mùa giống'))}
            </span>
          </div>

          <h4 onclick="openQuickView(${item.id})" class="font-heading font-bold text-xs sm:text-sm text-slate-900 line-clamp-1 group-hover:text-brand-600 transition cursor-pointer">
            ${item.name}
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
          <button type="button" onclick="openQuickView(${item.id})" class="w-full mt-2.5 py-1.5 px-2 rounded bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-[11px] font-bold flex items-center justify-center gap-1.5 transition">
            <i class="fa-regular fa-eye text-[11px]"></i> Xem chi tiết giống
          </button>
        ` : isQuotaSoldOut ? `
          <button type="button" onclick="addToCart(${item.id})" class="w-full mt-2.5 py-1.5 px-2 rounded bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition">
            <i class="fa-solid fa-cart-plus text-[11px]"></i> Mua giá gốc (${formatVND(basePrice)})
          </button>
        ` : `
          <button
            type="button"
            onclick="addToCart(${item.id})"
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

// ================= FLASH SALE TIMER (ĐỒNG HỒ THỰC THEO MYSQL endAtIso) =================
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
    const endIso = FLASH_SALE_CAMPAIGN?.endAtIso;
    if (endIso) {
      const targetMs = new Date(endIso).getTime();
      if (!Number.isNaN(targetMs)) {
        return Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      }
    }
    if (typeof FLASH_SALE_CAMPAIGN?.remainingSeconds === 'number') {
      return Math.max(0, FLASH_SALE_CAMPAIGN.remainingSeconds);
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

    if (totalSeconds <= 0 && FLASH_SALE_CAMPAIGN?.isActive && !_flashSaleExpiredReloaded) {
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
    p.name.toLowerCase().includes(cleanTerm) ||
    p.description.toLowerCase().includes(cleanTerm) ||
    p.categoryLabel.toLowerCase().includes(cleanTerm)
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
        <div onclick="openQuickView(${p.id}); document.getElementById('searchLiveResults')?.classList.add('hidden');" class="p-2.5 hover:bg-emerald-50/60 cursor-pointer flex items-center gap-3 transition">
          <img src="${p.image}" alt="${p.name}" class="w-10 h-10 rounded object-cover border border-emerald-100 shrink-0">
          <div class="flex-1 min-w-0">
            <p class="text-xs font-bold text-slate-800 truncate">${p.name}</p>
            <p class="text-[11px] font-semibold text-brand-700">${formatVND(p.price)}</p>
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

function syncSiteTopShellOffset() {
  const shell = document.getElementById('siteTopShell');
  if (!shell) return;
  const h = Math.floor(shell.getBoundingClientRect().height) - 1;
  if (h > 40) {
    document.documentElement.style.setProperty('--site-top-offset', `${h}px`);
  }
}

function syncBodyScrollLock() {
  const anyFullPageOpen = [
    'quickViewBackdrop',
    'roleCenterModalBackdrop',
    'articleDetailModalBackdrop',
    'checkoutBackdrop',
    'guideDetailModalBackdrop'
  ].some(id => {
    const el = document.getElementById(id);
    return el && !el.classList.contains('hidden');
  });
  document.body.style.overflow = anyFullPageOpen ? 'hidden' : '';
  document.body.classList.toggle('overflow-hidden', anyFullPageOpen);
}

function closeAllFullPageViews(exceptId = null) {
  if (exceptId !== 'quickViewBackdrop') {
    currentQuickViewProductId = null;
    document.getElementById('quickViewBackdrop')?.classList.add('hidden');
  }
  if (exceptId !== 'roleCenterModalBackdrop') {
    document.getElementById('roleCenterModalBackdrop')?.classList.add('hidden');
  }
  if (exceptId !== 'articleDetailModalBackdrop') {
    document.getElementById('articleDetailModalBackdrop')?.classList.add('hidden');
    if (typeof toggleArticleReaderSidebar === 'function') toggleArticleReaderSidebar(false);
  }
  if (exceptId !== 'checkoutBackdrop') {
    checkoutOverrideItems = null;
    checkoutReorderOrderId = null;
    document.getElementById('checkoutReorderBanner')?.classList.add('hidden');
    document.getElementById('checkoutBackdrop')?.classList.add('hidden');
  }
  if (exceptId !== 'guideDetailModalBackdrop') {
    const guideEl = document.getElementById('guideDetailModalBackdrop');
    if (guideEl) {
      guideEl.classList.add('hidden');
      guideEl.classList.remove('lg:left-72');
    }
  }
  syncBodyScrollLock();
}

function navigateHomeSection(sectionId, ev) {
  if (ev) ev.preventDefault();
  closeAllFullPageViews();
  if (typeof pushAppRoute === 'function') pushAppRoute('/');
  const dropdown = document.getElementById('searchLiveResults');
  if (dropdown) dropdown.classList.add('hidden');
  syncSiteTopShellOffset();
  if (!sectionId || sectionId === 'hero') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return false;
  }
  const target = document.getElementById(sectionId);
  if (target) {
    const offset = document.getElementById('siteTopShell')?.getBoundingClientRect().height || 132;
    const y = target.getBoundingClientRect().top + window.scrollY - offset - 8;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }
  return false;
}

// Tự động cập nhật chiều cao 3 thanh đầu trang khi co giãn màn hình hoặc đổi trạng thái đăng nhập
window.addEventListener('resize', syncSiteTopShellOffset);
window.addEventListener('load', syncSiteTopShellOffset);
(function initTopShellObserver() {
  const shell = document.getElementById('siteTopShell');
  if (shell && typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => syncSiteTopShellOffset());
    ro.observe(shell);
  }
  syncSiteTopShellOffset();
})();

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

// ================= CART OPERATIONS =================
function addToCart(productId, quantity = 1) {
  if (!currentUser) {
    showToast('Bạn đang duyệt với tư cách Khách Vãng Lai. Vui lòng Đăng nhập tài khoản để đặt mua giống cây!', 'error');
    openLoginModal('customer');
    return;
  }
  const product = PRODUCTS.find(p => p.id === productId);
  if (!product) return;

  const availStock = Number(product.stock ?? INVENTORY[product.id] ?? 0);
  if (availStock <= 0) {
    showToast(`Giống '${product.name}' đã hết hàng đợt thu hoạch hiện tại, vui lòng chờ đợt thu hoạch mới!`, 'error');
    return;
  }

  const existingIndex = cart.findIndex(item => item.id === productId);
  const currentInCart = existingIndex > -1 ? cart[existingIndex].qty : 0;
  if (currentInCart + quantity > availStock) {
    showToast(`Đợt thu hoạch hiện tại của '${product.name}' chỉ còn tối đa ${availStock} sản phẩm!`, 'error');
    return;
  }

  if (existingIndex > -1) {
    cart[existingIndex].qty += quantity;
    cart[existingIndex].selected = true;
  } else {
    cart.push({
      id: product.id,
      name: product.name,
      price: product.price,
      unit: product.unit,
      image: product.image,
      qty: quantity,
      selected: true
    });
  }

  persistCart();
  updateCartUI();
  showToast(`Đã thêm ${product.name} vào giỏ hàng!`, 'success');
}

function getSelectedCartItems() {
  return cart.filter(item => item.selected !== false);
}

function toggleCartItemSelection(productId) {
  const item = cart.find(i => i.id === productId);
  if (!item) return;
  item.selected = item.selected === false ? true : false;
  persistCart();
  updateCartUI();
}

function toggleSelectAllCart(checked) {
  cart.forEach(item => { item.selected = Boolean(checked); });
  persistCart();
  updateCartUI();
}

function removeSelectedCartItems() {
  const selectedCount = getSelectedCartItems().length;
  if (selectedCount === 0) {
    showToast('Chưa có sản phẩm nào được tích chọn!', 'info');
    return;
  }
  cart = cart.filter(item => item.selected === false);
  persistCart();
  updateCartUI();
  showToast(`Đã xóa ${selectedCount} sản phẩm đã chọn khỏi giỏ hàng`, 'info');
}

function removePurchasedItemsFromCart(purchasedItems) {
  if (!Array.isArray(purchasedItems) || purchasedItems.length === 0) return;
  const purchasedIds = new Set(purchasedItems.map(i => String(i.id)));
  cart = cart.filter(item => !purchasedIds.has(String(item.id)));
  appliedCoupon = null;
  persistCart();
  updateCartUI();
}

function updateCartItemQty(productId, delta) {
  const index = cart.findIndex(item => item.id === productId);
  if (index === -1) return;

  if (delta > 0) {
    const product = PRODUCTS.find(p => p.id === productId);
    const availStock = Number(product?.stock ?? INVENTORY[productId] ?? 0);
    if (availStock <= 0) {
      showToast(`Giống '${cart[index].name}' đã hết hàng đợt thu hoạch hiện tại, vui lòng chờ đợt mới!`, 'error');
      return;
    }
    if (cart[index].qty + delta > availStock) {
      showToast(`Đợt thu hoạch hiện tại của '${cart[index].name}' chỉ còn tối đa ${availStock} sản phẩm!`, 'error');
      return;
    }
  }

  cart[index].qty += delta;
  if (cart[index].qty <= 0) {
    cart.splice(index, 1);
  }

  persistCart();
  updateCartUI();
}

function removeCartItem(productId) {
  cart = cart.filter(item => item.id !== productId);
  persistCart();
  updateCartUI();
  showToast('Đã xóa sản phẩm khỏi giỏ', 'info');
}

function updateCartUI() {
  const countEl = document.getElementById('cartCount');
  const headerTotalEl = document.getElementById('cartTotalHeader');
  const drawerBadge = document.getElementById('drawerBadge');
  const itemsContainer = document.getElementById('cartItemsContainer');
  const selectAllBar = document.getElementById('cartSelectAllBar');
  const selectAllCheckbox = document.getElementById('cartSelectAllCheckbox');
  const selectAllLabel = document.getElementById('cartSelectAllLabel');
  const checkoutBtnText = document.getElementById('cartCheckoutBtnText');

  const subtotalEl = document.getElementById('cartSubtotal');
  const discountEl = document.getElementById('cartDiscount');
  const shippingEl = document.getElementById('cartShipping');
  const finalTotalEl = document.getElementById('cartFinalTotal');
  const checkoutModalTotal = document.getElementById('checkoutModalTotal');

  // Free shipping bar
  const freeshipText = document.getElementById('freeshipText');
  const freeshipPercent = document.getElementById('freeshipPercent');
  const freeshipBar = document.getElementById('freeshipBar');

  // Chuẩn hóa mặc định selected = true cho dữ liệu cũ trong localStorage
  cart.forEach(item => {
    if (typeof item.selected === 'undefined') item.selected = true;
  });

  const totalItemsInCart = cart.reduce((sum, item) => sum + item.qty, 0);
  const selectedItems = getSelectedCartItems();
  const selectedQtyTotal = selectedItems.reduce((sum, item) => sum + item.qty, 0);
  const subtotal = selectedItems.reduce((sum, item) => sum + item.price * item.qty, 0);

  const isReorderCheckout = Array.isArray(checkoutOverrideItems) && checkoutOverrideItems.length > 0;
  const activeCkItems = isReorderCheckout ? checkoutOverrideItems : selectedItems;
  const ckSubtotalVal = activeCkItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const couponBaseSubtotal = isReorderCheckout ? ckSubtotalVal : subtotal;

  const computeDiscountFor = (subVal) => {
    if (subVal <= 0 || !appliedCoupon || !COUPONS[appliedCoupon]) return 0;
    const c = COUPONS[appliedCoupon];
    const minReq = Math.max(0, Number(c.minOrderValue || 0));
    if (!c.isActive || (minReq > 0 && subVal < minReq)) return 0;
    return c.discountPercent > 0
      ? Math.min(Math.round(subVal * c.discountPercent / 100), c.maxDiscount || subVal)
      : Math.min(c.discountAmount || c.maxDiscount || 0, subVal);
  };

  if (couponBaseSubtotal > 0 && appliedCoupon && COUPONS[appliedCoupon]) {
    const c = COUPONS[appliedCoupon];
    const minReq = Math.max(0, Number(c.minOrderValue || 0));
    if (!c.isActive || (minReq > 0 && couponBaseSubtotal < minReq)) {
      appliedCoupon = null;
      const cMsg = document.getElementById('couponMessage');
      const ckMsg = document.getElementById('checkoutCouponMessage');
      if (cMsg) { cMsg.innerText = ''; cMsg.classList.add('hidden'); }
      if (ckMsg) { ckMsg.innerText = ''; ckMsg.classList.add('hidden'); }
    }
  } else if (couponBaseSubtotal <= 0) {
    appliedCoupon = null;
  }

  const discount = computeDiscountFor(subtotal);
  const shipping = subtotal >= 300000 || subtotal === 0 || (appliedCoupon && appliedCoupon.includes('FREESHIP')) ? 0 : 30000;
  const finalTotal = Math.max(0, subtotal - discount + shipping);

  const ckDiscountVal = computeDiscountFor(ckSubtotalVal);
  const ckShippingVal = ckSubtotalVal >= 300000 || ckSubtotalVal === 0 || (appliedCoupon && appliedCoupon.includes('FREESHIP')) ? 0 : 30000;
  const ckFinalTotalVal = Math.max(0, ckSubtotalVal - ckDiscountVal + ckShippingVal);

  if (countEl) countEl.innerText = totalItemsInCart;
  if (drawerBadge) drawerBadge.innerText = totalItemsInCart;
  const qvCartBadgeEl = document.getElementById('quickViewCartBadge');
  if (qvCartBadgeEl) qvCartBadgeEl.innerText = totalItemsInCart;
  if (headerTotalEl) headerTotalEl.innerText = formatVND(subtotal);

  if (subtotalEl) subtotalEl.innerText = formatVND(subtotal);
  if (discountEl) discountEl.innerText = `-${formatVND(discount)}`;
  if (shippingEl) shippingEl.innerText = shipping === 0 ? 'Miễn phí' : formatVND(shipping);
  if (finalTotalEl) finalTotalEl.innerText = formatVND(finalTotal);
  if (checkoutModalTotal) checkoutModalTotal.innerText = formatVND(ckFinalTotalVal);

  // Đồng bộ bảng kê & khu vực ưu đãi trên trang Thanh toán toàn màn hình
  const ckSub = document.getElementById('checkoutSubtotal');
  const ckShip = document.getElementById('checkoutShipping');
  const ckDisc = document.getElementById('checkoutDiscount');
  const ckTag = document.getElementById('checkoutAppliedCouponTag');
  const ckRemoveBtn = document.getElementById('checkoutRemoveCouponBtn');
  const ckInput = document.getElementById('checkoutCouponInput');
  if (ckSub) ckSub.innerText = formatVND(ckSubtotalVal);
  if (ckShip) ckShip.innerText = ckShippingVal === 0 ? 'Miễn phí' : formatVND(ckShippingVal);
  if (ckDisc) ckDisc.innerText = `-${formatVND(ckDiscountVal)}`;
  if (ckTag) {
    if (appliedCoupon) {
      ckTag.innerText = appliedCoupon;
      ckTag.classList.remove('hidden');
    } else {
      ckTag.innerText = '';
      ckTag.classList.add('hidden');
    }
  }
  if (ckRemoveBtn) ckRemoveBtn.classList.toggle('hidden', !appliedCoupon);
  if (ckInput && appliedCoupon && document.activeElement !== ckInput) {
    ckInput.value = appliedCoupon;
  }
  if (typeof renderCheckoutCoupons === 'function') {
    renderCheckoutCoupons(ckSubtotalVal);
  }

  if (selectAllBar) {
    if (cart.length === 0) {
      selectAllBar.classList.add('hidden');
    } else {
      selectAllBar.classList.remove('hidden');
      const allSelected = cart.length > 0 && selectedItems.length === cart.length;
      if (selectAllCheckbox) selectAllCheckbox.checked = allSelected;
      if (selectAllLabel) selectAllLabel.innerText = `Chọn tất cả (${selectedItems.length}/${cart.length} sản phẩm)`;
    }
  }

  if (checkoutBtnText) {
    checkoutBtnText.innerText = selectedItems.length > 0
      ? `Tiến hành đặt hàng (${selectedQtyTotal} sp)`
      : 'Chọn sản phẩm để đặt hàng';
  }

  // Freeship Progress
  const threshold = 300000;
  if (subtotal >= threshold) {
    if (freeshipText) freeshipText.innerHTML = 'Bạn đã đủ điều kiện <strong>Miễn phí vận chuyển!</strong>';
    if (freeshipPercent) freeshipPercent.innerText = '100%';
    if (freeshipBar) freeshipBar.style.width = '100%';
  } else {
    const remaining = threshold - subtotal;
    const percent = Math.min(100, Math.round((subtotal / threshold) * 100));
    if (freeshipText) freeshipText.innerHTML = `Thêm <strong>${formatVND(remaining)}</strong> để được Freeship 2H`;
    if (freeshipPercent) freeshipPercent.innerText = `${percent}%`;
    if (freeshipBar) freeshipBar.style.width = `${percent}%`;
  }

  // Render items in Drawer
  if (!itemsContainer) return;
  if (cart.length === 0) {
    itemsContainer.innerHTML = `
      <div class="text-center py-16">
        <div class="w-16 h-16 rounded-full bg-emerald-50 text-brand-600 flex items-center justify-center text-2xl mx-auto mb-3">
          <i class="fa-solid fa-basket-shopping"></i>
        </div>
        <h4 class="font-heading font-bold text-slate-800 text-base">Giỏ hàng đang trống</h4>
        <p class="text-slate-400 text-xs mt-1">Hãy lướt gian hàng và chọn giống cây sạch nhé!</p>
        <button onclick="toggleCartDrawer()" class="mt-4 px-4 py-2 bg-brand-600 text-white rounded text-xs font-bold hover:bg-brand-700 transition">
          Mua sắm ngay
        </button>
      </div>
    `;
    return;
  }

  itemsContainer.innerHTML = cart.map(item => {
    const isChecked = item.selected !== false;
    return `
      <div class="flex items-center gap-2.5 p-3 rounded-md bg-white border ${isChecked ? 'border-emerald-200 shadow-sm' : 'border-slate-100 opacity-65'} transition">
        <input 
          type="checkbox" 
          ${isChecked ? 'checked' : ''} 
          onchange="toggleCartItemSelection(${item.id})"
          class="w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
          title="Chọn sản phẩm này để mua"
        >
        <img src="${item.image}" alt="${item.name}" class="w-14 h-14 rounded object-cover flex-shrink-0" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
        <div class="flex-1 min-w-0">
          <h4 class="font-heading font-bold text-xs text-slate-800 truncate">${item.name}</h4>
          <p class="text-[11px] text-slate-500 truncate">${item.unit}</p>
          <p class="font-extrabold text-xs text-brand-700 mt-1">${formatVND(item.price)}</p>
        </div>
        <div class="flex items-center gap-1.5">
          <div class="flex items-center border border-slate-200 rounded bg-slate-50">
            <button onclick="updateCartItemQty(${item.id}, -1)" class="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-slate-200 rounded-l-lg text-xs font-bold">-</button>
            <span class="w-6 text-center text-xs font-bold text-slate-800">${item.qty}</span>
            <button onclick="updateCartItemQty(${item.id}, 1)" class="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-slate-200 rounded-r-lg text-xs font-bold">+</button>
          </div>
          <button onclick="removeCartItem(${item.id})" class="p-1 text-slate-300 hover:text-rose-500 transition" title="Xóa">
            <i class="fa-solid fa-trash-can text-xs"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// ================= COUPON HANDLER (DÙNG CHUNG CHO GIỎ HÀNG & TRANG THANH TOÁN) =================
async function applyCouponByCode(rawCode, source = 'cart') {
  const code = String(rawCode || '').trim().toUpperCase();
  const cartMsg = document.getElementById('couponMessage');
  const ckMsg = document.getElementById('checkoutCouponMessage');
  const cartInput = document.getElementById('couponInput');
  const ckInput = document.getElementById('checkoutCouponInput');
  const selectedItems = source === 'checkout' ? getActiveCheckoutItems() : getSelectedCartItems();
  const subtotal = selectedItems.reduce((sum, item) => sum + item.price * item.qty, 0);

  const setFeedback = (ok, text) => {
    const cls = ok ? 'text-[11px] font-semibold text-brand-700 block' : 'text-[11px] font-semibold text-rose-600 block';
    const formatted = ok ? `✓ ${text}` : `✗ ${text}`;
    [cartMsg, ckMsg].forEach(el => {
      if (!el) return;
      el.className = cls;
      el.innerText = formatted;
    });
  };

  if (selectedItems.length === 0) {
    showToast('Vui lòng tích chọn ít nhất 1 sản phẩm trước khi áp mã giảm giá!', 'error');
    return;
  }

  if (!code) {
    showToast('Vui lòng nhập mã giảm giá', 'error');
    return;
  }

  if (cartInput) cartInput.value = code;
  if (ckInput) ckInput.value = code;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/coupons/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotal })
      });
      const result = await res.json();
      if (result.valid) {
        appliedCoupon = result.code;
        setFeedback(true, result.message);
        showToast(result.message, 'success');
      } else {
        appliedCoupon = null;
        setFeedback(false, result.message);
        showToast(result.message, 'error');
      }
      updateCartUI();
      return;
    } catch (e) {
      console.warn("API coupon error, falling back to local check", e);
    }
  }

  // Local fallback có kiểm tra điều kiện đơn tối thiểu
  const localC = COUPONS[code];
  if (localC && localC.isActive) {
    const minReq = Math.max(0, Number(localC.minOrderValue || 0));
    if (minReq > 0 && subtotal < minReq) {
      appliedCoupon = null;
      const errText = `Đơn hàng từ ${formatVND(minReq)} trở lên mới dùng được mã ${code} (cần mua thêm ${formatVND(minReq - subtotal)})`;
      setFeedback(false, errText);
      showToast(errText, 'error');
    } else {
      appliedCoupon = localC.code;
      const okText = `Áp dụng ${localC.code} thành công!`;
      setFeedback(true, okText);
      showToast(okText, 'success');
    }
  } else {
    appliedCoupon = null;
    setFeedback(false, 'Mã giảm giá không tồn tại hoặc đã hết lượt sử dụng.');
    showToast('Mã giảm giá không tồn tại hoặc đã hết lượt', 'error');
  }
  updateCartUI();
}

async function applyCoupon() {
  const code = document.getElementById('couponInput')?.value || '';
  await applyCouponByCode(code, 'cart');
}

async function applyCheckoutCoupon(presetCode = null) {
  const code = presetCode !== null ? presetCode : (document.getElementById('checkoutCouponInput')?.value || '');
  await applyCouponByCode(code, 'checkout');
}

function removeAppliedCoupon() {
  appliedCoupon = null;
  const cartInput = document.getElementById('couponInput');
  const ckInput = document.getElementById('checkoutCouponInput');
  const cartMsg = document.getElementById('couponMessage');
  const ckMsg = document.getElementById('checkoutCouponMessage');
  if (cartInput) cartInput.value = '';
  if (ckInput) ckInput.value = '';
  if (cartMsg) { cartMsg.innerText = ''; cartMsg.classList.add('hidden'); }
  if (ckMsg) { ckMsg.innerText = ''; ckMsg.classList.add('hidden'); }
  updateCartUI();
  showToast('Đã gỡ mã ưu đãi khỏi đơn hàng', 'info');
}

function renderCheckoutCoupons(subtotalVal = null) {
  const box = document.getElementById('checkoutAvailableCoupons');
  if (!box) return;
  const subtotal = subtotalVal !== null
    ? subtotalVal
    : getActiveCheckoutItems().reduce((sum, item) => sum + item.price * item.qty, 0);

  const activeList = Object.values(COUPONS || {}).filter(c => c && c.isActive && (typeof c.quantity !== 'number' || c.quantity > 0));
  if (activeList.length === 0) {
    box.innerHTML = `<p class="text-[11px] text-slate-400 italic">Hiện chưa có mã ưu đãi nào đang mở.</p>`;
    return;
  }

  // Sắp xếp mã đủ điều kiện lên trước
  activeList.sort((a, b) => {
    const aOk = subtotal >= Math.max(0, Number(a.minOrderValue || 0)) ? 0 : 1;
    const bOk = subtotal >= Math.max(0, Number(b.minOrderValue || 0)) ? 0 : 1;
    if (aOk !== bOk) return aOk - bOk;
    return Number(a.minOrderValue || 0) - Number(b.minOrderValue || 0);
  });

  box.innerHTML = activeList.map(c => {
    const minReq = Math.max(0, Number(c.minOrderValue || 0));
    const eligible = subtotal > 0 && subtotal >= minReq;
    const isApplied = appliedCoupon && appliedCoupon.toUpperCase() === String(c.code || '').toUpperCase();
    const discountText = Number(c.discountPercent || 0) > 0
      ? `Giảm ${c.discountPercent}%`
      : `Giảm ${formatVND(c.discountAmount || c.maxDiscount || 0)}`;
    const missing = Math.max(0, minReq - subtotal);

    return `
      <div class="p-2.5 rounded border flex items-center justify-between gap-2 transition ${
        isApplied
          ? 'bg-emerald-50 border-brand-500 ring-1 ring-brand-400'
          : (eligible ? 'bg-white border-slate-200 hover:border-brand-400 hover:bg-emerald-50/30' : 'bg-slate-50 border-slate-200/80 opacity-75')
      }">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-mono font-extrabold text-xs text-brand-700">${c.code}</span>
            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">${discountText}</span>
            <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded ${minReq > 0 ? 'bg-amber-50 text-amber-800 border border-amber-200/80' : 'bg-slate-100 text-slate-600'}">
              ${minReq > 0 ? `Đơn từ ${formatVND(minReq)}` : 'Mọi đơn'}
            </span>
          </div>
          <p class="text-[10.5px] text-slate-500 mt-0.5 line-clamp-1">${c.description || discountText}</p>
          ${!eligible && minReq > 0 ? `<p class="text-[10px] font-bold text-amber-700 mt-0.5">Mua thêm ${formatVND(missing)} để áp dụng</p>` : ''}
        </div>
        ${isApplied ? `
          <span class="px-2.5 py-1 rounded bg-brand-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0">
            Đang dùng
          </span>
        ` : (eligible ? `
          <button type="button" onclick="applyCheckoutCoupon('${c.code}')" class="px-2.5 py-1 rounded bg-emerald-50 hover:bg-brand-600 text-brand-700 hover:text-white border border-emerald-200 hover:border-brand-600 text-[10.5px] font-bold whitespace-nowrap shrink-0 transition">
            Chọn mã
          </button>
        ` : `
          <span class="px-2 py-1 rounded bg-slate-200/80 text-slate-500 text-[10px] font-bold whitespace-nowrap shrink-0">
            Chưa đủ
          </span>
        `)}
      </div>
    `;
  }).join('');
}

// ================= WISHLIST =================
function loadUserWishlist() {
  if (!currentUser) {
    wishlist = [];
    updateWishlistUI();
    return;
  }
  try {
    const userKey = `hoanong_wishlist_${currentUser.id}`;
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
    const userKey = `hoanong_wishlist_${currentUser.id}`;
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
  const product = PRODUCTS.find(p => String(p.id) === String(productId));
  if (idx > -1) {
    wishlist.splice(idx, 1);
    if (product) showToast(`Đã bỏ ${product.name} khỏi yêu thích`, 'info');
  } else {
    wishlist.push(productId);
    if (product) showToast(`Đã thêm ${product.name} vào yêu thích`, 'success');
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

  const count = PRODUCTS.filter(p => wishlist.some(id => String(id) === String(p.id))).length;
  showToast(`Đang hiển thị ${count} sản phẩm bạn đã yêu thích`, 'success');
}

function clearWishlistFilter() {
  isWishlistFilterActive = false;
  renderProducts();
}

// ================= MODAL & DRAWER TOGGLES =================
function toggleCartDrawer() {
  const drawer = document.getElementById('cartDrawer');
  const backdrop = document.getElementById('cartDrawerBackdrop');
  
  const isOpen = !drawer.classList.contains('translate-x-full');
  if (isOpen) {
    drawer.classList.add('translate-x-full');
    backdrop.classList.add('hidden');
  } else {
    if (!currentUser) {
      showToast('Bạn đang duyệt với tư cách Khách Vãng Lai. Vui lòng đăng nhập để sử dụng giỏ hàng riêng của bạn!', 'error');
      openLoginModal('customer');
      return;
    }
    drawer.classList.remove('translate-x-full');
    backdrop.classList.remove('hidden');
  }
}

function toggleMobileMenu() {
  const menu = document.getElementById('mobileMenu');
  const icon = document.getElementById('menuIcon');
  menu.classList.toggle('hidden');
  if (menu.classList.contains('hidden')) {
    icon.className = 'fa-solid fa-bars';
  } else {
    icon.className = 'fa-solid fa-xmark';
  }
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
  const product = PRODUCTS.find(p => p.id === productId);
  let savedReview = null;
  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/customer/reviews?customer_id=${currentUser.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, rating: quickReviewRating, comment, media: mediaPayload })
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
    id: Date.now(),
    productId,
    productName: product ? product.name : 'Cây giống Hoa Nông Seedlings',
    customerId: currentUser.id,
    customerName: currentUser.fullName || 'Khách hàng',
    rating: quickReviewRating,
    comment,
    media: mediaPayload,
    createdAt: new Date().toLocaleDateString('vi-VN') + ' ' + new Date().toLocaleTimeString('vi-VN'),
    reply: null,
    repliedBy: null,
    repliedAt: null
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
  const mediaCount = revStats.reviews.filter(r => Array.isArray(r.media) && r.media.length > 0).length;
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
    if (currentQuickViewReviewFilter === 'media') return Array.isArray(r.media) && r.media.length > 0;
    return Math.round(Number(r.rating) || 0) === Number(currentQuickViewReviewFilter);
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
            ${(r.customerName || 'K').charAt(0).toUpperCase()}
          </div>
          <div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-bold text-xs text-slate-900">${escGuideHtml(r.customerName)}</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Đã mua hàng</span>
            </div>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="flex items-center gap-0.5 text-[10px]">${renderStarsHtml(r.rating, 'text-[10px]')}</span>
              <span class="text-[10px] text-slate-400">• ${escGuideHtml(r.createdAt || '')}</span>
            </div>
          </div>
        </div>
        <span class="text-xs font-extrabold text-amber-600 shrink-0">${r.rating}.0 ★</span>
      </div>
      <p class="text-xs text-slate-700 leading-relaxed pl-10">"${escGuideHtml(r.comment)}"</p>
      ${renderReviewMediaHtml(r.media, 'pl-10')}
      ${r.reply ? `
        <div class="ml-10 p-2.5 rounded bg-blue-50/80 border border-blue-100 text-xs text-blue-900">
          <p class="font-bold text-[11px] text-blue-700 flex items-center gap-1">
            ${escGuideHtml(r.repliedBy || 'Nhân viên bán hàng')}:
          </p>
          <p class="mt-0.5">${escGuideHtml(r.reply)}</p>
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
  const itemStock = Number(item.stock ?? INVENTORY[item.id] ?? 0);
  const outOfBatch = itemStock <= 0;
  const itemRevStats = getProductReviewStats(item.id);
  const itemAvg = itemRevStats.count > 0 ? itemRevStats.avg : (Number(item.reviewsCount) > 0 ? Number(item.rating) : 0);
  const itemCount = itemRevStats.count > 0 ? itemRevStats.count : Number(item.reviewsCount || 0);
  const itemSold = Number(item.soldCount || 0);
  const disc = item.originalPrice > item.price ? Math.round(((item.originalPrice - item.price) / item.originalPrice) * 100) : 0;

  return `
    <div onclick="openQuickView(${item.id})" class="bg-white rounded-md border border-emerald-100 overflow-hidden shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col cursor-pointer group">
      <div class="relative aspect-[4/3] bg-slate-100 overflow-hidden">
        <img src="${item.image}" alt="${escGuideHtml(item.name)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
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
          <span class="text-[10px] font-bold text-brand-700 uppercase tracking-wider block">${escGuideHtml(item.categoryLabel || 'Giống cây F1')}</span>
          <h5 class="font-heading font-bold text-sm text-slate-900 group-hover:text-brand-700 transition line-clamp-2 leading-snug mt-0.5">${escGuideHtml(item.name)}</h5>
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
            <span class="font-heading font-extrabold text-brand-700 text-base">${formatVND(item.price)}</span>
            ${item.originalPrice > item.price ? `<span class="text-[11px] text-slate-400 line-through ml-1">${formatVND(item.originalPrice)}</span>` : ''}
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
  const product = PRODUCTS.find(p => p.id === productId);
  if (!product) return;

  closeAllFullPageViews('quickViewBackdrop');
  syncSiteTopShellOffset();
  currentQuickViewProductId = product.id;
  if (typeof pushAppRoute === 'function') pushAppRoute(`/san-pham/${product.id}`);
  currentQuickViewReviewFilter = 'all';
  quickReviewRating = 5;
  quickReviewUploadedMedia = [];
  const revStats = getProductReviewStats(product.id);
  const reviewQuota = getCurrentUserProductReviewQuota(product.id);
  const canReview = reviewQuota.canReview;
  const availStock = Number(product.stock ?? INVENTORY[product.id] ?? 0);
  const isOutOfBatch = availStock <= 0;
  const isWished = wishlist.some(id => String(id) === String(product.id));
  const discountPercent = product.originalPrice > product.price
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : 0;
  const soldTotal = Number(product.soldCount || 0);

  // Update top sticky bar breadcrumb & cart badge
  const bcEl = document.getElementById('quickViewBreadcrumb');
  if (bcEl) {
    bcEl.innerHTML = `
      <span onclick="closeQuickView()" class="hover:text-brand-700 cursor-pointer transition shrink-0">Trang chủ</span>
      <span class="text-slate-300">/</span>
      <span onclick="closeQuickView(); filterByCategory('${escGuideHtml(product.category)}');" class="hover:text-brand-700 cursor-pointer transition shrink-0">${escGuideHtml(product.categoryLabel)}</span>
      <span class="text-slate-300">/</span>
      <span class="font-bold text-slate-800 truncate">${escGuideHtml(product.name)}</span>
    `;
  }
  const qvCartBadge = document.getElementById('quickViewCartBadge');
  if (qvCartBadge) {
    const totalQty = cart.reduce((acc, c) => acc + (Number(c.qty) || 0), 0);
    qvCartBadge.textContent = String(totalQty);
  }

  // Compute Related Seedlings (same category, up to 4) & Best-Selling Seedlings (sorted by real soldCount + reviews, up to 4)
  const otherProducts = PRODUCTS.filter(p => Number(p.id) !== Number(product.id));
  const sameCategory = otherProducts.filter(p => String(p.category) === String(product.category));
  const fallbackRelated = otherProducts.filter(p => String(p.category) !== String(product.category));
  const relatedProducts = [...sameCategory, ...fallbackRelated].slice(0, 4);

  const bestSellingProducts = [...otherProducts]
    .sort((a, b) => {
      const soldDiff = Number(b.soldCount || 0) - Number(a.soldCount || 0);
      if (soldDiff !== 0) return soldDiff;
      const revDiff = Number(b.reviewsCount || 0) - Number(a.reviewsCount || 0);
      if (revDiff !== 0) return revDiff;
      return Number(b.rating || 0) - Number(a.rating || 0);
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
          <button type="button" onclick="handleSubmitQuickViewReview(${product.id})" class="px-4 py-2 rounded bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-sm transition flex items-center gap-1.5">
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
            <img src="${product.image}" alt="${escGuideHtml(product.name)}" class="w-full h-full object-cover block" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
            <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <span class="bg-brand-600 text-white font-bold text-[11px] px-3 py-1 rounded uppercase tracking-wider shadow-sm">
                ${escGuideHtml(product.categoryLabel)}
              </span>
              ${!isOutOfBatch && discountPercent > 0 ? `
                <span class="bg-rose-500 text-white font-bold text-[11px] px-2.5 py-1 rounded shadow-sm">-${discountPercent}%</span>
              ` : ''}
            </div>
            <button type="button" onclick="toggleWishlist(${product.id}); openQuickView(${product.id});" class="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 hover:bg-white shadow-md flex items-center justify-center transition" title="Lưu vào yêu thích">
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
              <span class="text-slate-600">${escGuideHtml(product.origin)}</span>
            </div>

            <h1 class="font-heading font-extrabold text-2xl sm:text-3xl text-slate-900 leading-tight">${escGuideHtml(product.name)}</h1>

            ${product.description ? `<p class="text-xs sm:text-sm text-slate-600 leading-relaxed">${escGuideHtml(product.description)}</p>` : ''}

            <div class="flex items-baseline gap-2.5 flex-wrap p-3.5 rounded-md bg-gradient-to-r from-emerald-50/80 to-brand-50/50 border border-emerald-100">
              <span class="font-heading font-extrabold text-2xl sm:text-3xl text-brand-700">${formatVND(product.price)}</span>
              ${product.originalPrice > product.price ? `<span class="text-sm text-slate-400 line-through">${formatVND(product.originalPrice)}</span>` : ''}
              <span class="text-xs text-brand-800 font-semibold bg-white px-2.5 py-0.5 rounded border border-brand-200 ml-auto">Đơn vị: ${escGuideHtml(product.unit)}</span>
            </div>

            <!-- Bảng Thông Số Sinh Trưởng Chuẩn Nông Học + Đợt thu hoạch & Bảo quản (gộp gọn 1 khung) -->
            ${(() => {
              const pSoil = product.loaiDatPhuHop || product.soilType || '';
              const pTemp = product.nhietDoPhuHop || product.temperature || '';
              const pSeason = product.muaVuTrong || product.season || '';
              const pDays = product.thoiGianSinhTruong || product.growingDays || '';
              const isSynced = product.plantSyncStatus === 'DaDongBo';
              return `
                <div class="p-3.5 rounded-md bg-white border border-emerald-200/80 shadow-2xs space-y-2.5">
                  ${product.scientificName ? `
                    <div class="text-[11px] text-slate-600 flex items-center gap-1.5 bg-emerald-50/50 px-2.5 py-1.5 rounded border border-emerald-100">
                      <span class="font-bold text-emerald-800">Tên khoa học:</span>
                      <span class="italic font-serif text-emerald-900 font-semibold">${escGuideHtml(product.scientificName)}</span>
                      ${product.englishName ? `<span class="text-slate-500">(${escGuideHtml(product.englishName)})</span>` : ''}
                    </div>
                  ` : ''}
                  <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                    ${product.lifeCycle ? `
                      <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100">
                        <span class="text-[10px] font-bold text-emerald-700 block">Chu kỳ sống</span>
                        <span class="text-slate-800 font-semibold">${escGuideHtml(product.lifeCycle)}</span>
                      </div>
                    ` : ''}
                    ${product.sunlight ? `
                      <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100">
                        <span class="text-[10px] font-bold text-emerald-700 block">Ánh sáng</span>
                        <span class="text-slate-800 font-semibold">${escGuideHtml(product.sunlight)}</span>
                      </div>
                    ` : ''}
                    ${product.watering ? `
                      <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100">
                        <span class="text-[10px] font-bold text-emerald-700 block">Nhu cầu tưới nước</span>
                        <span class="text-slate-800 font-semibold">${escGuideHtml(product.watering)}</span>
                      </div>
                    ` : ''}
                    ${(product.soilPh || pSoil) ? `
                      <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100">
                        <span class="text-[10px] font-bold text-emerald-700 block">Đất &amp; Độ pH</span>
                        <span class="text-slate-800 font-semibold">${escGuideHtml([pSoil, product.soilPh ? (/^pH/i.test(product.soilPh) ? product.soilPh : `pH ${product.soilPh}`) : ''].filter(Boolean).join(' • '))}</span>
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
                  ${product.toxicityNote ? `
                    <div class="p-2.5 rounded bg-emerald-50/60 border border-emerald-100 text-[11px] text-slate-700">
                      <strong class="text-emerald-800">An toàn với người &amp; vật nuôi:</strong> ${escGuideHtml(product.toxicityNote)}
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
                  onclick="addFromModal(${product.id})"
                  class="flex-1 min-w-[160px] py-3 px-4 bg-emerald-50 hover:bg-emerald-100 text-brand-800 border-2 border-brand-200 font-bold text-xs sm:text-sm rounded transition flex items-center justify-center gap-2"
                >
                  <i class="fa-solid fa-cart-plus"></i> Thêm Vào Giỏ Hàng
                </button>

                <button
                  type="button"
                  onclick="buyNowFromModal(${product.id})"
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
            <p class="text-xs text-slate-500">Các giống cây cùng nhóm <strong>${escGuideHtml(product.categoryLabel)}</strong> có thể bạn cũng quan tâm</p>
          </div>
          <button type="button" onclick="closeQuickView(); filterByCategory('${escGuideHtml(product.category)}');" class="text-xs font-bold text-brand-700 hover:underline flex items-center gap-1">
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
  const qvCartBadge = document.getElementById('quickViewCartBadge');
  if (qvCartBadge) {
    qvCartBadge.textContent = String(cart.reduce((acc, c) => acc + (Number(c.qty) || 0), 0));
  }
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

// ================= CHECKOUT MODAL & ĐẶT LẠI ĐƠN ĐÃ HỦY =================
function getActiveCheckoutItems() {
  if (Array.isArray(checkoutOverrideItems)) {
    return checkoutOverrideItems;
  }
  return getSelectedCartItems();
}

function renderCheckoutItemsPreview() {
  const isReorder = Array.isArray(checkoutOverrideItems);
  const items = getActiveCheckoutItems();
  const countLbl = document.getElementById('checkoutItemsCountLabel');
  const totalSelectedQty = items.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
  if (countLbl) countLbl.innerText = `${totalSelectedQty} bầu cây`;

  const previewEl = document.getElementById('checkoutSelectedItemsPreview');
  if (!previewEl) return;

  if (items.length === 0) {
    previewEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Chưa có sản phẩm nào trong đơn đặt lại.</p>`;
    return;
  }

  previewEl.innerHTML = items.map((item, idx) => `
    <div class="flex items-center justify-between gap-2.5 p-2.5 rounded bg-slate-50 border border-slate-200/80 text-xs">
      <div class="flex items-center gap-2.5 min-w-0 flex-1">
        <img src="${item.image}" alt="${item.name}" class="w-10 h-10 rounded object-cover shrink-0 border border-slate-200" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
        <div class="min-w-0 flex-1">
          <p class="font-bold text-slate-800 truncate">${item.name}</p>
          <p class="text-[11px] text-slate-500">${formatVND(item.price)} × <strong>${item.qty}</strong>${isReorder && item.maxStock ? ` <span class="text-[10px] text-slate-400">(Tồn: ${item.maxStock})</span>` : ''}</p>
        </div>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        ${isReorder ? `
          <div class="inline-flex items-center border border-slate-200 rounded bg-white">
            <button type="button" onclick="adjustCheckoutReorderQty(${idx}, -1)" class="w-6 h-6 text-slate-600 hover:bg-slate-100 font-bold text-xs transition">−</button>
            <span class="px-2 text-[11px] font-bold text-slate-800">${item.qty}</span>
            <button type="button" onclick="adjustCheckoutReorderQty(${idx}, 1)" class="w-6 h-6 text-slate-600 hover:bg-slate-100 font-bold text-xs transition">+</button>
          </div>
        ` : ''}
        <span class="font-extrabold text-brand-700 min-w-[68px] text-right">${formatVND(item.price * item.qty)}</span>
      </div>
    </div>
  `).join('');
}

function adjustCheckoutReorderQty(index, delta) {
  if (!Array.isArray(checkoutOverrideItems) || !checkoutOverrideItems[index]) return;
  const item = checkoutOverrideItems[index];
  const maxStock = Number(item.maxStock || 999);
  const nextQty = (Number(item.qty) || 1) + delta;
  if (nextQty <= 0) {
    if (checkoutOverrideItems.length <= 1) {
      showToast('Đơn đặt lại cần có ít nhất 1 sản phẩm!', 'warning');
      return;
    }
    checkoutOverrideItems.splice(index, 1);
  } else if (nextQty > maxStock) {
    showToast(`Giống "${item.name}" hiện chỉ còn ${maxStock} bầu trong kho!`, 'warning');
    item.qty = maxStock;
  } else {
    item.qty = nextQty;
  }
  renderCheckoutItemsPreview();
  updateCartUI();
}

function _stripSystemOrderNotes(note) {
  return String(note || '')
    .split('|')
    .map(part => part.trim())
    .filter(part => part && !/^\[(Đã nhận tiền COD|Đã thanh toán VietQR|Khách đã xác nhận nhận hàng)/i.test(part))
    .join(' | ');
}

function reorderCancelledOrder(orderId) {
  if (!currentUser) {
    showToast('Vui lòng đăng nhập tài khoản để đặt lại đơn hàng!', 'warning');
    openLoginModal('customer');
    return;
  }
  const order = ORDERS.find(o => o.orderId === orderId && String(o.customerId) === String(currentUser.id));
  if (!order) {
    showToast('Không tìm thấy đơn hàng này trong tài khoản của bạn!', 'error');
    return;
  }
  if (!Array.isArray(order.items) || order.items.length === 0) {
    showToast('Đơn hàng cũ không có danh sách sản phẩm để đặt lại!', 'error');
    return;
  }

  const validItems = [];
  const skippedOutOfStock = [];
  const adjustedQtyNames = [];

  order.items.forEach(it => {
    const liveProd = Array.isArray(PRODUCTS)
      ? PRODUCTS.find(p => String(p.id) === String(it.id))
      : null;
    const stock = liveProd ? Number(liveProd.stock || 0) : Number(it.qty || 1);
    if (liveProd && stock <= 0) {
      skippedOutOfStock.push(it.name || liveProd.name);
      return;
    }
    const desiredQty = Math.max(1, Number(it.qty || 1));
    const finalQty = liveProd ? Math.min(desiredQty, stock) : desiredQty;
    if (liveProd && finalQty < desiredQty) {
      adjustedQtyNames.push(`${liveProd.name} (còn ${stock})`);
    }
    validItems.push({
      id: liveProd ? liveProd.id : it.id,
      name: liveProd ? liveProd.name : it.name,
      price: liveProd ? Number(liveProd.price) : Number(it.price || 0),
      unit: liveProd ? (liveProd.unit || it.unit || 'Cây giống F1') : (it.unit || 'Cây giống F1'),
      qty: finalQty,
      maxStock: liveProd ? stock : 999,
      image: (liveProd && liveProd.image) ? liveProd.image : (it.image || '/static/images/hoanong-placeholder.svg')
    });
  });

  if (validItems.length === 0) {
    showToast('Rất tiếc, tất cả cây giống trong đơn cũ hiện đã tạm hết đợt mở bán!', 'warning');
    return;
  }
  if (skippedOutOfStock.length > 0) {
    showToast(`Đã bỏ qua giống tạm hết đợt: ${skippedOutOfStock.join(', ')}`, 'warning');
  }
  if (adjustedQtyNames.length > 0) {
    showToast(`Đã điều chỉnh số lượng theo tồn kho hiện tại: ${adjustedQtyNames.join(', ')}`, 'info');
  }

  openCheckoutModal({ reorderOrder: order, items: validItems });
}

// Checkout Modal
function openCheckoutModal(options = null) {
  if (!currentUser) {
    showToast('Vui lòng Đăng nhập tài khoản Khách Hàng để thanh toán đơn hàng!', 'error');
    openLoginModal('customer');
    return;
  }

  const reorderOrder = options && options.reorderOrder ? options.reorderOrder : null;
  const reorderItems = options && Array.isArray(options.items) ? options.items : null;

  if (reorderOrder && reorderItems && reorderItems.length > 0) {
    checkoutOverrideItems = reorderItems.map(it => ({ ...it }));
    checkoutReorderOrderId = reorderOrder.orderId;
  } else {
    checkoutOverrideItems = null;
    checkoutReorderOrderId = null;
    if (cart.length === 0) {
      showToast('Giỏ hàng trống, không thể thanh toán!', 'error');
      return;
    }
    const selectedItems = getSelectedCartItems();
    if (selectedItems.length === 0) {
      showToast('Vui lòng tích chọn ít nhất 1 sản phẩm trong giỏ để đặt mua!', 'error');
      return;
    }
  }

  const reorderBanner = document.getElementById('checkoutReorderBanner');
  const reorderBannerTitle = document.getElementById('checkoutReorderBannerTitle');
  if (reorderBanner) {
    if (checkoutReorderOrderId) {
      reorderBanner.classList.remove('hidden');
      if (reorderBannerTitle) {
        reorderBannerTitle.innerText = `Đang đặt lại từ đơn đã hủy #${checkoutReorderOrderId}`;
      }
    } else {
      reorderBanner.classList.add('hidden');
    }
  }

  // Hiển thị danh sách các sản phẩm cần đặt
  renderCheckoutItemsPreview();

  // Cập nhật thông tin địa chỉ mặc định của tài khoản đang đăng nhập
  const defName = (currentUser.fullName || '').trim();
  const defPhone = (currentUser.phone || '').trim();
  const defAddr = (currentUser.address || '').trim();

  const defNameEl = document.getElementById('defaultAddrName');
  const defPhoneEl = document.getElementById('defaultAddrPhone');
  const defAddrEl = document.getElementById('defaultAddrText');
  if (defNameEl) defNameEl.innerText = defName || 'Chưa cập nhật tên';
  if (defPhoneEl) defPhoneEl.innerText = defPhone || 'Chưa có SĐT';
  if (defAddrEl) defAddrEl.innerText = defAddr || 'Chưa có địa chỉ mặc định trong tài khoản';

  // Gợi ý nhanh các địa chỉ giao hàng khác từng đặt của tài khoản này
  renderSavedOtherAddresses();

  const defaultRadio = document.getElementById('addrModeDefault');
  const otherRadio = document.getElementById('addrModeOther');

  if (reorderOrder) {
    const oldName = (reorderOrder.customerName || '').trim();
    const oldPhone = (reorderOrder.customerPhone || '').trim();
    const oldAddr = (reorderOrder.customerAddress || '').trim();
    const sameAsDefault = (
      defName.length >= 2 && defPhone.length >= 9 && defAddr.length >= 5 &&
      oldName.toLowerCase() === defName.toLowerCase() &&
      oldPhone === defPhone &&
      oldAddr.toLowerCase() === defAddr.toLowerCase()
    );

    if (sameAsDefault) {
      if (defaultRadio) defaultRadio.checked = true;
      toggleCheckoutAddressMode('default');
    } else {
      if (otherRadio) otherRadio.checked = true;
      toggleCheckoutAddressMode('other', {
        name: oldName || defName,
        phone: oldPhone || defPhone,
        address: oldAddr || defAddr
      });
    }

    const noteEl = document.getElementById('orderNote');
    if (noteEl) noteEl.value = _stripSystemOrderNotes(reorderOrder.deliveryNote);

    const oldIsOnline = isOnlinePaymentMethod(reorderOrder.paymentMethod);
    const targetPmValue = oldIsOnline ? 'BANK_QR' : 'COD';
    const pmRadio = document.querySelector(`input[name="paymentMethod"][value="${targetPmValue}"]`);
    if (pmRadio) pmRadio.checked = true;
    toggleQRPreview(oldIsOnline);
  } else {
    // Nếu tài khoản đủ tên, SĐT, địa chỉ mặc định -> mặc định chọn 'default'; ngược lại chuyển sang 'other' để nhập
    const hasCompleteDefault = defName.length >= 2 && defPhone.length >= 9 && defAddr.length >= 5;
    if (hasCompleteDefault) {
      if (defaultRadio) defaultRadio.checked = true;
      toggleCheckoutAddressMode('default');
    } else {
      if (otherRadio) otherRadio.checked = true;
      toggleCheckoutAddressMode('other');
    }
    const codRadio = document.querySelector('input[name="paymentMethod"][value="COD"]');
    if (codRadio) codRadio.checked = true;
    toggleQRPreview(false);
  }

  // Đóng giỏ hàng nếu đang mở, đóng các trang toàn màn hình khác & mở Trang Thanh Toán toàn màn hình
  const drawer = document.getElementById('cartDrawer');
  const drawerBackdrop = document.getElementById('cartDrawerBackdrop');
  if (drawer && !drawer.classList.contains('translate-x-full')) {
    drawer.classList.add('translate-x-full');
    drawerBackdrop?.classList.add('hidden');
  }
  closeAllFullPageViews('checkoutBackdrop');
  syncSiteTopShellOffset();
  updateCartUI();
  document.getElementById('checkoutBackdrop').classList.remove('hidden');
  syncBodyScrollLock();
  if (typeof pushAppRoute === 'function') pushAppRoute('/thanh-toan');
  const scrollBox = document.getElementById('checkoutScrollBox');
  if (scrollBox) scrollBox.scrollTop = 0;
}

function renderSavedOtherAddresses() {
  const wrap = document.getElementById('savedOtherAddressesWrap');
  const list = document.getElementById('savedOtherAddressesList');
  if (!wrap || !list || !currentUser) return;

  const defKey = `${(currentUser.fullName || '').trim()}|${(currentUser.phone || '').trim()}|${(currentUser.address || '').trim()}`.toLowerCase();
  const seen = new Set([defKey]);
  const saved = [];
  (ORDERS || []).forEach(o => {
    if (String(o.customerId) !== String(currentUser.id)) return;
    const n = (o.customerName || '').trim();
    const p = (o.customerPhone || '').trim();
    const a = (o.customerAddress || '').trim();
    if (!n || !p || !a) return;
    const k = `${n}|${p}|${a}`.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      saved.push({ name: n, phone: p, address: a });
    }
  });

  if (saved.length === 0) {
    wrap.classList.add('hidden');
    list.innerHTML = '';
    return;
  }

  wrap.classList.remove('hidden');
  list.innerHTML = saved.slice(0, 4).map((addr, idx) => `
    <button type="button" onclick="applySavedOtherAddress(${idx})"
      data-name="${addr.name.replace(/"/g, '&quot;')}"
      data-phone="${addr.phone.replace(/"/g, '&quot;')}"
      data-address="${addr.address.replace(/"/g, '&quot;')}"
      id="savedOtherAddrBtn_${idx}"
      class="px-2.5 py-1.5 rounded bg-white hover:bg-emerald-100 border border-emerald-200 text-[11px] text-slate-700 font-semibold transition text-left">
      ${addr.name} • ${addr.address.slice(0, 28)}${addr.address.length > 28 ? '...' : ''}
    </button>
  `).join('');
}

function applySavedOtherAddress(idx) {
  const btn = document.getElementById(`savedOtherAddrBtn_${idx}`);
  if (!btn) return;
  const nameEl = document.getElementById('orderName');
  const phoneEl = document.getElementById('orderPhone');
  const addrEl = document.getElementById('orderAddress');
  if (nameEl) nameEl.value = btn.getAttribute('data-name') || '';
  if (phoneEl) phoneEl.value = btn.getAttribute('data-phone') || '';
  if (addrEl) addrEl.value = btn.getAttribute('data-address') || '';
}

function toggleCheckoutAddressMode(mode, prefill = null) {
  const defaultBox = document.getElementById('defaultAddressPreviewBox');
  const otherBox = document.getElementById('otherAddressFormBox');
  const nameEl = document.getElementById('orderName');
  const phoneEl = document.getElementById('orderPhone');
  const addrEl = document.getElementById('orderAddress');

  if (mode === 'other') {
    defaultBox?.classList.add('hidden');
    otherBox?.classList.remove('hidden');
    if (nameEl) { nameEl.required = true; nameEl.value = prefill ? (prefill.name || '') : ''; }
    if (phoneEl) { phoneEl.required = true; phoneEl.value = prefill ? (prefill.phone || '') : ''; }
    if (addrEl) { addrEl.required = true; addrEl.value = prefill ? (prefill.address || '') : ''; }
    if (!prefill) setTimeout(() => nameEl?.focus(), 50);
  } else {
    defaultBox?.classList.remove('hidden');
    otherBox?.classList.add('hidden');
    if (nameEl) { nameEl.required = false; nameEl.value = (currentUser?.fullName || '').trim(); }
    if (phoneEl) { phoneEl.required = false; phoneEl.value = (currentUser?.phone || '').trim(); }
    if (addrEl) { addrEl.required = false; addrEl.value = (currentUser?.address || '').trim(); }
  }
}

function closeCheckoutModal() {
  checkoutOverrideItems = null;
  checkoutReorderOrderId = null;
  document.getElementById('checkoutReorderBanner')?.classList.add('hidden');
  document.getElementById('checkoutBackdrop').classList.add('hidden');
  updateCartUI();
  syncBodyScrollLock();
  if (typeof pushAppRoute === 'function') pushAppRoute('/');
}

function toggleQRPreview(show) {
  const block = document.getElementById('qrPreviewBlock');
  const submitBtn = document.getElementById('checkoutSubmitBtn');
  if (show) {
    block?.classList.remove('hidden');
    if (submitBtn) submitBtn.innerText = 'Tiến Hành Thanh Toán QR';
  } else {
    block?.classList.add('hidden');
    if (submitBtn) submitBtn.innerText = 'Hoàn Tất Đặt Hàng';
  }
}

// ================= VIETQR + SEPAY LIVE PAYMENT FLOW =================
let activeVietQrSession = null;
let vietQrPollInterval = null;
let vietQrCountdownInterval = null;

function copyPaymentText(text, label) {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showToast(`Đã copy ${label}: ${text}`, 'success');
    }).catch(() => {
      showToast(`${label}: ${text}`, 'info');
    });
  } else {
    showToast(`${label}: ${text}`, 'info');
  }
}

function stopVietQrTimers() {
  if (vietQrPollInterval) {
    clearInterval(vietQrPollInterval);
    vietQrPollInterval = null;
  }
  if (vietQrCountdownInterval) {
    clearInterval(vietQrCountdownInterval);
    vietQrCountdownInterval = null;
  }
}

function closeVietQrModal() {
  stopVietQrTimers();
  activeVietQrSession = null;
  document.getElementById('vietqrPaymentModalBackdrop')?.classList.add('hidden');
}

async function cancelVietQrAndReturnToCart() {
  const orderId = activeVietQrSession?.payment?.orderId;
  closeVietQrModal();

  if (orderId && isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/payments/${encodeURIComponent(orderId)}/cancel`, {
        method: 'POST'
      });
      if (res.ok) {
        const data = await res.json();
        if (data.order) {
          const idx = ORDERS.findIndex(o => o.orderId === data.order.orderId);
          if (idx > -1) ORDERS[idx] = data.order;
        }
        loadProductsFromApi();
        renderCustomerOrders();
        if (typeof renderSalesOrders === 'function') renderSalesOrders();
      }
    } catch (err) {
      console.warn('Could not cancel pending QR order:', err);
    }
  }

  activeVietQrSession = null;
  showToast('Đã hủy giao dịch QR — các sản phẩm trong giỏ hàng của bạn vẫn còn nguyên!', 'info');
  toggleCartDrawer();
}

async function reopenOrderQrPayment(orderId) {
  const order = ORDERS.find(o => o.orderId === orderId);
  if (!order) return;
  let bankCfg = { bankId: 'TPB', bankName: 'TPBank', accountNo: '93171828888', accountName: 'TRAN NGOC QUI', sepayConfigured: true };
  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/payments/config`);
      if (res.ok) bankCfg = await res.json();
    } catch (e) {}
  }
  const digits = String(order.orderId).replace(/\D/g, '');
  const transferContent = digits ? `HOANONG DH${digits}` : `HOANONG ${order.orderId}`;
  const qrUrl = `https://img.vietqr.io/image/${bankCfg.bankId}-${bankCfg.accountNo}-compact2.png?amount=${Math.max(0, Number(order.finalTotal || 0))}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(bankCfg.accountName)}`;
  closeRoleModal();
  openVietQrPaymentModal(order, {
    orderId: order.orderId,
    amount: order.finalTotal,
    transferContent,
    bankId: bankCfg.bankId,
    bankName: bankCfg.bankName,
    accountNo: bankCfg.accountNo,
    accountName: bankCfg.accountName,
    qrUrl,
    sepayConfigured: bankCfg.sepayConfigured
  }, order.items || []);
}

function openVietQrPaymentModal(orderObj, paymentInfo, orderedItems, opts = {}) {
  stopVietQrTimers();
  activeVietQrSession = {
    order: orderObj,
    payment: paymentInfo,
    amount: paymentInfo.amount,
    orderedItems: orderedItems || orderObj.items || [],
    skipCartRemoval: Boolean(opts && opts.skipCartRemoval),
    remainingSeconds: 600
  };

  document.getElementById('vietqrOrderId').innerText = '#' + paymentInfo.orderId;
  document.getElementById('vietqrModalImg').src = paymentInfo.qrUrl;
  document.getElementById('vietqrBankName').innerText = paymentInfo.bankName || 'TPBank';
  document.getElementById('vietqrAccountNo').innerText = paymentInfo.accountNo;
  document.getElementById('vietqrAccountName').innerText = paymentInfo.accountName;
  document.getElementById('vietqrAmountText').innerText = formatVND(paymentInfo.amount);
  document.getElementById('vietqrTransferContent').innerText = paymentInfo.transferContent;
  document.getElementById('vietqrCountdown').innerText = '10:00';

  const statusBanner = document.getElementById('vietqrStatusBanner');
  if (statusBanner) {
    statusBanner.className = 'mt-4 p-3 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-xs flex items-center justify-center gap-2.5 font-semibold';
    statusBanner.innerHTML = `<span id="vietqrStatusText">Đang tự động kiểm tra giao dịch từ ${paymentInfo.bankName} / MoMo...</span>`;
  }

  document.getElementById('vietqrPaymentModalBackdrop').classList.remove('hidden');

  // Đồng hồ đếm ngược 10 phút
  vietQrCountdownInterval = setInterval(() => {
    if (!activeVietQrSession) {
      stopVietQrTimers();
      return;
    }
    activeVietQrSession.remainingSeconds--;
    const sec = Math.max(0, activeVietQrSession.remainingSeconds);
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    const el = document.getElementById('vietqrCountdown');
    if (el) el.innerText = `${m}:${s}`;

    if (sec <= 0) {
      stopVietQrTimers();
      const stText = document.getElementById('vietqrStatusText');
      if (stText) stText.innerText = 'Hết thời gian tự kiểm tra. Bạn vẫn có thể bấm "Kiểm tra ngay" sau khi chuyển khoản.';
    }
  }, 1000);

  // Tự động gọi SePay kiểm tra tiền về mỗi 4 giây
  vietQrPollInterval = setInterval(() => {
    checkVietQrPaymentNow(false);
  }, 4000);
}

async function checkVietQrPaymentNow(isManualClick = false) {
  if (!activeVietQrSession || !isApiConnected) return;
  const orderId = activeVietQrSession.payment.orderId;
  const statusTextEl = document.getElementById('vietqrStatusText');

  if (isManualClick && statusTextEl) {
    statusTextEl.innerText = 'Đang kiểm tra giao dịch mới nhất từ SePay (TPBank)...';
  }

  try {
    const res = await fetch(`${API_BASE}/api/payments/${encodeURIComponent(orderId)}/check`);
    if (!res.ok) return;
    const data = await res.json();

    // Nếu người dùng đã đóng hoặc hủy modal QR trong lúc chờ phản hồi thì bỏ qua
    if (!activeVietQrSession || activeVietQrSession.payment.orderId !== orderId) return;

    if (data.paid) {
      stopVietQrTimers();
      const paidOrder = data.order || activeVietQrSession.order;
      const orderedItems = activeVietQrSession.orderedItems;
      const txInfo = data.transaction || null;

      // Cập nhật trạng thái đơn trong mảng ORDERS
      const idx = ORDERS.findIndex(o => o.orderId === paidOrder.orderId);
      if (idx > -1) {
        ORDERS[idx] = paidOrder;
      } else {
        ORDERS.unshift(paidOrder);
      }

      // Chỉ xóa khỏi giỏ hàng nếu đơn được đặt từ giỏ hàng (không xóa khi đặt lại từ đơn cũ)
      if (!activeVietQrSession.skipCartRemoval) {
        removePurchasedItemsFromCart(orderedItems);
      }

      // Hiệu ứng đã nhận tiền trong modal QR trước khi chuyển sang Success Modal
      const banner = document.getElementById('vietqrStatusBanner');
      if (banner) {
        banner.className = 'mt-4 p-3 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs flex items-center justify-center gap-2 font-bold';
        banner.innerHTML = `<span>${data.message || 'Đã nhận tiền! Thanh toán thành công!'}</span>`;
      }

      showToast(`${data.message || 'Thanh toán chuyển khoản thành công!'}`, 'success');

      renderCustomerOrders();
      renderProducts();
      if (typeof renderSalesOrders === 'function') renderSalesOrders();

      setTimeout(() => {
        closeVietQrModal();
        showOrderSuccessModal(paidOrder, orderedItems, true, txInfo);
      }, 800);
    } else if (isManualClick) {
      showToast(data.message || 'Chưa thấy giao dịch vào tài khoản. Vui lòng đợi vài giây rồi thử lại!', 'info');
      if (statusTextEl) {
        statusTextEl.innerText = data.message || 'Chưa thấy tiền vào, hệ thống vẫn đang tự kiểm tra mỗi 4 giây...';
      }
    }
  } catch (err) {
    console.warn('Error polling SePay payment status:', err);
    if (isManualClick) {
      showToast('Không thể kết nối máy chủ kiểm tra thanh toán', 'error');
    }
  }
}

function showOrderSuccessModal(orderObj, orderedItems, isPaidOnline = false, txInfo = null) {
  const finalOrderId = orderObj.orderId;
  document.getElementById('successOrderId').innerText = '#' + finalOrderId;
  document.getElementById('successName').innerText = orderObj.customerName;
  document.getElementById('successPhone').innerText = orderObj.customerPhone;
  document.getElementById('successAddress').innerText = orderObj.customerAddress;

  const titleEl = document.getElementById('successModalTitle');
  const paidBadge = document.getElementById('successPaidBadge');
  const paidText = document.getElementById('successPaidText');
  if (isPaidOnline) {
    if (titleEl) titleEl.innerText = 'Thanh Toán Thành Công!';
    if (paidBadge) paidBadge.classList.remove('hidden');
    if (paidText) {
      const amountLabel = txInfo?.amountIn ? formatVND(txInfo.amountIn) : formatVND(orderObj.finalTotal);
      paidText.innerText = `Đã nhận ${amountLabel} qua VietQR / TPBank`;
    }
  } else {
    if (titleEl) titleEl.innerText = 'Đặt Hàng Thành Công!';
    if (paidBadge) paidBadge.classList.add('hidden');
  }

  const itemsList = orderedItems && orderedItems.length > 0 ? orderedItems : (orderObj.items || []);
  const canViewGuidesNow = isOrderGuideUnlocked(orderObj);
  const successGuidesEl = document.getElementById('successOrderGuides');
  if (successGuidesEl) {
    if (canViewGuidesNow) {
      successGuidesEl.innerHTML = `
        <div class="p-3.5 bg-emerald-50 rounded-md border border-emerald-200 text-left space-y-2">
          <p class="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
            Đã xác nhận nhận hàng — Cẩm nang gieo trồng đã mở khóa cho đơn #${finalOrderId}:
          </p>
          <div class="space-y-1.5 pt-1">
            ${itemsList.map(item => `
              <div class="flex items-center justify-between bg-white p-2.5 rounded border border-emerald-100 shadow-xs">
                <div class="space-y-0.5">
                  <p class="text-xs font-bold text-slate-800">${item.name}</p>
                  <p class="text-[10px] text-slate-400">SL: x${item.qty}</p>
                </div>
                <button onclick="closeSuccessModal(); viewOrderPlantGuide(${item.id}, '${finalOrderId}')" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded shadow-xs transition flex items-center gap-1">
                  <i class="fa-solid fa-book-open text-[10px] text-amber-300"></i> Xem chi tiết
                </button>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else {
      successGuidesEl.innerHTML = `
        <div class="p-3.5 bg-amber-50 rounded-md border border-amber-200 text-left space-y-1.5">
          <p class="text-xs font-bold text-amber-900 flex items-center gap-1.5">
            Cẩm nang gieo trồng sẽ mở khóa khi bạn nhận hàng
          </p>
          <p class="text-[11px] text-amber-800 leading-relaxed">
            Sau khi đơn hàng <strong>#${finalOrderId}</strong> được giao thành công và bạn bấm nút <strong>"Xác nhận đã nhận hàng"</strong> trong mục <em>Lịch sử đơn hàng</em>, cẩm nang kỹ thuật canh tác và mục đánh giá sản phẩm sẽ <strong>tự động mở khóa</strong>.
          </p>
        </div>
      `;
    }
  }

  document.getElementById('successModalBackdrop').classList.remove('hidden');
}

// Handle Order Submission
async function handlePlaceOrder(e) {
  e.preventDefault();

  const addrMode = document.querySelector('input[name="checkoutAddressMode"]:checked')?.value || 'default';
  const name = addrMode === 'other'
    ? document.getElementById('orderName').value.trim()
    : (currentUser?.fullName || document.getElementById('orderName').value || '').trim();
  const phone = addrMode === 'other'
    ? document.getElementById('orderPhone').value.trim()
    : (currentUser?.phone || document.getElementById('orderPhone').value || '').trim();
  const address = addrMode === 'other'
    ? document.getElementById('orderAddress').value.trim()
    : (currentUser?.address || document.getElementById('orderAddress').value || '').trim();
  const note = document.getElementById('orderNote').value.trim();
  const paymentMethod = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'COD';

  if (name.length < 2) {
    showToast('Vui lòng nhập tên người nhận (ít nhất 2 ký tự)!', 'error');
    return;
  }
  if (phone.length < 9 || phone.length > 15) {
    showToast('Vui lòng nhập số điện thoại người nhận hợp lệ (9–15 chữ số)!', 'error');
    return;
  }
  if (address.length < 5) {
    showToast('Vui lòng nhập địa chỉ giao hàng đầy đủ!', 'error');
    return;
  }

  let finalOrderId = 'HN-' + Math.floor(10000 + Math.random() * 90000);
  const isReorderMode = Array.isArray(checkoutOverrideItems);
  const orderedItems = getActiveCheckoutItems().map(item => ({ ...item }));
  if (orderedItems.length === 0) {
    showToast('Vui lòng chọn ít nhất 1 sản phẩm để đặt hàng!', 'error');
    return;
  }
  const subtotal = orderedItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  let discount = 0;
  if (appliedCoupon && COUPONS[appliedCoupon]) {
    const c = COUPONS[appliedCoupon];
    const minReq = Math.max(0, Number(c.minOrderValue || 0));
    if (c.isActive && subtotal >= minReq) {
      discount = c.discountPercent > 0
        ? Math.min(Math.round(subtotal * c.discountPercent / 100), c.maxDiscount || subtotal)
        : Math.min(c.discountAmount || c.maxDiscount || 0, subtotal);
    }
  }
  const shipping = subtotal >= 300000 || (appliedCoupon && appliedCoupon.includes('FREESHIP')) ? 0 : 30000;
  const finalTotal = Math.max(0, subtotal - discount + shipping);

  const orderPayload = {
    customerId: currentUser?.id || 3,
    customerName: name,
    customerPhone: phone,
    customerAddress: address,
    deliveryNote: note || null,
    paymentMethod: paymentMethod,
    couponCode: appliedCoupon || null,
    items: orderedItems.map(i => ({
      id: i.id,
      name: i.name,
      price: i.price,
      unit: i.unit,
      qty: i.qty,
      image: i.image
    }))
  };

  // ===== LUỒNG THANH TOÁN CHUYỂN KHOẢN VIETQR + SEPAY TỰ ĐỘNG =====
  if (paymentMethod === 'BANK_QR' && isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/payments/create-qr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload)
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.detail || 'Không thể tạo mã QR thanh toán!', 'error');
        return;
      }

      const data = await res.json();
      const createdOrder = data.order;
      const paymentInfo = data.payment;

      ORDERS.unshift(createdOrder);

      // KHÔNG xóa giỏ hàng lúc vừa mở QR — chỉ xóa khi SePay xác nhận đã thanh toán thành công!
      loadProductsFromApi();
      renderCustomerOrders();
      if (typeof renderSalesOrders === 'function') renderSalesOrders();

      closeCheckoutModal();
      openVietQrPaymentModal(createdOrder, paymentInfo, orderedItems, { skipCartRemoval: isReorderMode });
      return;
    } catch (err) {
      showToast('Lỗi kết nối máy chủ khi tạo mã QR thanh toán!', 'error');
      return;
    }
  }

  // ===== LUỒNG THANH TOÁN COD =====
  let serverOrder = null;
  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload)
      });

      if (res.ok) {
        serverOrder = await res.json();
        finalOrderId = serverOrder.orderId;
        console.log("Order saved successfully on MySQL backend:", serverOrder);
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.detail || 'Không thể đặt hàng, vui lòng kiểm tra lại thông tin người nhận!', 'error');
        return;
      }
    } catch (err) {
      console.warn("Could not save to API backend, proceeding with local order", err);
    }
  }

  const newOrder = serverOrder || {
    orderId: finalOrderId,
    customerId: currentUser?.id || 3,
    customerName: name,
    customerPhone: phone,
    customerAddress: address,
    deliveryNote: note || 'Đóng thùng bảo đảm giống cây F1',
    paymentMethod: paymentMethod,
    subtotal: subtotal,
    discount: discount,
    shippingFee: shipping,
    finalTotal: finalTotal,
    status: "Chờ xử lý",
    createdAt: new Date().toLocaleDateString('vi-VN') + " " + new Date().toLocaleTimeString('vi-VN'),
    items: orderedItems
  };
  ORDERS.unshift(newOrder);
  if (isApiConnected) {
    loadProductsFromApi();
  }

  // Chỉ xóa khỏi giỏ hàng nếu đặt từ giỏ hàng (đặt lại đơn cũ sẽ giữ nguyên giỏ hàng hiện tại)
  if (!isReorderMode) {
    removePurchasedItemsFromCart(orderedItems);
  }

  renderCustomerOrders();
  renderProducts();
  if (typeof renderSalesOrders === 'function') renderSalesOrders();

  closeCheckoutModal();
  showOrderSuccessModal(newOrder, orderedItems, false);
}

function closeSuccessModal() {
  document.getElementById('successModalBackdrop').classList.add('hidden');
}

// Newsletter & Contact Form Handlers
async function handleNewsletter(e) {
  e.preventDefault();
  const email = document.getElementById('newsletterEmail').value.trim();
  
  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/newsletter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      showToast(data.message, 'success');
      e.target.reset();
      return;
    } catch (err) {
      console.warn("Newsletter API error", err);
    }
  }

  showToast(`Cảm ơn bạn! Mã voucher 50.000đ đã được gửi tới ${email}`, 'success');
  e.target.reset();
}

async function handleContactSubmit(e) {
  e.preventDefault();
  const name = document.getElementById('contactName').value.trim();
  const phone = document.getElementById('contactPhone').value.trim();
  const needType = document.getElementById('contactType').value;
  const message = document.getElementById('contactMsg').value.trim();

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, needType, message })
      });
      const data = await res.json();
      showToast(data.message, 'success');
      e.target.reset();
      return;
    } catch (err) {
      console.warn("Contact API error", err);
    }
  }

  showToast(`Cảm ơn ${name}! Tư vấn viên Hoa Nông Seedlings sẽ gọi lại trong 15 phút.`, 'success');
  e.target.reset();
}
