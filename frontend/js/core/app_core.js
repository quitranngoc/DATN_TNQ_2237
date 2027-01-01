let PRODUCTS = [];

let cart = [];
let wishlist = [];
let isWishlistFilterActive = false;
let currentCategory = 'all';
let selectedCategories = []; // Cho phép chọn nhiều danh mục cùng lúc ở sidebar
let currentStatusFilter = 'all'; // 'all' | 'in_stock' | 'on_sale' | 'out_of_stock'
let currentGrowingDaysFilter = 'all'; // 'all' | '0-30' | '0-60' | '61-180' | 'perennial'
let currentPriceFilter = 'all'; // 'all' | '0-50' | '50-100' | '100-1000'
let catalogCategorySearchTerm = '';
let currentSearchTerm = '';
let currentSort = 'featured';
let appliedCoupon = null;
let currentUser = null; // null = Khách Vãng Lai (Guest)
let currentActiveRole = 'guest'; // admin, customer, sales, guide, guest
let selectedRating = 5;

let USERS = [];
let CATEGORIES = [
  { maDanhMuc: "all", tenDanhMuc: "Tất cả giống cây" }
];
let ARTICLES = [];
let GUIDES = [];
let REVIEWS = [];
let INVENTORY = {};
let COUPONS = {};
let ORDERS = [];
let FLASH_SALE_CAMPAIGN = null;

function isOnlinePaymentMethod(paymentMethod) {
  const pm = String(paymentMethod || 'COD').trim().toUpperCase();
  return ['CHUYENKHOAN', 'BANK_QR', 'VIETQR', 'MOMO', 'VNPAY'].includes(pm);
}

function isOrderCodPaid(order) {
  if (!order || isOnlinePaymentMethod(order.phuongThucThanhToan)) return false;
  return Boolean(order.daThuTienCod) || String(order.ghiChu || '').includes('[Đã nhận tiền COD');
}

function normalizeOrderStatus(status) {
  const s = String(status || '').trim();
  if (!s || ['ChoThanhToan', 'ChoXacNhan', 'DaXacNhan', 'Chờ thanh toán', 'Chờ xác nhận', 'Đã xác nhận', 'Chờ xử lý'].includes(s)) {
    return 'Chờ xử lý';
  }
  if (s === 'DangGiao' || s === 'Đang vận chuyển') return 'Đang vận chuyển';
  if (s === 'HoanThanh' || s === 'Hoàn thành' || s === 'Giao thành công') return 'Giao thành công';
  if (s === 'DaHuy' || s === 'Đã hủy' || s.toLowerCase().includes('hủy')) return 'Đã hủy';
  return s;
}

function isOrderPaymentConfirmed(order) {
  if (!order) return false;
  const st = normalizeOrderStatus(order.trangThai);
  if (st === 'Đã hủy') return false;
  if (typeof order.daXacNhanThanhToan === 'boolean') return order.daXacNhanThanhToan;
  const note = String(order.ghiChu || '');
  if (isOnlinePaymentMethod(order.phuongThucThanhToan)) {
    return st === 'Giao thành công' || note.includes('[Đã thanh toán VietQR');
  }
  return isOrderCodPaid(order) || st === 'Giao thành công';
}

function isOrderGuideUnlocked(order) {
  // Bắt buộc đơn hàng đã Giao thành công VÀ khách đã bấm 'Xác nhận đã nhận hàng' mới mở khóa cẩm nang
  return isOrderConfirmedReceived(order);
}

function getOrderGuideLockReason(order) {
  if (!order) return 'not_purchased';
  const st = normalizeOrderStatus(order.trangThai);
  if (st === 'Đã hủy') return 'cancelled';
  if (isOrderConfirmedReceived(order)) return 'unlocked';
  if (st === 'Giao thành công') return 'awaiting_confirm_received';
  if (isOnlinePaymentMethod(order.phuongThucThanhToan) && !isOrderPaymentConfirmed(order)) {
    return 'unpaid_qr';
  }
  return 'not_delivered';
}

