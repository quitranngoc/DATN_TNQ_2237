function _getProductAvailStock(product) {
  return Number(product.soLuongTon ?? INVENTORY[product.maGiongCay] ?? 0);
}

function setCatalogStatusFilter(statusKey = 'all') {
  currentStatusFilter = statusKey;
  renderProducts();
}

function setCatalogGrowingDaysFilter(daysKey = 'all') {
  currentGrowingDaysFilter = daysKey;
  renderProducts();
}

function toggleCatalogGrowingDaysFilter(daysKey) {
  currentGrowingDaysFilter = currentGrowingDaysFilter === daysKey ? 'all' : daysKey;
  renderProducts();
}

function setCatalogPriceFilter(priceKey = 'all') {
  currentPriceFilter = priceKey;
  renderProducts();
}

function toggleCatalogPriceFilter(priceKey) {
  currentPriceFilter = currentPriceFilter === priceKey ? 'all' : priceKey;
  renderProducts();
}

function _matchesGrowingDaysFilter(product, key) {
  if (!key || key === 'all') return true;
  const days = Number(product.thoiGianSinhTruong || 0);
  if (key === '0-30') return days > 0 && days <= 30;
  if (key === '0-60') return days > 0 && days <= 60;
  if (key === '61-180') return days > 60 && days <= 180;
  if (key === 'perennial') return days > 180;
  return true;
}