function findUserPaidOrderForProduct(productId) {
  if (!currentUser) return null;
  return ORDERS.find(o =>
    String(o.maNguoiDung) === String(currentUser.maNguoiDung) &&
    isOrderGuideUnlocked(o) &&
    Array.isArray(o.chiTietDonHang) &&
    o.chiTietDonHang.some(i => String(i.maGiongCay) === String(productId))
  ) || null;
}

function findUserLatestOrderForProduct(productId) {
  if (!currentUser) return null;
  const paid = findUserPaidOrderForProduct(productId);
  if (paid) return paid;
  return ORDERS.find(o =>
    String(o.maNguoiDung) === String(currentUser.maNguoiDung) &&
    Array.isArray(o.chiTietDonHang) &&
    o.chiTietDonHang.some(i => String(i.maGiongCay) === String(productId))
  ) || null;
}

function isOrderConfirmedReceived(order) {
  if (!order) return false;
  if (order.trangThai !== 'Giao thành công') return false;
  return Boolean(order.khachDaXacNhanNhanHang) || String(order.ghiChu || '').includes('[Khách đã xác nhận nhận hàng]');
}

function getCurrentUserProductReviewQuota(productId) {
  if (!currentUser) {
    return { soLuotDaMua: 0, soLuotDaDanhGia: 0, soLuotConLai: 0, coTheDanhGia: false };
  }
  const soLuotDaMua = ORDERS.filter(o =>
    String(o.maNguoiDung) === String(currentUser.maNguoiDung) &&
    isOrderConfirmedReceived(o) &&
    Array.isArray(o.chiTietDonHang) &&
    o.chiTietDonHang.some(it => String(it.maGiongCay) === String(productId))
  ).length;
  const soLuotDaDanhGia = REVIEWS.filter(r =>
    String(r.maNguoiDung) === String(currentUser.maNguoiDung) &&
    String(r.maGiongCay) === String(productId)
  ).length;
  const soLuotConLai = Math.max(0, soLuotDaMua - soLuotDaDanhGia);
  return {
    soLuotDaMua,
    soLuotDaDanhGia,
    soLuotConLai,
    coTheDanhGia: soLuotConLai > 0
  };
}

function canCurrentUserReviewProduct(productId) {
  return getCurrentUserProductReviewQuota(productId).coTheDanhGia;
}

function hasCurrentUserReviewedProduct(productId) {
  if (!currentUser) return false;
  return REVIEWS.some(r =>
    String(r.maNguoiDung) === String(currentUser.maNguoiDung) &&
    String(r.maGiongCay) === String(productId)
  );
}

function getProductReviewStats(productId) {
  const list = REVIEWS.filter(r => String(r.maGiongCay) === String(productId));
  const count = list.length;
  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  if (count === 0) {
    return { avg: 0, count: 0, reviews: [], breakdown };
  }
  let sum = 0;
  list.forEach(r => {
    const star = Math.min(5, Math.max(1, Math.round(Number(r.soSao) || 5)));
    breakdown[star]++;
    sum += star;
  });
  const avg = Math.round((sum / count) * 10) / 10;
  return { avg, count, reviews: list, breakdown };
}

function renderStarsHtml(ratingVal, sizeClass = 'text-xs') {
  const val = Number(ratingVal) || 0;
  let html = '';
  for (let i = 1; i <= 5; i++) {
    if (val >= i) {
      html += `<i class="fa-solid fa-star text-amber-400 ${sizeClass}"></i>`;
    } else if (val >= i - 0.5) {
      html += `<i class="fa-solid fa-star-half-stroke text-amber-400 ${sizeClass}"></i>`;
    } else {
      html += `<i class="fa-regular fa-star text-slate-300 ${sizeClass}"></i>`;
    }
  }
  return html;
}

const API_BASE = (window.location.origin.includes(':8000') || window.location.origin.includes(':8001')) 
  ? window.location.origin 
  : 'http://127.0.0.1:8000';
let isApiConnected = false;

(function installJwtFetchInterceptor() {
  if (window.__hoanongJwtFetchInstalled) return;
  window.__hoanongJwtFetchInstalled = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
    if (urlStr && (urlStr.startsWith(`${API_BASE}/api/`) || urlStr.startsWith('/api/'))) {
      const token = (typeof getAuthToken === 'function') ? getAuthToken() : '';
      if (token) {
        const nextInit = { ...(init || {}) };
        const headers = new Headers(nextInit.headers || (input instanceof Request ? input.headers : undefined));
        if (!headers.has('Authorization')) {
          headers.set('Authorization', `Bearer ${token}`);
        }
        nextInit.headers = headers;
        return nativeFetch(input, nextInit);
      }
    }
    return nativeFetch(input, init);
  };
})();

function renderCategoryTabs() {
  if (typeof renderCatalogSidebarFilters === 'function') {
    renderCatalogSidebarFilters();
  }
}

async function checkApiConnection() {
  try {
    const res = await fetch(`${API_BASE}/api/health`, { method: 'GET' });
    if (res.ok) {
      isApiConnected = true;
      await Promise.all([
        loadAuthPublicConfig(),
        verifyAuthSessionWithServer()
      ]);
      await Promise.all([
        syncActorsDataFromApi(),
        loadProductsFromApi()
      ]);
      applyAppRouteFromUrl();
      initRealtimeSync();
    }
  } catch (err) {
    console.warn("Không kết nối được FastAPI Backend:", err);
    renderGoogleSignInButtons();
    applyAppRouteFromUrl();
  }
}

async function syncActorsDataFromApi() {
  try {
    const role = currentUser?.vaiTro || 'guest';
    const hasToken = (typeof getAuthToken === 'function') && Boolean(getAuthToken());
    const safeNull = Promise.resolve(null);

    const [catRes, artRes, guiRes, revRes, cpnRes, ordRes, usrRes, invRes, batRes, varRes] = await Promise.all([
      fetch(`${API_BASE}/api/plants/categories`),
      fetch(`${API_BASE}/api/guest/articles`),
      fetch(`${API_BASE}/api/guides`),
      fetch(`${API_BASE}/api/guest/reviews`),
      fetch(`${API_BASE}/api/sales/coupons`),
      hasToken ? fetch(`${API_BASE}/api/orders`) : safeNull,
      (hasToken && role === 'admin') ? fetch(`${API_BASE}/api/admin/users`) : safeNull,
      (hasToken && (role === 'sales' || role === 'admin')) ? fetch(`${API_BASE}/api/sales/inventory`) : safeNull,
      (hasToken && (role === 'guide' || role === 'admin')) ? fetch(`${API_BASE}/api/guides/batches`) : safeNull,
      (hasToken && (role === 'guide' || role === 'admin')) ? fetch(`${API_BASE}/api/guides/varieties`) : safeNull
    ]);

    if (catRes && catRes.ok) {
      const cats = await catRes.json();
      if (Array.isArray(cats) && cats.length > 0) {
        CATEGORIES = cats;
        renderCategoryTabs();
      }
    }
    if (artRes && artRes.ok) ARTICLES = await artRes.json();
    if (guiRes && guiRes.ok) GUIDES = await guiRes.json();
    if (revRes && revRes.ok) REVIEWS = await revRes.json();
    if (cpnRes && cpnRes.ok) {
      const cpnList = await cpnRes.json();
      if (Array.isArray(cpnList)) {
        COUPONS = {};
        cpnList.forEach(c => { COUPONS[c.maGiamGia] = c; });
      }
    }
    if (ordRes && ordRes.ok) ORDERS = await ordRes.json();
    else if (!hasToken) ORDERS = [];

    if (usrRes && usrRes.ok) USERS = await usrRes.json();
    if (invRes && invRes.ok) {
      const invList = await invRes.json();
      if (Array.isArray(invList)) {
        INVENTORY = {};
        invList.forEach(item => { INVENTORY[item.maGiongCay] = item.soLuongTon; });
      }
    }
    if (batRes && batRes.ok) BATCHES = await batRes.json();
    if (varRes && varRes.ok) VARIETIES = await varRes.json();

    renderArticles();
    renderDynamicReviews();
    renderCustomerOrders();
    if (typeof renderCustomerReviewOrders === 'function') renderCustomerReviewOrders();
    populateVarietyCategorySelects();
    renderGuidePlants();
    populateBatchProductSelects();
    renderCultivationBatches();
    if (typeof renderSalesOrders === 'function') renderSalesOrders();
    if (typeof renderSalesCoupons === 'function') renderSalesCoupons();
    if (typeof renderSalesReviews === 'function') renderSalesReviews();
    if (typeof renderAdminUsers === 'function') renderAdminUsers();
    if (typeof renderAdminCategories === 'function') renderAdminCategories();
    if (typeof renderAdminSepayPendingOrders === 'function') renderAdminSepayPendingOrders();

    // Chỉ đổ lại hồ sơ cá nhân nếu người dùng không đang gõ trong form hồ sơ
    const activeEl = document.activeElement;
    const isEditingProfile = Boolean(activeEl && activeEl.closest && activeEl.closest('#subTab_customer_profile'));
    if (!isEditingProfile) {
      loadCustomerProfile();
    }
  } catch (e) {
    console.warn("Could not sync actors data from API", e);
  }
}