function _matchesPriceFilter(product, key) {
  if (!key || key === 'all') return true;
  const price = Number(product.donGia || 0);
  if (key === '0-50') return price >= 0 && price <= 50000;
  if (key === '50-100') return price > 50000 && price <= 100000;
  if (key === '100-1000') return price > 100000 && price <= 1000000;
  return true;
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
  const daysEl = document.getElementById('catalogGrowingDaysFilter');
  const priceEl = document.getElementById('catalogPriceFilter');
  const resetBtn = document.getElementById('catalogSidebarResetBtn');
  const chipsEl = document.getElementById('catalogActiveFilterChips');
  const summaryEl = document.getElementById('catalogResultSummary');
  const mobileBadgeEl = document.getElementById('mobileFilterActiveCount');

  const baseBySearchWishlist = PRODUCTS.filter(p => {
    const matchesWishlist = !isWishlistFilterActive || wishlist.some(id => String(id) === String(p.maGiongCay));
    const matchesSearch = currentSearchTerm === '' ||
      p.tenGiongCay.toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      String(p.maGiongCay).includes(currentSearchTerm.replace(/\D/g, '') || '__none__') ||
      (p.moTa || '').toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      (p.tenDanhMuc || '').toLowerCase().includes(currentSearchTerm.toLowerCase());
    return matchesWishlist && matchesSearch;
  });

  const _isOnSale = (p) => _getProductAvailStock(p) > 0 && Number(p.donGia || 0) > 0 && Number(p.giaGoc || 0) > Number(p.donGia || 0);
  const _matchStatus = (p, stKey) => {
    const stock = _getProductAvailStock(p);
    if (stKey === 'in_stock') return stock > 0;
    if (stKey === 'on_sale') return _isOnSale(p);
    if (stKey === 'out_of_stock') return stock <= 0;
    return true;
  };
  const _matchCat = (p) => selectedCategories.length === 0 || selectedCategories.includes(String(p.maDanhMuc));

  const forStatusCounts = baseBySearchWishlist.filter(p =>
    _matchCat(p) && _matchesGrowingDaysFilter(p, currentGrowingDaysFilter) && _matchesPriceFilter(p, currentPriceFilter)
  );
  const totalAll = forStatusCounts.length;
  const totalInStock = forStatusCounts.filter(p => _getProductAvailStock(p) > 0).length;
  const totalOnSale = forStatusCounts.filter(p => _isOnSale(p)).length;
  const totalOutStock = forStatusCounts.filter(p => _getProductAvailStock(p) <= 0).length;

  if (statusEl) {
    const statusItems = [
      { key: 'all', label: 'Tất cả', count: totalAll },
      { key: 'in_stock', label: 'Đang bán', count: totalInStock },
      { key: 'on_sale', label: 'Ưu đãi', count: totalOnSale },
      { key: 'out_of_stock', label: 'Hết đợt', count: totalOutStock },
    ];
    statusEl.innerHTML = statusItems.map(it => {
      const active = currentStatusFilter === it.key;
      const cls = active
        ? 'bg-brand-600 text-white border-brand-600 font-bold'
        : 'bg-slate-50 hover:bg-brand-50 text-slate-700 border-slate-300 font-semibold';
      return `<button type="button" onclick="setCatalogStatusFilter('${it.key}')" class="px-2 py-1.5 rounded border text-[11px] transition flex items-center justify-between gap-1 ${cls}"><span class="truncate">${it.label}</span><span class="text-[10px] ${active ? 'text-brand-100' : 'text-slate-400'}">${it.count}</span></button>`;
    }).join('');
  }

  const forCatCounts = baseBySearchWishlist.filter(p =>
    _matchStatus(p, currentStatusFilter) && _matchesGrowingDaysFilter(p, currentGrowingDaysFilter) && _matchesPriceFilter(p, currentPriceFilter)
  );

  if (catEl) {
    const realCats = (Array.isArray(CATEGORIES) ? CATEGORIES : []).filter(c => String(c.maDanhMuc) !== 'all');
    const isAllCat = selectedCategories.length === 0;
    const allCls = isAllCat
      ? 'bg-brand-50 text-brand-800 border-brand-300 font-bold'
      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 font-medium';
    catEl.innerHTML =
      `<button type="button" onclick="toggleCatalogCategoryFilter('all')" class="w-full px-2.5 py-1.5 rounded border text-[11.5px] transition flex items-center justify-between gap-2 text-left ${allCls}"><span class="truncate">Tất cả danh mục</span><span class="px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${isAllCat ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}">${forCatCounts.length}</span></button>` +
      realCats.map(cat => {
        const idStr = String(cat.maDanhMuc);
        const cnt = forCatCounts.filter(p => String(p.maDanhMuc) === idStr).length;
        const active = selectedCategories.includes(idStr);
        const cls = active
          ? 'bg-brand-50 text-brand-800 border-brand-300 font-bold'
          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 font-medium';
        return `<button type="button" onclick="toggleCatalogCategoryFilter('${escGuideHtml(idStr)}')" class="w-full px-2.5 py-1.5 rounded border text-[11.5px] transition flex items-center justify-between gap-2 text-left ${cls}"><span class="truncate">${escGuideHtml(cat.tenDanhMuc)}</span><span class="px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${active ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}">${cnt}</span></button>`;
      }).join('');
  }

  const forDaysCounts = baseBySearchWishlist.filter(p =>
    _matchStatus(p, currentStatusFilter) && _matchCat(p) && _matchesPriceFilter(p, currentPriceFilter)
  );
  if (daysEl) {
    const dayItems = [
      { key: '0-30', label: '0 – 30 ngày', count: forDaysCounts.filter(p => _matchesGrowingDaysFilter(p, '0-30')).length },
      { key: '0-60', label: '0 – 60 ngày', count: forDaysCounts.filter(p => _matchesGrowingDaysFilter(p, '0-60')).length },
      { key: '61-180', label: '61 – 180 ngày', count: forDaysCounts.filter(p => _matchesGrowingDaysFilter(p, '61-180')).length },
      { key: 'perennial', label: 'Cây lâu năm', count: forDaysCounts.filter(p => _matchesGrowingDaysFilter(p, 'perennial')).length },
    ];
    daysEl.innerHTML = dayItems.map(it => {
      const active = currentGrowingDaysFilter === it.key;
      const cls = active
        ? 'bg-brand-600 text-white border-brand-600 font-bold'
        : 'bg-slate-50 hover:bg-brand-50 text-slate-700 border-slate-300 font-semibold';
      return `<button type="button" onclick="toggleCatalogGrowingDaysFilter('${it.key}')" class="px-2 py-1.5 rounded border text-[11px] transition flex items-center justify-between gap-1 ${cls}"><span class="truncate">${it.label}</span><span class="text-[10px] ${active ? 'text-brand-100' : 'text-slate-400'}">${it.count}</span></button>`;
    }).join('');
  }

  const forPriceCounts = baseBySearchWishlist.filter(p =>
    _matchStatus(p, currentStatusFilter) && _matchCat(p) && _matchesGrowingDaysFilter(p, currentGrowingDaysFilter)
  );
  if (priceEl) {
    const priceItems = [
      { key: '0-50', label: '0 – 50.000đ', count: forPriceCounts.filter(p => _matchesPriceFilter(p, '0-50')).length },
      { key: '50-100', label: '50.000đ – 100.000đ', count: forPriceCounts.filter(p => _matchesPriceFilter(p, '50-100')).length },
      { key: '100-1000', label: '100.000đ – 1.000.000đ', count: forPriceCounts.filter(p => _matchesPriceFilter(p, '100-1000')).length },
    ];
    priceEl.innerHTML = priceItems.map(it => {
      const active = currentPriceFilter === it.key;
      const cls = active
        ? 'bg-brand-600 text-white border-brand-600 font-bold'
        : 'bg-slate-50 hover:bg-brand-50 text-slate-700 border-slate-300 font-semibold';
      return `<button type="button" onclick="toggleCatalogPriceFilter('${it.key}')" class="w-full px-2.5 py-1.5 rounded border text-[11.5px] transition flex items-center justify-between gap-2 text-left ${cls}"><span class="truncate">${it.label}</span><span class="px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${active ? 'bg-white/20 text-white' : 'bg-white text-slate-500 border border-slate-200'}">${it.count}</span></button>`;
    }).join('');
  }

  const activeCount = (currentStatusFilter !== 'all' ? 1 : 0)
    + selectedCategories.length
    + (currentGrowingDaysFilter !== 'all' ? 1 : 0)
    + (currentPriceFilter !== 'all' ? 1 : 0)
    + (currentSearchTerm ? 1 : 0)
    + (isWishlistFilterActive ? 1 : 0);
  if (resetBtn) resetBtn.classList.toggle('hidden', activeCount === 0);
  if (mobileBadgeEl) {
    mobileBadgeEl.textContent = String(activeCount);
    mobileBadgeEl.classList.toggle('hidden', activeCount === 0);
  }

  if (chipsEl) {
    const chips = [];
    const statusLabels = { in_stock: 'Đang bán', on_sale: 'Đang ưu đãi', out_of_stock: 'Tạm hết đợt' };
    if (statusLabels[currentStatusFilter]) {
      chips.push(`<button type="button" onclick="setCatalogStatusFilter('all')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-brand-50 text-brand-800 border border-brand-300 text-[11px] font-bold hover:bg-brand-100 transition">${statusLabels[currentStatusFilter]} <i class="fa-solid fa-xmark text-[10px]"></i></button>`);
    }
    selectedCategories.forEach(cid => {
      const catObj = CATEGORIES.find(c => String(c.maDanhMuc) === String(cid));
      const cname = catObj ? catObj.tenDanhMuc : `Danh mục #${cid}`;
      chips.push(`<button type="button" onclick="toggleCatalogCategoryFilter('${cid}')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-brand-50 text-brand-800 border border-brand-300 text-[11px] font-bold hover:bg-brand-100 transition">${escGuideHtml(cname)} <i class="fa-solid fa-xmark text-[10px]"></i></button>`);
    });
    const daysLabels = { '0-30': '0 – 30 ngày', '0-60': '0 – 60 ngày', '61-180': '61 – 180 ngày', perennial: 'Cây lâu năm' };
    if (daysLabels[currentGrowingDaysFilter]) {
      chips.push(`<button type="button" onclick="setCatalogGrowingDaysFilter('all')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-300 text-[11px] font-bold hover:bg-sky-100 transition">${daysLabels[currentGrowingDaysFilter]} <i class="fa-solid fa-xmark text-[10px]"></i></button>`);
    }
    const priceLabels = { '0-50': '0 – 50.000đ', '50-100': '50.000đ – 100.000đ', '100-1000': '100.000đ – 1.000.000đ' };
    if (priceLabels[currentPriceFilter]) {
      chips.push(`<button type="button" onclick="setCatalogPriceFilter('all')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300 text-[11px] font-bold hover:bg-amber-100 transition">${priceLabels[currentPriceFilter]} <i class="fa-solid fa-xmark text-[10px]"></i></button>`);
    }
    if (chips.length > 0) {
      chips.push(`<button type="button" onclick="resetFilters()" class="text-[11px] font-bold text-rose-600 hover:underline ml-1">Xóa tất cả</button>`);
    }
    chipsEl.innerHTML = chips.join('');
  }

  if (summaryEl && filteredCount !== null) {
    summaryEl.innerHTML = `Hiển thị <strong class="text-brand-700">${filteredCount}</strong> / ${PRODUCTS.length} cây giống`;
  }
}