async function loadProductsFromApi() {
  try {
    const [res, fsRes] = await Promise.all([
      fetch(`${API_BASE}/api/plants`),
      fetch(`${API_BASE}/api/plants/flash-sale`).catch(() => null)
    ]);
    if (fsRes && fsRes.ok) {
      FLASH_SALE_CAMPAIGN = await fsRes.json();
    }
    if (res.ok) {
      const apiProducts = await res.json();
      if (Array.isArray(apiProducts) && apiProducts.length > 0) {
        PRODUCTS = apiProducts;
        renderCategoryTabs();
        renderProducts();
        renderFlashSale();
        populateReviewProductSelect();
      }
    }
  } catch (e) {
    console.warn("Could not load from API, keeping local items", e);
  }
}

let _rtEventSource = null;
let _rtPendingTopics = new Set();
let _rtDebounceTimer = null;
let _rtSyncInFlight = false;
let _rtLastHiddenAt = 0;

function _isElementVisibleById(id) {
  const el = document.getElementById(id);
  return Boolean(el && !el.classList.contains('hidden') && el.offsetParent !== null);
}

function _scheduleRealtimeSync(topics) {
  (Array.isArray(topics) ? topics : ['all']).forEach(t => {
    if (t) _rtPendingTopics.add(String(t));
  });
  if (_rtDebounceTimer) clearTimeout(_rtDebounceTimer);
  _rtDebounceTimer = setTimeout(() => {
    _rtDebounceTimer = null;
    _flushRealtimeSync();
  }, 280);
}

async function _flushRealtimeSync() {
  if (!isApiConnected || _rtPendingTopics.size === 0) return;
  if (_rtSyncInFlight) {
    if (!_rtDebounceTimer) {
      _rtDebounceTimer = setTimeout(() => {
        _rtDebounceTimer = null;
        _flushRealtimeSync();
      }, 350);
    }
    return;
  }

  const topics = new Set(_rtPendingTopics);
  _rtPendingTopics.clear();
  _rtSyncInFlight = true;

  try {
    const has = (...keys) => topics.has('all') || keys.some(k => topics.has(k));
    const role = currentUser?.vaiTro || 'guest';
    const tasks = [];

    if (has('plants', 'categories', 'promotions', 'orders', 'reviews')) {
      tasks.push(loadProductsFromApi());
    }
    if (has('plants', 'guides', 'categories', 'articles', 'users', 'orders', 'inventory', 'promotions', 'reviews', 'analytics')) {
      tasks.push(syncActorsDataFromApi());
    }

    if (has('articles') && role === 'admin' && _isElementVisibleById('subTab_admin_articles') && typeof loadAdminRssAndArticles === 'function') {
      tasks.push(loadAdminRssAndArticles());
    }
    if (has('orders', 'users', 'plants', 'analytics') && role === 'admin' && _isElementVisibleById('subTab_admin_revenue') && typeof renderAdminRevenue === 'function') {
      tasks.push(renderAdminRevenue(false));
    }
    if (has('orders', 'plants', 'guides', 'analytics') && (role === 'guide' || role === 'admin') && _isElementVisibleById('subTab_guide_stats') && typeof loadGuideAnalytics === 'function') {
      tasks.push(loadGuideAnalytics(false));
    }
    if (has('promotions', 'plants') && (role === 'sales' || role === 'admin') && _isElementVisibleById('subTab_sales_flashsale') && typeof loadSalesFlashSale === 'function') {
      tasks.push(loadSalesFlashSale(false));
    }
    if (has('chat')) {
      if (typeof refreshChatUnreadBadges === 'function') tasks.push(refreshChatUnreadBadges());
      if (_isElementVisibleById('customerChatModal') && typeof loadCustomerChatMessages === 'function') {
        tasks.push(loadCustomerChatMessages(true));
      }
      if ((role === 'sales' || role === 'admin') && _isElementVisibleById('subTab_sales_chat')) {
        if (typeof loadSalesChatThreads === 'function') tasks.push(loadSalesChatThreads(true));
        if (typeof loadSalesChatMessages === 'function') tasks.push(loadSalesChatMessages(true));
      }
    }

    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  } catch (err) {
    console.warn('[Realtime SSE] Sync error:', err);
  } finally {
    _rtSyncInFlight = false;
    if (_rtPendingTopics.size > 0 && !_rtDebounceTimer) {
      _rtDebounceTimer = setTimeout(() => {
        _rtDebounceTimer = null;
        _flushRealtimeSync();
      }, 280);
    }
  }
}

function initRealtimeSync() {
  if (!isApiConnected || typeof EventSource === 'undefined') return;
  if (_rtEventSource) return;

  try {
    const es = new EventSource(`${API_BASE}/api/events/stream`);
    _rtEventSource = es;

    es.addEventListener('sync', (evt) => {
      try {
        const data = JSON.parse(evt.data || '{}');
        _scheduleRealtimeSync(data.topics || ['all']);
      } catch (e) {
        _scheduleRealtimeSync(['all']);
      }
    });

    es.onerror = () => {
      // Trình duyệt tự động kết nối lại EventSource; không cần báo lỗi làm phiền người dùng
    };

    if (!window.__hoanongRtListenersBound) {
      window.__hoanongRtListenersBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          _rtLastHiddenAt = Date.now();
        } else if (_rtLastHiddenAt && (Date.now() - _rtLastHiddenAt) > 15000) {
          _scheduleRealtimeSync(['all']);
        }
      });
      window.addEventListener('beforeunload', () => {
        if (_rtEventSource) {
          try { _rtEventSource.close(); } catch (e) {}
          _rtEventSource = null;
        }
      });
    }
  } catch (err) {
    console.warn('[Realtime SSE] Không thể khởi tạo EventSource:', err);
  }
}

let _isApplyingHashRoute = false;