function renderProducts() {
  const container = document.getElementById('productsGrid');
  const emptyState = document.getElementById('emptyState');

  if (currentCategory !== 'all' && selectedCategories.length === 0) {
    selectedCategories = [String(currentCategory)];
  }

  let filtered = PRODUCTS.filter(p => {
    const stock = _getProductAvailStock(p);
    const matchesWishlist = !isWishlistFilterActive || wishlist.some(id => String(id) === String(p.maGiongCay));
    const isOnSale = stock > 0 && Number(p.donGia || 0) > 0 && Number(p.giaGoc || 0) > Number(p.donGia || 0);
    const matchesStatus = currentStatusFilter === 'all'
      || (currentStatusFilter === 'in_stock' && stock > 0)
      || (currentStatusFilter === 'on_sale' && isOnSale)
      || (currentStatusFilter === 'out_of_stock' && stock <= 0);
    const matchesCategory = selectedCategories.length === 0 || selectedCategories.includes(String(p.maDanhMuc));
    const matchesDays = _matchesGrowingDaysFilter(p, currentGrowingDaysFilter);
    const matchesPrice = _matchesPriceFilter(p, currentPriceFilter);
    const matchesSearch = currentSearchTerm === '' ||
      p.tenGiongCay.toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      String(p.maGiongCay).includes(currentSearchTerm.replace(/\D/g, '') || '__none__') ||
      (p.moTa || '').toLowerCase().includes(currentSearchTerm.toLowerCase()) ||
      (p.tenDanhMuc || '').toLowerCase().includes(currentSearchTerm.toLowerCase());
    return matchesWishlist && matchesStatus && matchesCategory && matchesDays && matchesPrice && matchesSearch;
  });

  if (currentSort === 'price-asc') {
    filtered.sort((a, b) => a.donGia - b.donGia);
  } else if (currentSort === 'price-desc') {
    filtered.sort((a, b) => b.donGia - a.donGia);
  } else if (currentSort === 'name') {
    filtered.sort((a, b) => a.tenGiongCay.localeCompare(b.tenGiongCay));
  } else {
    const _rank = (p) => {
      const st = _getProductAvailStock(p);
      if (st > 0 && Number(p.donGia || 0) > 0 && Number(p.giaGoc || 0) > Number(p.donGia || 0)) return 0;
      if (st > 0) return 1;
      return 2;
    };
    filtered.sort((a, b) => _rank(a) - _rank(b));
  }

  renderCatalogSidebarFilters(filtered.length);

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
      <div class="seedling-card bg-white rounded-md overflow-hidden shadow-md flex flex-col group relative">

        <div class="relative overflow-hidden aspect-square bg-slate-100">
          ${!isOutOfBatch && discountPercent > 0 ? `<span class="absolute top-0 right-0 z-10 bg-rose-500 text-white font-extrabold text-[11px] px-2 py-0.5 rounded-bl-md shadow-xs">-${discountPercent}%</span>` : ''}
          <img
            onclick="openQuickView(${product.maGiongCay})"
            src="${product.hinhAnh}"
            alt="${escGuideHtml(product.tenGiongCay)}"
            class="seedling-card-img w-full h-full object-cover cursor-pointer"
            loading="lazy"
            onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';"
          >
        </div>

        <div class="p-3 flex-1 flex flex-col justify-between gap-2">
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-1.5">
              <span class="inline-block px-2 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200/70 text-[10.5px] font-bold uppercase tracking-wide truncate">
                ${escGuideHtml(product.tenDanhMuc)}
              </span>
              <button
                type="button"
                onclick="event.stopPropagation(); toggleWishlist(${product.maGiongCay});"
                class="p-0.5 leading-none bg-transparent border-0 ${isWished ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'} transition shrink-0"
                title="${isWished ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}"
              >
                <i class="${isWished ? 'fa-solid fa-heart text-[15px]' : 'fa-regular fa-heart text-[15px]'}"></i>
              </button>
            </div>

            <h3
              onclick="openQuickView(${product.maGiongCay})"
              class="font-heading font-extrabold text-slate-900 text-[15px] group-hover:text-brand-700 transition cursor-pointer line-clamp-1 leading-snug"
              title="${escGuideHtml(product.tenGiongCay)}"
            >
              ${escGuideHtml(product.tenGiongCay)}
            </h3>

            <div class="flex items-center justify-between gap-1 text-[11.5px]">
              <div onclick="openQuickView(${product.maGiongCay}, true)" class="flex items-center gap-1 cursor-pointer group/rate min-w-0 truncate" title="Xem chi tiết đánh giá khách hàng">
                ${displayCount > 0 ? `
                  <span class="text-amber-400">★</span>
                  <span class="font-bold text-slate-800 group-hover/rate:text-brand-700">${displayAvg.toFixed(1)}</span>
                  <span class="text-slate-400">(${displayCount})</span>
                ` : `
                  <span class="text-slate-400">Chưa đánh giá</span>
                `}
              </div>
              <span class="font-medium whitespace-nowrap shrink-0">
                ${isOutOfBatch
                  ? `<span class="text-amber-700 font-semibold">Hết đợt</span>`
                  : `<span class="text-slate-500">Còn <strong class="text-brand-700">${availStock}</strong></span>`
                }
              </span>
            </div>
          </div>

          <div class="pt-2 border-t border-slate-100 flex items-center justify-between gap-1 sm:gap-1.5">
            <div class="min-w-0">
              <div class="font-heading font-extrabold text-brand-700 text-[13.5px] sm:text-[16px] leading-none whitespace-nowrap">
                ${product.donGia > 0 ? formatVND(product.donGia) : 'Liên hệ'}
              </div>
            </div>

            ${isOutOfBatch ? `
              <button
                type="button"
                onclick="openQuickView(${product.maGiongCay})"
                class="h-7 sm:h-8 px-2 sm:px-2.5 rounded bg-slate-100 hover:bg-brand-50 text-slate-700 hover:text-brand-700 border border-slate-200 hover:border-brand-300 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition"
                title="Xem thông số & cẩm nang giống cây"
              >
                <i class="fa-regular fa-eye text-[11px]"></i> Xem
              </button>
            ` : `
              <button
                onclick="addToCart(${product.maGiongCay})"
                class="h-7 sm:h-8 px-2 sm:px-2.5 rounded bg-gradient-to-r from-brand-600 to-brand-600 hover:from-brand-700 hover:to-brand-700 text-white text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 shadow-xs hover:scale-[1.03] active:scale-95 transition whitespace-nowrap shrink-0"
                title="Thêm vào giỏ hàng"
              >
                <i class="fa-solid fa-cart-plus text-[11px]"></i>
                <span class="sm:hidden">Giỏ</span>
                <span class="hidden sm:inline">Thêm giỏ</span>
              </button>
            `}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

let _flashSaleCountdownInterval = null;
let _flashSaleExpiredReloaded = false;

function renderFlashSale() {
  const section = document.getElementById('flashSaleSection');
  if (!section) return;

  const camp = FLASH_SALE_CAMPAIGN;
  const titleEl = document.getElementById('flashSaleTitle');
  const descEl = document.getElementById('flashSaleDesc');

  if (camp && camp.tenChuongTrinh && titleEl) titleEl.innerText = camp.tenChuongTrinh;
  if (camp && descEl) {
    descEl.innerText = camp.moTa || 'Ưu đãi mùa giống áp dụng trực tiếp trên giá bán cho các đợt bầu ươm F1 tuyển chọn';
  }

  let hasActiveDeals = false;
  if (camp) {
    hasActiveDeals = Boolean(camp.dangHoatDong && Array.isArray(camp.danhSachSanPham) && camp.danhSachSanPham.length > 0);
  } else {
    hasActiveDeals = PRODUCTS.some(p => p.dangUuDai);
  }

  if (!hasActiveDeals) {
    section.classList.add('hidden');
    return;
  }

  section.classList.remove('hidden');
  startCountdownTimer();
}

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
    `gc-${p.maGiongCay}`.includes(cleanTerm) ||
    String(p.maGiongCay).includes(cleanTerm) ||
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
        <div onclick="openQuickView(${p.maGiongCay}); document.getElementById('searchLiveResults')?.classList.add('hidden');" class="p-2.5 hover:bg-brand-50/60 cursor-pointer flex items-center gap-3 transition">
          <img src="${p.hinhAnh}" alt="${p.tenGiongCay}" class="w-10 h-10 rounded object-cover border border-brand-100 shrink-0">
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
  currentGrowingDaysFilter = 'all';
  currentPriceFilter = 'all';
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
            <img src="${escGuideHtml(url)}" alt="Ảnh đánh giá" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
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
      <div class="relative rounded overflow-hidden border border-brand-200 bg-white h-20 group">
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
  if (quota.soLuotDaMua <= 0) {
    showToast('Bạn chỉ có thể đánh giá sau khi đơn hàng giao thành công và bạn đã bấm "Xác nhận đã nhận hàng"!', 'warning');
    return;
  }
  if (quota.soLuotConLai <= 0) {
    showToast(`Mỗi lượt mua chỉ được đánh giá 1 lần! Bạn đã đánh giá đủ ${quota.soLuotDaDanhGia}/${quota.soLuotDaMua} lượt mua cho giống cây này.`, 'warning');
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
      : 'px-3 py-1.5 rounded text-xs font-semibold bg-white hover:bg-brand-50 text-slate-700 border border-slate-200 hover:border-brand-300 transition flex items-center gap-1.5';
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
        <button type="button" onclick="setQuickViewReviewFilter('all')" class="px-3 py-1.5 rounded bg-white hover:bg-brand-50 text-brand-700 border border-brand-200 font-bold text-[11px] transition">
          Xem tất cả đánh giá
        </button>
      </div>
    `;
  }

  return filtered.map(r => `
    <div class="p-4 rounded-md bg-brand-50/75 border border-brand-200 space-y-2">
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-full bg-brand-100 text-brand-700 font-bold text-xs flex items-center justify-center shrink-0">
            ${(r.hoTen || 'K').charAt(0).toUpperCase()}
          </div>
          <div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-bold text-xs text-slate-900">${escGuideHtml(r.hoTen)}</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-white text-brand-700 border border-brand-200">✓ Đã mua hàng</span>
            </div>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="flex items-center gap-0.5 text-[10px]">${renderStarsHtml(r.soSao, 'text-[10px]')}</span>
              <span class="text-[10px] text-slate-500">• ${escGuideHtml(r.ngayDanhGia || '')}</span>
            </div>
          </div>
        </div>
        <span class="text-xs font-extrabold text-amber-600 shrink-0">${r.soSao}.0 ★</span>
      </div>
      <p class="text-xs text-slate-700 leading-relaxed pl-10">"${escGuideHtml(r.noiDung)}"</p>
      ${renderReviewMediaHtml(r.hinhAnhVideo, 'pl-10')}
      ${r.phanHoi ? `
        <div class="ml-10 p-2.5 rounded bg-white border border-sky-200 text-xs text-sky-900">
          <p class="font-bold text-[11px] text-sky-700 flex items-center gap-1">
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
  const isWished = wishlist.some(id => String(id) === String(item.maGiongCay));

  return `
    <div onclick="openQuickView(${item.maGiongCay})" class="seedling-card bg-white rounded-md overflow-hidden shadow-[0_2px_12px_-3px_rgba(15,23,42,0.12)] flex flex-col cursor-pointer group">
      <div class="relative aspect-square bg-slate-100 overflow-hidden">
        ${!outOfBatch && disc > 0 ? `<span class="absolute top-0 right-0 z-10 bg-rose-500 text-white font-extrabold text-[11px] px-2 py-0.5 rounded-bl-md shadow-xs">-${disc}%</span>` : ''}
        <img src="${item.hinhAnh}" alt="${escGuideHtml(item.tenGiongCay)}" class="seedling-card-img w-full h-full object-cover" loading="lazy" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
      </div>

      <div class="p-3 flex-1 flex flex-col justify-between gap-2">
        <div class="space-y-1">
          <div class="flex items-center justify-between gap-1.5">
            <span class="inline-block px-2 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200/70 text-[10.5px] font-bold uppercase tracking-wide truncate">${escGuideHtml(item.tenDanhMuc || 'Giống cây F1')}</span>
            <button
              type="button"
              onclick="event.stopPropagation(); toggleWishlist(${item.maGiongCay}); openQuickView(currentQuickViewProductId);"
              class="p-0.5 leading-none bg-transparent border-0 ${isWished ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'} transition shrink-0"
              title="${isWished ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}"
            >
              <i class="${isWished ? 'fa-solid fa-heart text-[15px]' : 'fa-regular fa-heart text-[15px]'}"></i>
            </button>
          </div>
          <h5 class="font-heading font-extrabold text-[15px] text-slate-900 group-hover:text-brand-700 transition line-clamp-1 leading-snug" title="${escGuideHtml(item.tenGiongCay)}">${escGuideHtml(item.tenGiongCay)}</h5>
          <div class="flex items-center justify-between gap-1 text-[11.5px] text-slate-500">
            <span class="flex items-center gap-1">
              ${itemCount > 0 ? `<span class="text-amber-400">★</span><span class="font-bold text-slate-800">${itemAvg.toFixed(1)}</span><span class="text-slate-400">(${itemCount})</span>` : `<span class="text-slate-400">Chưa đánh giá</span>`}
            </span>
            ${outOfBatch
              ? `<span class="text-amber-700 font-semibold whitespace-nowrap">Hết đợt</span>`
              : (itemSold > 0 ? `<span class="text-brand-700 font-semibold whitespace-nowrap">Đã bán ${itemSold}</span>` : `<span class="text-slate-500 whitespace-nowrap">Còn <strong class="text-brand-700">${itemStock}</strong></span>`)
            }
          </div>
        </div>

        <div class="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
          <div class="min-w-0">
            <div class="font-heading font-extrabold text-brand-700 text-[16px] leading-none whitespace-nowrap">${item.donGia > 0 ? formatVND(item.donGia) : 'Liên hệ'}</div>
          </div>
          <span class="text-xs font-bold text-brand-700 group-hover:translate-x-0.5 transition shrink-0">Xem</span>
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
  const canReview = reviewQuota.coTheDanhGia;
  const availStock = Number(product.soLuongTon ?? INVENTORY[product.maGiongCay] ?? 0);
  const isOutOfBatch = availStock <= 0;
  const isWished = wishlist.some(id => String(id) === String(product.maGiongCay));
  const discountPercent = product.giaGoc > product.donGia
    ? Math.round(((product.giaGoc - product.donGia) / product.giaGoc) * 100)
    : 0;
  const soldTotal = Number(product.soLuongDaBan || 0);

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

  const otherProducts = PRODUCTS.filter(p => Number(p.maGiongCay) !== Number(product.maGiongCay));
  const relatedProducts = otherProducts
    .filter(p => String(p.maDanhMuc) === String(product.maDanhMuc))
    .sort((a, b) => {
      const stockDiff = (Number(b.soLuongTon || 0) > 0 ? 1 : 0) - (Number(a.soLuongTon || 0) > 0 ? 1 : 0);
      if (stockDiff !== 0) return stockDiff;
      const soldDiff = Number(b.soLuongDaBan || 0) - Number(a.soLuongDaBan || 0);
      if (soldDiff !== 0) return soldDiff;
      return Number(b.soSaoTrungBinh || 0) - Number(a.soSaoTrungBinh || 0);
    })
    .slice(0, 5);

  const bestSellingProducts = otherProducts
    .filter(p => Number(p.soLuongDaBan || 0) > 0)
    .sort((a, b) => {
      const soldDiff = Number(b.soLuongDaBan || 0) - Number(a.soLuongDaBan || 0);
      if (soldDiff !== 0) return soldDiff;
      const revDiff = Number(b.soLuotDanhGia || 0) - Number(a.soLuotDanhGia || 0);
      if (revDiff !== 0) return revDiff;
      return Number(b.soSaoTrungBinh || 0) - Number(a.soSaoTrungBinh || 0);
    })
    .slice(0, 5);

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
      <div class="p-4 rounded-md bg-brand-50/70 border border-brand-200 space-y-2.5">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <h5 class="font-bold text-xs text-brand-950 flex items-center gap-1.5">
              <i class="fa-solid fa-pen-to-square text-brand-600"></i> Viết đánh giá của bạn
            </h5>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-white text-brand-800 border border-brand-200">
              Còn ${reviewQuota.soLuotConLai} lượt (đã dùng ${reviewQuota.soLuotDaDanhGia}/${reviewQuota.soLuotDaMua} lượt mua)
            </span>
          </div>
          <span id="quickStarRatingValue" class="text-xs font-extrabold text-amber-700">5 / 5 sao</span>
        </div>
        <div id="quickStarRatingSelect" class="flex items-center gap-1.5">
          ${[1, 2, 3, 4, 5].map(s => `
            <button type="button" data-star="${s}" onclick="setQuickReviewRating(${s})" class="text-xl text-amber-400 hover:scale-110 transition">★</button>
          `).join('')}
        </div>
        <textarea id="quickReviewComment" rows="2" placeholder="Chia sẻ cảm nhận thực tế về cây giống, bầu ươm, tỷ lệ sống..." class="w-full px-3 py-2 rounded border border-brand-200 bg-white text-xs focus:ring-2 focus:ring-brand-500 focus:outline-none"></textarea>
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
  } else if (reviewQuota.soLuotDaMua > 0) {
    writeReviewBoxHtml = `
      <div class="p-3.5 rounded-md bg-brand-50/70 border border-brand-200 text-xs text-brand-900 flex items-center gap-2.5">
        
        <span>Bạn đã đánh giá đủ <strong>${reviewQuota.soLuotDaDanhGia}/${reviewQuota.soLuotDaMua} lượt mua</strong> cho giống cây này. Mỗi lượt mua mới sau khi xác nhận nhận hàng sẽ mở thêm 1 lượt đánh giá.</span>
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

  const specRows = [
    product.nhietDoPhuHop ? ['Nhiệt độ lý tưởng', product.nhietDoPhuHop] : null,
    (product.muaVuTrong || product.thoiGianSinhTruong) ? [
      'Mùa vụ & Thu hoạch',
      [product.muaVuTrong || '', product.thoiGianSinhTruong ? `~${product.thoiGianSinhTruong} ngày` : ''].filter(Boolean).join(' • ')
    ] : null,
    product.anhSang ? ['Ánh sáng', product.anhSang] : null,
    product.nhuCauNuoc ? ['Nhu cầu tưới nước', product.nhuCauNuoc] : null,
    product.loaiDatPhuHop ? ['Loại đất phù hợp', product.loaiDatPhuHop] : null
  ].filter(Boolean);

  const content = document.getElementById('quickViewContent');
  content.innerHTML = `
    <div class="bg-white rounded-lg border border-brand-100 shadow-sm overflow-hidden">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 p-3.5 sm:p-5 items-start">
        <div class="lg:col-span-5 min-w-0 space-y-2.5">
          <div class="relative bg-slate-100 rounded-md aspect-[4/3] overflow-hidden border border-brand-100 shadow-xs">
            <img src="${product.hinhAnh}" alt="${escGuideHtml(product.tenGiongCay)}" class="w-full h-full object-cover block" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
            <div class="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
              <span class="bg-brand-600 text-white font-bold text-[10.5px] px-2.5 py-0.5 rounded uppercase tracking-wider shadow-sm">
                ${escGuideHtml(product.tenDanhMuc)}
              </span>
              ${!isOutOfBatch && discountPercent > 0 ? `
                <span class="bg-rose-500 text-white font-bold text-[10.5px] px-2 py-0.5 rounded shadow-sm">-${discountPercent}%</span>
              ` : ''}
            </div>
            <button type="button" onclick="toggleWishlist(${product.maGiongCay}); openQuickView(${product.maGiongCay});" class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 hover:bg-white shadow-md flex items-center justify-center transition" title="Lưu vào yêu thích">
              <i class="${isWished ? 'fa-solid fa-heart text-rose-500 text-xs' : 'fa-regular fa-heart text-slate-500 hover:text-rose-500 text-xs'}"></i>
            </button>
          </div>

          <div class="grid grid-cols-3 gap-1.5 text-center">
            <div class="px-2 py-1.5 rounded bg-brand-50/70 border border-brand-100">
              <p class="text-[10.5px] font-bold text-slate-800 leading-tight">Chuẩn F1 100%</p>
            </div>
            <div class="px-2 py-1.5 rounded bg-brand-50/70 border border-brand-100">
              <p class="text-[10.5px] font-bold text-slate-800 leading-tight">Tươi khỏe xuất vườn</p>
            </div>
            <div class="px-2 py-1.5 rounded bg-brand-50/70 border border-brand-100">
              <p class="text-[10.5px] font-bold text-slate-800 leading-tight">Tặng cẩm nang</p>
            </div>
          </div>
        </div>

        <div class="lg:col-span-7 min-w-0 space-y-3">
          <div class="space-y-1.5">
            <div class="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs">
              <div onclick="document.getElementById('quickViewReviewsSection')?.scrollIntoView({ behavior: 'smooth' })" class="flex items-center gap-1 cursor-pointer hover:opacity-80 transition">
                <span class="flex items-center gap-0.5">${renderStarsHtml(revStats.avg, 'text-xs')}</span>
                ${revStats.count > 0
                  ? `<span class="font-extrabold text-slate-900">${revStats.avg.toFixed(1)}</span><span class="text-slate-500">(${revStats.count} đánh giá)</span>`
                  : `<span class="text-slate-400 font-medium">Chưa có đánh giá</span>`
                }
              </div>
              <span class="text-slate-300">|</span>
              <span class="text-slate-600 font-semibold">Đã bán: <strong class="text-slate-900">${soldTotal}</strong></span>
              ${product.xuatXu ? `<span class="text-slate-300">|</span><span class="text-slate-600">${escGuideHtml(product.xuatXu)}</span>` : ''}
            </div>

            <h1 class="font-heading font-extrabold text-xl sm:text-2xl text-slate-900 leading-tight">${escGuideHtml(product.tenGiongCay)}</h1>

            ${product.moTa ? `<p class="text-xs text-slate-600 leading-relaxed line-clamp-2">${escGuideHtml(product.moTa)}</p>` : ''}
          </div>

          <div class="flex items-center justify-between gap-2 flex-wrap px-3 py-2.5 rounded-md bg-gradient-to-r from-brand-50/90 to-brand-50/50 border border-brand-200/80">
            <div class="flex items-baseline gap-2 flex-wrap">
              <span class="font-heading font-extrabold text-2xl text-brand-700 leading-none">${formatVND(product.donGia)}</span>
              ${product.giaGoc > product.donGia ? `<span class="text-xs text-slate-400 line-through">${formatVND(product.giaGoc)}</span>` : ''}
            </div>
            <div class="flex items-center gap-2 flex-wrap text-[11px]">
              ${isOutOfBatch
                ? `<span class="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold border border-rose-200">Tạm hết đợt</span>`
                : `<span class="px-2 py-0.5 rounded bg-brand-100 text-brand-800 font-bold border border-brand-200">Còn ${availStock} bầu</span>`
              }
              <span class="px-2 py-0.5 rounded bg-white text-brand-800 font-semibold border border-brand-200">${escGuideHtml(product.donVi)}</span>
            </div>
          </div>

          <div>
            ${isOutOfBatch ? `
              <div class="px-3 py-2.5 rounded-md bg-rose-50 border border-rose-200 text-rose-900 text-xs">
                <strong class="text-rose-800">Tạm ngưng bán:</strong> Giống cây này đang chờ đợt thu hoạch mới từ nông trại.
              </div>
            ` : `
              <div class="flex flex-wrap items-center gap-2">
                <div class="flex items-center border border-slate-200 rounded bg-slate-50 p-0.5">
                  <button type="button" onclick="changeModalQty(-1)" class="w-8 h-8 rounded flex items-center justify-center text-slate-700 hover:bg-slate-200 font-bold">-</button>
                  <input id="modalQtyInput" type="number" value="1" min="1" max="${availStock}" class="w-11 text-center text-xs font-bold bg-transparent focus:outline-none">
                  <button type="button" onclick="changeModalQty(1)" class="w-8 h-8 rounded flex items-center justify-center text-slate-700 hover:bg-slate-200 font-bold">+</button>
                </div>

                <button
                  type="button"
                  onclick="addFromModal(${product.maGiongCay})"
                  class="flex-1 min-w-[120px] sm:min-w-[145px] h-9 px-3 bg-brand-50 hover:bg-brand-100 text-brand-800 border border-brand-300 font-bold text-xs rounded transition flex items-center justify-center gap-1.5"
                >
                  <i class="fa-solid fa-cart-plus"></i> Thêm Vào Giỏ
                </button>

                <button
                  type="button"
                  onclick="buyNowFromModal(${product.maGiongCay})"
                  class="flex-1 min-w-[115px] sm:min-w-[145px] h-9 px-3 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded shadow-sm transition flex items-center justify-center gap-1.5"
                >
                  Mua Ngay
                </button>
              </div>
            `}
          </div>

          ${specRows.length > 0 ? `
            <div class="rounded-md border border-slate-200 overflow-hidden">
              <div class="bg-brand-700 text-white px-3 py-1.5 text-[11px]">
                <span class="font-bold uppercase tracking-wider">Thông số sinh trưởng</span>
              </div>
              <div class="overflow-x-auto max-w-full">
                <table class="w-full text-[11.5px] border-collapse">
                  <tbody>
                    ${specRows.map(([label, val], idx) => `
                      <tr class="${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'} border-t border-slate-200">
                        <td class="px-2.5 py-1.5 font-bold text-slate-600 w-28 sm:w-36 border-r border-slate-200 break-words align-top">${label}</td>
                        <td class="px-2.5 py-1.5 text-slate-800 leading-snug break-words">${escGuideHtml(val)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}

          <div class="bg-gradient-to-r from-brand-700 to-brand-600 px-3 py-1.5 rounded text-[11px] text-white flex items-center gap-2 shadow-2xs">
            <span class="bg-white text-rose-600 text-[9.5px] font-extrabold px-1.5 py-0.5 rounded shrink-0 uppercase">Quà tặng</span>
            <span class="sm:truncate leading-snug" title="Mua ngay để nhận cẩm nang gieo trồng chuyên sâu (mở xem tại Lịch sử đơn hàng sau khi xác nhận đã nhận hàng)">Tặng kèm <strong>cẩm nang gieo trồng chuyên sâu</strong> (mở tại Lịch sử đơn sau khi nhận hàng).</span>
          </div>
        </div>
      </div>
    </div>

    <div id="quickViewReviewsSection" class="bg-white rounded-lg border border-brand-100 shadow-sm p-4 sm:p-5 space-y-4">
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
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          ${relatedProducts.map(item => _renderRecommendedSeedlingCard(item)).join('')}
        </div>
      </div>
    ` : ''}

    ${bestSellingProducts.length > 0 ? `
      <div class="space-y-3 pb-4">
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
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          ${bestSellingProducts.map(item => _renderRecommendedSeedlingCard(item)).join('')}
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
        : 'px-3.5 py-1.5 rounded text-xs font-semibold bg-slate-50 hover:bg-brand-50 text-slate-700 border border-slate-200 hover:border-brand-300 transition flex items-center gap-1.5';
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
        ${currentHomeReviewFilter !== 'all' ? `<button type="button" onclick="setHomeReviewFilter('all')" class="px-3.5 py-1.5 rounded bg-white hover:bg-brand-50 text-brand-700 border border-brand-200 font-bold text-xs transition">Xem tất cả đánh giá</button>` : ''}
      </div>
    `;
    if (toggleWrap) toggleWrap.classList.add('hidden');
    return;
  }

  const visibleReviews = showAllHomeReviews ? list : list.slice(0, 3);

  container.innerHTML = visibleReviews.map(r => `
    <div class="p-4 rounded-md bg-brand-50/75 border border-brand-200 hover:border-brand-300 transition flex flex-col justify-between space-y-3">
      <div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="text-amber-400 text-xs">${'★'.repeat(r.soSao)}</span>
          <span class="text-[10px] text-slate-500">${escGuideHtml(r.ngayDanhGia || '')}</span>
        </div>
        <p class="text-[11px] font-bold text-brand-700 mb-1">Sản phẩm: ${escGuideHtml(r.tenGiongCay || '')}</p>
        <p class="text-slate-700 text-xs sm:text-[13px] italic leading-relaxed">
          "${escGuideHtml(r.noiDung || '')}"
        </p>
        ${renderReviewMediaHtml(r.hinhAnhVideo, 'mt-2')}
      </div>

      ${r.phanHoi ? `
        <div class="p-3 rounded-md bg-white border border-sky-200 text-xs text-sky-900">
          <p class="font-bold flex items-center gap-1 text-[11px] text-sky-700">
            ${escGuideHtml(r.nguoiPhanHoi || 'Nhân viên bán hàng')}:
          </p>
          <p class="mt-0.5">${escGuideHtml(r.phanHoi)}</p>
        </div>
      ` : ''}

      <div class="pt-3 border-t border-brand-200/70 flex items-center gap-3">
        <div class="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-xs">
          ${escGuideHtml((r.hoTen || 'K').charAt(0).toUpperCase())}
        </div>
        <div>
          <h5 class="font-bold text-xs text-slate-900">${escGuideHtml(r.hoTen || 'Khách hàng')}</h5>
          <p class="text-[10px] text-slate-500">Khách hàng đã mua hàng</p>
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
        : `<button type="button" onclick="toggleHomeReviewsExpand()" class="px-4 py-2 rounded bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 text-xs font-bold transition inline-flex items-center gap-1.5">Xem thêm đánh giá (còn ${remaining} đánh giá)</button>`;
    } else {
      toggleWrap.classList.add('hidden');
      toggleWrap.innerHTML = '';
    }
  }
}

const HERO_NURSERY_CAPTIONS = [
  {
    badge: 'Vườn Ươm Chuẩn F1',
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