function pushAppRoute(routePath, replace = false) {
  if (_isApplyingHashRoute) return;
  const clean = String(routePath || '').trim().replace(/^#/, '');
  const targetHash = (!clean || clean === '/') ? '' : (clean.startsWith('/') ? `#${clean}` : `#/${clean}`);
  const currentHash = window.location.hash || '';
  if (currentHash === targetHash) return;

  const basePath = window.location.pathname + window.location.search;
  const targetUrl = targetHash ? `${basePath}${targetHash}` : basePath;
  try {
    if (replace) {
      window.history.replaceState({ appRoute: targetHash }, '', targetUrl);
    } else {
      window.history.pushState({ appRoute: targetHash }, '', targetUrl);
    }
  } catch (e) {}
}

function applyAppRouteFromUrl() {
  const rawHash = window.location.hash || '';
  _isApplyingHashRoute = true;
  try {
    if (!rawHash || rawHash === '#' || rawHash === '#/' || !rawHash.startsWith('#/')) {
      if (typeof closeAllFullPageViews === 'function') closeAllFullPageViews();
      if (rawHash && rawHash.length > 1 && !rawHash.startsWith('#/')) {
        const sec = document.getElementById(rawHash.slice(1));
        if (sec) sec.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    const [pathPart, queryPart] = rawHash.slice(1).split('?');
    const params = new URLSearchParams(queryPart || '');

    let m = pathPart.match(/^\/san-pham\/(\d+)$/);
    if (m) {
      const pid = Number(m[1]);
      if (typeof openQuickView === 'function' && PRODUCTS.some(p => Number(p.maGiongCay) === pid)) {
        openQuickView(pid);
      } else if (typeof closeAllFullPageViews === 'function') {
        closeAllFullPageViews();
      }
      return;
    }

    if (pathPart === '/thanh-toan') {
      if (typeof openCheckoutModal === 'function' && currentUser && Array.isArray(cart) && cart.length > 0) {
        openCheckoutModal();
      } else if (typeof closeAllFullPageViews === 'function') {
        closeAllFullPageViews();
      }
      return;
    }

    m = pathPart.match(/^\/bai-viet\/(\d+)$/);
    if (m) {
      const aid = Number(m[1]);
      const fromAdmin = params.get('admin') === '1';
      if (fromAdmin && currentUser?.vaiTro === 'admin' && typeof openRoleModal === 'function') {
        openRoleModal('admin');
        if (typeof switchSubTab === 'function') switchSubTab('admin', 'articles');
      }
      if (typeof openArticleModal === 'function') {
        openArticleModal(aid, fromAdmin ? true : null);
      }
      return;
    }

    m = pathPart.match(/^\/phan-he\/([a-z]+)\/([a-z0-9_-]+)\/cam-nang\/(\d+)$/);
    if (m) {
      const [, role, tab, gid] = m;
      const orderId = params.get('order') || undefined;
      if (typeof openRoleModal === 'function') openRoleModal(role);
      if (typeof switchSubTab === 'function') switchSubTab(role, tab);
      if (typeof openGuideDetailModal === 'function') openGuideDetailModal(Number(gid), orderId);
      return;
    }

    m = pathPart.match(/^\/phan-he\/([a-z]+)(?:\/([a-z0-9_-]+))?$/);
    if (m) {
      const [, role, tab] = m;
      if (typeof closeGuideDetailModal === 'function') closeGuideDetailModal();
      if (typeof openRoleModal === 'function') openRoleModal(role);
      if (tab && typeof switchSubTab === 'function') switchSubTab(role, tab);
      return;
    }

    m = pathPart.match(/^\/cam-nang\/(\d+)$/);
    if (m) {
      const gid = Number(m[1]);
      const orderId = params.get('order') || undefined;
      if (typeof closeAllFullPageViews === 'function') closeAllFullPageViews('guideDetailModalBackdrop');
      if (typeof openGuideDetailModal === 'function') openGuideDetailModal(gid, orderId);
      return;
    }

    if (typeof closeAllFullPageViews === 'function') closeAllFullPageViews();
  } finally {
    _isApplyingHashRoute = false;
  }
}

window.addEventListener('popstate', () => {
  applyAppRouteFromUrl();
});

window.addEventListener('DOMContentLoaded', () => {
  initAuth();
  updateCartUI();
  updateWishlistUI();
  startCountdownTimer();
  checkApiConnection();
  loadCustomerProfile();
  syncSiteTopShellOffset();
});

window.addEventListener('resize', () => {
  syncSiteTopShellOffset();
});
window.addEventListener('orientationchange', () => {
  setTimeout(syncSiteTopShellOffset, 120);
});

function formatVND(amount) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount).replace('₫', 'đ');
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const maxVisible = window.innerWidth < 640 ? 2 : 4;
  while (container.children.length >= maxVisible) {
    container.firstElementChild?.remove();
  }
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

  toast.className = `${bg} px-4 py-3 rounded-md shadow-2xl text-xs font-semibold flex items-center gap-2.5 transform translate-y-2 opacity-0 transition-all duration-300 pointer-events-auto max-w-sm`;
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
  document.body.classList.toggle('ws-fullscreen-open', anyFullPageOpen);
  syncSiteTopShellOffset();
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
      guideEl.classList.remove('lg:left-56');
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

