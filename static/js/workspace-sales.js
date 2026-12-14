// ================= 2. CHỨC NĂNG TÁC NHÂN B) KHÁCH HÀNG =================
function loadCustomerProfile() {
  // Giữ hàm tương thích ngược; thông tin cá nhân đã được mở qua openAccountProfileModal() cho tất cả tài khoản.
}

function _resolveOrderItemThumb(item) {
  const placeholder = '/static/images/hoanong-placeholder.svg';
  const rawImg = String(item?.hinhAnh || '').trim();
  if (rawImg && rawImg !== placeholder && !rawImg.includes('hoanongfarm.vn')) {
    return rawImg;
  }
  const prod = Array.isArray(PRODUCTS)
    ? PRODUCTS.find(p => String(p.maGiongCay) === String(item?.maGiongCay))
    : null;
  if (prod && prod.hinhAnh && String(prod.hinhAnh).trim()) {
    return prod.hinhAnh;
  }
  return rawImg || placeholder;
}

function _isCustomerOrderFinished(order) {
  const normStatus = normalizeOrderStatus(order?.trangThai);
  if (normStatus === 'Đã hủy') return true;
  if (normStatus === 'Giao thành công' && isOrderConfirmedReceived(order)) return true;
  return false;
}

function _getCustomerActiveOrderBucket(order) {
  const normStatus = normalizeOrderStatus(order?.trangThai);
  const isOnline = isOnlinePaymentMethod(order?.phuongThucThanhToan);
  const isPaymentDone = isOrderPaymentConfirmed(order);
  if (normStatus === 'Giao thành công' && !isOrderConfirmedReceived(order)) return 'awaiting_confirm';
  if (normStatus === 'Đang vận chuyển') return 'shipping';
  if (isOnline && !isPaymentDone) return 'waiting_qr';
  if (isOnline && isPaymentDone) return 'paid_pending';
  return 'cod_pending';
}

function _populateCustomerProductFilterSelect(selectId, ordersList) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const prevVal = sel.value || 'all';
  const prodMap = new Map();
  (ordersList || []).forEach(o => {
    (o.chiTietDonHang || []).forEach(it => {
      const key = String(it.tenGiongCay || '').trim();
      if (key && !prodMap.has(key.toLowerCase())) {
        prodMap.set(key.toLowerCase(), key);
      }
    });
  });
  const sortedNames = Array.from(prodMap.values()).sort((a, b) => a.localeCompare(b, 'vi'));
  sel.innerHTML = `<option value="all">Tất cả sản phẩm</option>` +
    sortedNames.map(name => `<option value="${escGuideHtml(name.toLowerCase())}">${escGuideHtml(name)}</option>`).join('');
  if (prevVal !== 'all' && prodMap.has(prevVal)) {
    sel.value = prevVal;
  } else {
    sel.value = 'all';
  }
}

function _matchesCustomerOrderFilters(order, query, productFilter, paymentFilter) {
  if (paymentFilter === 'online' && !isOnlinePaymentMethod(order.phuongThucThanhToan)) return false;
  if (paymentFilter === 'cod' && isOnlinePaymentMethod(order.phuongThucThanhToan)) return false;

  if (productFilter && productFilter !== 'all') {
    const hasProd = Array.isArray(order.chiTietDonHang) && order.chiTietDonHang.some(it => String(it.tenGiongCay || '').trim().toLowerCase() === productFilter);
    if (!hasProd) return false;
  }

  if (query) {
    const qClean = query.replace(/[^a-z0-9]/g, '');
    const oidRaw = String(order.maDonHang || '').toLowerCase();
    const oidClean = oidRaw.replace(/[^a-z0-9]/g, '');
    const itemsText = Array.isArray(order.chiTietDonHang) ? order.chiTietDonHang.map(it => it.tenGiongCay || '').join(' ').toLowerCase() : '';
    const hay = `${oidRaw} #${oidRaw} ${order.tenNguoiNhan || ''} ${order.diaChi || ''} ${itemsText}`.toLowerCase();
    if (!hay.includes(query) && (!qClean || !oidClean.includes(qClean))) {
      return false;
    }
  }
  return true;
}

function resetCustomerHistoryFilters() {
  const s = document.getElementById('custHistoryOrderSearch');
  const st = document.getElementById('custHistoryOrderStatusFilter');
  const pr = document.getElementById('custHistoryOrderProductFilter');
  const pm = document.getElementById('custHistoryOrderPaymentFilter');
  if (s) s.value = '';
  if (st) st.value = 'all';
  if (pr) pr.value = 'all';
  if (pm) pm.value = 'all';
  renderCustomerOrders();
}

function resetCustomerActiveFilters() {
  const s = document.getElementById('custActiveOrderSearch');
  const st = document.getElementById('custActiveOrderStatusFilter');
  const pr = document.getElementById('custActiveOrderProductFilter');
  const pm = document.getElementById('custActiveOrderPaymentFilter');
  if (s) s.value = '';
  if (st) st.value = 'all';
  if (pr) pr.value = 'all';
  if (pm) pm.value = 'all';
  renderCustomerOrders();
}

function _buildCustomerOrderCardHtml(o) {
    const normStatus = normalizeOrderStatus(o.trangThai);
    const isCancelled = normStatus === 'Đã hủy';
    const isDelivered = normStatus === 'Giao thành công';
    const isConfirmedReceived = isOrderConfirmedReceived(o);
    const isShipping = normStatus === 'Đang vận chuyển';
    const isOnline = isOnlinePaymentMethod(o.phuongThucThanhToan);
    const isPaymentDone = isOrderPaymentConfirmed(o);
    const isWaitingPayment = isOnline && !isCancelled && !isDelivered && !isPaymentDone;
    const isPaidPendingProcess = isOnline && !isCancelled && normStatus === 'Chờ xử lý' && isPaymentDone;
    const displayStatusLabel = (isDelivered && isConfirmedReceived)
      ? 'Đã hoàn thành'
      : isPaidPendingProcess
        ? 'Đã thanh toán - Chờ xử lý'
        : (isWaitingPayment ? 'Chờ thanh toán QR' : normStatus);
    const isGuideUnlocked = isOrderGuideUnlocked(o);
    const lockReason = getOrderGuideLockReason(o);

    let statusBadgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
    let statusIcon = 'fa-clock';
    if (isDelivered) {
      statusBadgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
      statusIcon = 'fa-circle-check';
    } else if (isShipping) {
      statusBadgeClass = 'bg-blue-100 text-blue-800 border-blue-200';
      statusIcon = 'fa-truck-fast';
    } else if (isCancelled) {
      statusBadgeClass = 'bg-rose-100 text-rose-800 border-rose-200';
      statusIcon = 'fa-ban';
    } else if (isPaidPendingProcess) {
      statusBadgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
      statusIcon = 'fa-circle-check';
    } else if (isWaitingPayment) {
      statusBadgeClass = 'bg-amber-100 text-amber-800 border-amber-200';
      statusIcon = 'fa-qrcode';
    }

    let noticeBannerHtml = '';
    if (isCancelled) {
      noticeBannerHtml = `
        <div class="p-3 rounded-md bg-rose-50/80 border border-rose-100 text-rose-900 text-xs flex items-center gap-2">
          
          <span>Đơn hàng đã hủy: <strong>Cẩm nang gieo trồng của các giống cây trong đơn này đã bị KHÓA.</strong></span>
        </div>
      `;
    } else if (isGuideUnlocked) {
      noticeBannerHtml = `
        <div class="p-2.5 rounded-md bg-emerald-50/70 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
          
          <span>Đã xác nhận nhận hàng: <strong>Cẩm nang gieo trồng & đánh giá sản phẩm đã mở khóa!</strong></span>
        </div>
      `;
    } else if (lockReason === 'awaiting_confirm_received') {
      noticeBannerHtml = `
        <div class="p-3 rounded-md bg-emerald-50/90 border border-emerald-300 text-emerald-950 text-xs flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2">
            
            <span>Đơn hàng đã <strong>Giao thành công</strong>! Hãy bấm <strong>"Xác nhận đã nhận hàng"</strong> để mở khóa cẩm nang gieo trồng và đánh giá sản phẩm.</span>
          </div>
        </div>
      `;
    } else if (lockReason === 'unpaid_qr') {
      noticeBannerHtml = `
        <div class="p-3 rounded-md bg-amber-50/90 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2">
            
            <span>Đơn đang chờ chuyển khoản VietQR (<strong>${formatVND(o.tongTien)}</strong>). Sau khi thanh toán, giao hàng thành công và bấm <strong>Xác nhận đã nhận hàng</strong>, cẩm nang sẽ được mở khóa!</span>
          </div>
        </div>
      `;
    } else {
      noticeBannerHtml = `
        <div class="p-3 rounded-md bg-amber-50/90 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
          
          <span>Đơn đang ở trạng thái <strong>${displayStatusLabel}</strong>: Cẩm nang gieo trồng sẽ mở khóa sau khi đơn <strong>Giao thành công</strong> và bạn bấm <strong>Xác nhận đã nhận hàng</strong>!</span>
        </div>
      `;
    }

    return `
      <div class="p-5 rounded-lg bg-white border ${isCancelled ? 'border-slate-200 opacity-90' : 'border-slate-200/90 shadow-sm hover:border-emerald-200'} transition space-y-3.5">
        <!-- Order Header -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
          <div class="flex items-center gap-2">
            <span class="font-mono font-extrabold text-sm sm:text-base text-brand-800">#${o.maDonHang}</span>
            <span class="text-[11px] text-slate-400">• ${o.ngayDat}</span>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-bold border ${statusBadgeClass}">
              ${displayStatusLabel}
            </span>
            ${(isDelivered && !isConfirmedReceived) ? `
              <button onclick="handleConfirmOrderReceived('${o.maDonHang}')" class="px-3 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded transition flex items-center gap-1 shadow-sm">
                Xác nhận đã nhận hàng
              </button>
            ` : ''}
            ${isConfirmedReceived ? `
              <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold bg-brand-100 text-brand-800 border border-brand-200">
                Đã nhận hàng
              </span>
            ` : ''}
            ${isWaitingPayment ? `
              <button onclick="reopenOrderQrPayment('${o.maDonHang}')" class="px-2.5 py-1 text-[11px] font-bold bg-pink-600 hover:bg-pink-700 text-white rounded transition flex items-center gap-1 shadow-xs">
                Quét QR Thanh Toán
              </button>
            ` : ''}
            ${(!isDelivered && !isCancelled) ? `
              <button onclick="handleCustomerCancelOrder('${o.maDonHang}')" class="px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 rounded transition" title="Hủy đơn hàng này">
                Hủy đơn
              </button>
            ` : ''}
            ${isCancelled ? `
              <button type="button" onclick="reorderCancelledOrder('${o.maDonHang}')" class="px-3 py-1 text-[11px] font-bold bg-brand-600 hover:bg-brand-700 text-white rounded transition flex items-center gap-1 shadow-xs" title="Mở trang thanh toán để chỉnh sửa và đặt lại đơn này">
                Đặt lại đơn này
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Status Notice Banner -->
        ${noticeBannerHtml}

        <!-- Items & Cultivation Guides List -->
        <div class="space-y-2">
          <p class="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            Danh Sách Cây Giống & Cẩm Nang Canh Tác Từng Loại:
          </p>
          <div class="space-y-2">
            ${(o.chiTietDonHang || []).map(item => {
              const itemThumb = _resolveOrderItemThumb(item);
              return `
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-md ${!isGuideUnlocked ? 'bg-slate-50 border border-slate-200/80' : 'bg-emerald-50/30 border border-emerald-100/70 hover:border-emerald-300'} transition">
                <div class="flex items-center gap-3 min-w-0">
                  <img src="${itemThumb}" alt="${escGuideHtml(item.tenGiongCay || 'Cây giống')}" onerror="this.onerror=null;this.src='/static/images/hoanong-placeholder.svg'" class="w-14 h-14 rounded object-cover border border-slate-200 bg-white shadow-2xs shrink-0">
                  <div class="min-w-0">
                    <h5 class="text-xs font-bold text-slate-900 truncate">${item.tenGiongCay}</h5>
                    <p class="text-[11px] text-slate-500">${item.donVi || 'Cây giống F1'} • Số lượng: <strong class="text-slate-800">x${item.soLuong}</strong> • Đơn giá: ${formatVND(item.donGia)}</p>
                  </div>
                </div>

                <div class="shrink-0 flex flex-wrap items-center gap-2">
                  ${isConfirmedReceived ? (() => {
                    const alreadyReviewed = hasCurrentUserReviewedProduct(item.maGiongCay);
                    return `
                      <button onclick="openProductReviewFromOrder(${item.maGiongCay})" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded ${alreadyReviewed ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300' : 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-sm'} text-xs font-bold transition">
                        ${alreadyReviewed ? 'Đã đánh giá (Xem)' : 'Đánh giá'}
                      </button>
                    `;
                  })() : ''}
                  ${isGuideUnlocked ? `
                    <button onclick="viewOrderPlantGuide(${item.maGiongCay}, '${o.maDonHang}')" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm hover:shadow transition">
                      <i class="fa-solid fa-book-open text-amber-300 text-[11px]"></i> Xem chi tiết
                    </button>
                  ` : isCancelled ? `
                    <button onclick="handleBlockedGuideClick('${o.maDonHang}', '${item.tenGiongCay}', 'cancelled')" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-slate-200 text-slate-500 hover:text-slate-700 text-xs font-semibold border border-slate-300 transition">
                      Đã hủy (Khóa cẩm nang)
                    </button>
                  ` : lockReason === 'awaiting_confirm_received' ? `
                    <button onclick="handleBlockedGuideClick('${o.maDonHang}', '${item.tenGiongCay}', 'awaiting_confirm_received')" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-emerald-100 text-emerald-900 hover:bg-emerald-200 text-xs font-semibold border border-emerald-300 transition">
                      Xác nhận nhận hàng để mở
                    </button>
                  ` : lockReason === 'unpaid_qr' ? `
                    <button onclick="handleBlockedGuideClick('${o.maDonHang}', '${item.tenGiongCay}', 'unpaid_qr')" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-amber-100 text-amber-900 hover:bg-amber-200 text-xs font-semibold border border-amber-300 transition">
                      Chờ thanh toán QR
                    </button>
                  ` : `
                    <button onclick="handleBlockedGuideClick('${o.maDonHang}', '${item.tenGiongCay}', 'not_delivered')" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-amber-100 text-amber-900 hover:bg-amber-200 text-xs font-semibold border border-amber-300 transition">
                      Chờ giao & xác nhận nhận hàng
                    </button>
                  `}
                </div>
              </div>
            `;
            }).join('')}
          </div>
        </div>

        <!-- Order Metadata Footer -->
        <div class="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-2">
          <div class="space-y-0.5">
            <p>Nhận hàng: <span class="text-slate-700">${o.diaChi}</span></p>
            <p>Thanh toán: <span class="font-medium text-slate-700">${o.phuongThucThanhToan}</span> ${o.ghiChu ? `• Ghi chú: <span class="italic text-slate-500">"${o.ghiChu}"</span>` : ''}</p>
          </div>
          <div class="text-left sm:text-right">
            <span class="text-slate-400 text-[11px]">Tổng thanh toán:</span>
            <p class="font-bold text-brand-700 text-sm sm:text-base">${formatVND(o.tongTien)}</p>
          </div>
        </div>
      </div>
    `;
}

function renderCustomerOrders() {
  const historyListEl = document.getElementById('customerOrderHistoryList');
  const activeListEl = document.getElementById('customerActiveOrdersList');
  if (!historyListEl && !activeListEl) return;

  const loginPromptHtml = `
    <div class="text-center py-10 bg-slate-50 rounded-md border border-slate-200 space-y-3">
      <div class="text-3xl text-slate-300"><i class="fa-solid fa-lock"></i></div>
      <p class="text-xs text-slate-600 font-semibold">Vui lòng đăng nhập tài khoản để xem đơn hàng và cẩm nang gieo trồng.</p>
      <button onclick="openLoginModal('customer')" class="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded shadow transition">
        Đăng Nhập Tài Khoản
      </button>
    </div>
  `;

  if (!currentUser) {
    if (historyListEl) historyListEl.innerHTML = loginPromptHtml;
    if (activeListEl) activeListEl.innerHTML = loginPromptHtml;
    return;
  }

  const userOrders = ORDERS.filter(o => String(o.maNguoiDung) === String(currentUser.maNguoiDung));
  const finishedOrders = userOrders.filter(o => _isCustomerOrderFinished(o));
  const activeOrders = userOrders.filter(o => !_isCustomerOrderFinished(o));

  // ---- 1. TRANG LỊCH SỬ MUA HÀNG (ĐÃ HOÀN THÀNH & ĐÃ HỦY) ----
  if (historyListEl) {
    _populateCustomerProductFilterSelect('custHistoryOrderProductFilter', finishedOrders);
    const hQuery = (document.getElementById('custHistoryOrderSearch')?.value || '').trim().toLowerCase();
    const hStatus = document.getElementById('custHistoryOrderStatusFilter')?.value || 'all';
    const hProd = document.getElementById('custHistoryOrderProductFilter')?.value || 'all';
    const hPay = document.getElementById('custHistoryOrderPaymentFilter')?.value || 'all';
    const hHasFilter = Boolean(hQuery) || hStatus !== 'all' || hProd !== 'all' || hPay !== 'all';

    document.getElementById('custHistoryResetBtn')?.classList.toggle('hidden', !hHasFilter);

    const filteredHistory = finishedOrders.filter(o => {
      const norm = normalizeOrderStatus(o.trangThai);
      if (hStatus === 'completed' && norm === 'Đã hủy') return false;
      if (hStatus === 'cancelled' && norm !== 'Đã hủy') return false;
      return _matchesCustomerOrderFilters(o, hQuery, hProd, hPay);
    });

    const hBadge = document.getElementById('custHistoryCountBadge');
    if (hBadge) {
      hBadge.textContent = hHasFilter
        ? `(${filteredHistory.length}/${finishedOrders.length} đơn)`
        : `(${finishedOrders.length} đơn)`;
    }

    if (finishedOrders.length === 0) {
      historyListEl.innerHTML = `
        <div class="text-center py-10 bg-white rounded-md border border-slate-200 space-y-2">
          <div class="text-3xl text-slate-300"><i class="fa-solid fa-box-open"></i></div>
          <p class="text-xs text-slate-600 font-semibold">Bạn chưa có đơn hàng nào đã hoàn thành hoặc đã hủy.</p>
          ${activeOrders.length > 0 ? `
            <p class="text-[11px] text-slate-400">Hiện bạn đang có <strong>${activeOrders.length} đơn</strong> chưa hoàn thành ở mục Trạng thái đơn hàng.</p>
            <button type="button" onclick="switchSubTab('customer', 'tracking'); renderCustomerOrders();" class="px-4 py-2 rounded bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition">
              Xem Trạng Thái Đơn Hàng (${activeOrders.length})
            </button>
          ` : `<p class="text-[11px] text-slate-400">Hãy đặt mua giống cây trồng F1 để nhận cẩm nang gieo trồng chuyên sâu!</p>`}
        </div>
      `;
    } else if (filteredHistory.length === 0) {
      historyListEl.innerHTML = `
        <div class="text-center py-8 bg-white rounded-md border border-slate-200 text-xs text-slate-400">
          Không tìm thấy đơn hàng lịch sử nào khớp bộ lọc đang chọn.
        </div>
      `;
    } else {
      historyListEl.innerHTML = filteredHistory.map(o => _buildCustomerOrderCardHtml(o)).join('');
    }
  }

  // ---- 2. TRANG TRẠNG THÁI ĐƠN HÀNG (ĐƠN CHƯA HOÀN THÀNH) ----
  if (activeListEl) {
    _populateCustomerProductFilterSelect('custActiveOrderProductFilter', activeOrders);
    const aQuery = (document.getElementById('custActiveOrderSearch')?.value || '').trim().toLowerCase();
    const aStatus = document.getElementById('custActiveOrderStatusFilter')?.value || 'all';
    const aProd = document.getElementById('custActiveOrderProductFilter')?.value || 'all';
    const aPay = document.getElementById('custActiveOrderPaymentFilter')?.value || 'all';
    const aHasFilter = Boolean(aQuery) || aStatus !== 'all' || aProd !== 'all' || aPay !== 'all';

    document.getElementById('custActiveResetBtn')?.classList.toggle('hidden', !aHasFilter);

    const filteredActive = activeOrders.filter(o => {
      if (aStatus !== 'all' && _getCustomerActiveOrderBucket(o) !== aStatus) return false;
      return _matchesCustomerOrderFilters(o, aQuery, aProd, aPay);
    });

    const aBadge = document.getElementById('custActiveCountBadge');
    if (aBadge) {
      aBadge.textContent = aHasFilter
        ? `(${filteredActive.length}/${activeOrders.length} đơn)`
        : `(${activeOrders.length} đơn)`;
    }

    if (activeOrders.length === 0) {
      activeListEl.innerHTML = `
        <div class="text-center py-10 bg-white rounded-md border border-slate-200 space-y-2">
          <div class="text-3xl text-emerald-300"><i class="fa-solid fa-circle-check"></i></div>
          <p class="text-xs text-slate-600 font-semibold">Hiện không có đơn hàng nào đang xử lý hoặc đang giao.</p>
          ${finishedOrders.length > 0 ? `
            <p class="text-[11px] text-slate-400">Các đơn đã hoàn thành và đã hủy được lưu tại mục Lịch sử mua hàng.</p>
            <button type="button" onclick="switchSubTab('customer', 'orders'); renderCustomerOrders();" class="px-4 py-2 rounded bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition">
              Xem Lịch Sử Mua Hàng (${finishedOrders.length})
            </button>
          ` : `<p class="text-[11px] text-slate-400">Hãy chọn giống cây F1 trên gian hàng để đặt đơn mới nhé!</p>`}
        </div>
      `;
    } else if (filteredActive.length === 0) {
      activeListEl.innerHTML = `
        <div class="text-center py-8 bg-white rounded-md border border-slate-200 text-xs text-slate-400">
          Không tìm thấy đơn hàng chưa hoàn thành nào khớp bộ lọc đang chọn.
        </div>
      `;
    } else {
      activeListEl.innerHTML = filteredActive.map(o => _buildCustomerOrderCardHtml(o)).join('');
    }
  }
}

function viewOrderPlantGuide(productId, orderId) {
  if (!currentUser) {
    showToast('Vui lòng đăng nhập tài khoản để xem cẩm nang!', 'warning');
    openLoginModal('customer');
    return;
  }

  const order = ORDERS.find(o => o.maDonHang === orderId && String(o.maNguoiDung) === String(currentUser.maNguoiDung));
  if (!order) {
    showToast('Không tìm thấy thông tin đơn hàng này trong tài khoản của bạn!', 'error');
    return;
  }

  if (!isOrderGuideUnlocked(order)) {
    handleBlockedGuideClick(orderId, '', getOrderGuideLockReason(order));
    return;
  }

  let guide = GUIDES.find(g => Number(g.maGiongCay) === Number(productId) || Number(g.maCamNang) === Number(productId));
  if (!guide) {
    const prod = PRODUCTS.find(p => Number(p.maGiongCay) === Number(productId));
    if (prod) {
      guide = GUIDES.find(g => (g.tenGiongCay || '').toLowerCase().includes((prod.tenGiongCay || '').toLowerCase()) || (prod.tenGiongCay || '').toLowerCase().includes((g.tenGiongCay || '').toLowerCase()));
    }
  }

  if (guide) {
    openGuideDetailModal(guide.maCamNang, orderId);
  } else {
    showToast('Chưa có cẩm nang cho giống cây này!', 'warning');
  }
}

function handleBlockedGuideClick(orderId, plantName, reason = 'cancelled') {
  const isCancelled = reason === 'cancelled';
  const isUnpaidQr = reason === 'unpaid_qr';
  const isAwaitingConfirm = reason === 'awaiting_confirm_received';

  if (isCancelled) {
    showToast(`Đơn hàng #${orderId} đã bị hủy nên cẩm nang gieo trồng đã bị khóa!`, 'error');
  } else if (isAwaitingConfirm) {
    showToast(`Vui lòng bấm 'Xác nhận đã nhận hàng' cho đơn #${orderId} để mở khóa cẩm nang!`, 'warning');
  } else if (isUnpaidQr) {
    showToast(`Đơn hàng #${orderId} chưa thanh toán VietQR/SePay thành công!`, 'warning');
  } else {
    showToast(`Đơn hàng #${orderId} chưa giao thành công & xác nhận nhận hàng nên cẩm nang đang tạm khóa!`, 'warning');
  }

  const modal = document.getElementById('guideDetailModalBackdrop');
  const contentEl = document.getElementById('guideModalContent');
  if (modal && contentEl) {
    const iconBg = isCancelled ? 'bg-rose-100 text-rose-600' : (isAwaitingConfirm ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600');
    const titleColor = isCancelled ? 'text-rose-900' : (isAwaitingConfirm ? 'text-emerald-900' : 'text-amber-900');
    const boxClass = isCancelled ? 'bg-rose-50 border-rose-100 text-rose-900' : (isAwaitingConfirm ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900');

    const descHtml = isCancelled
      ? `Đơn hàng <strong class="text-rose-700">#${orderId}</strong> của bạn đã bị <strong class="text-rose-700">HỦY</strong> nên cẩm nang gieo trồng đã bị khóa.`
      : isAwaitingConfirm
        ? `Đơn hàng <strong class="text-emerald-800">#${orderId}</strong> đã được <strong>Giao thành công</strong>! Bạn chỉ cần bấm nút <strong>Xác nhận đã nhận hàng</strong> bên dưới là cẩm nang gieo trồng sẽ mở khóa ngay lập tức.`
        : isUnpaidQr
          ? `Đơn hàng <strong class="text-amber-800">#${orderId}</strong> đang chờ <strong>thanh toán chuyển khoản VietQR / SePay</strong>. Cẩm nang sẽ mở khóa sau khi đơn hàng được giao thành công và bạn bấm <strong>Xác nhận đã nhận hàng</strong>.`
          : `Đơn hàng <strong class="text-amber-800">#${orderId}</strong> đang trong quá trình xử lý / giao hàng. Cẩm nang gieo trồng sẽ tự động mở khóa ngay sau khi đơn được <strong>Giao thành công</strong> và bạn bấm <strong>Xác nhận đã nhận hàng</strong>.`;

    const detailsHtml = isCancelled
      ? `<p><strong>Trạng thái đơn:</strong> Đã hủy</p>
         <p><strong>Quyền truy cập:</strong> Bị khóa không được xem</p>
         <p><strong>Hướng dẫn:</strong> Quý khách vui lòng đặt mua lại giống cây và xác nhận nhận hàng để mở khóa tài liệu.</p>`
      : isAwaitingConfirm
        ? `<p><strong>Trạng thái đơn:</strong> Giao thành công</p>
           <p><strong>Quyền truy cập:</strong> Chờ bạn bấm Xác nhận đã nhận hàng</p>
           <p><strong>Hướng dẫn:</strong> Bấm nút <strong>Xác nhận đã nhận hàng</strong> ngay bên dưới để mở khóa cả cẩm nang gieo trồng lẫn đánh giá sản phẩm!</p>`
        : isUnpaidQr
          ? `<p><strong>Trạng thái đơn:</strong> Chờ thanh toán VietQR / SePay</p>
             <p><strong>Quyền truy cập:</strong> Chỉ mở khóa sau khi giao thành công & xác nhận nhận hàng</p>
             <p><strong>Hướng dẫn:</strong> Bấm nút <strong>Quét QR Thanh Toán</strong> bên dưới để hoàn tất thanh toán trước.</p>`
          : `<p><strong>Quyền truy cập:</strong> Tạm khóa trong quá trình chuẩn bị & vận chuyển</p>
             <p><strong>Hướng dẫn:</strong> Sau khi nhận được cây giống và bấm <strong>Xác nhận đã nhận hàng</strong>, cẩm nang sẽ lập tức mở khóa.</p>`;

    contentEl.innerHTML = `
      <div class="bg-white rounded-md border border-slate-200/90 shadow-xs text-center py-8 px-6 max-w-xl mx-auto space-y-4">
        <div class="w-16 h-16 rounded-full ${iconBg} flex items-center justify-center text-3xl mx-auto shadow-inner">
          <i class="fa-solid ${isUnpaidQr ? 'fa-qrcode' : (isAwaitingConfirm ? 'fa-box-open' : 'fa-lock')}"></i>
        </div>
        <h3 class="font-heading font-extrabold text-xl ${titleColor}">Cẩm Nang Gieo Trồng Đang Khóa</h3>
        <p class="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">${descHtml}</p>
        <div class="p-3.5 border rounded-md text-xs max-w-md mx-auto text-left space-y-1 ${boxClass}">
          ${detailsHtml}
        </div>
        <div class="pt-2 flex flex-wrap items-center justify-center gap-2.5">
          ${isAwaitingConfirm ? `
            <button onclick="closeGuideDetailModal(); handleConfirmOrderReceived('${orderId}')" class="px-5 py-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition flex items-center gap-1.5 shadow">
              Xác Nhận Đã Nhận Hàng Ngay
            </button>
          ` : isUnpaidQr ? `
            <button onclick="closeGuideDetailModal(); reopenOrderQrPayment('${orderId}')" class="px-5 py-2.5 rounded bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs transition flex items-center gap-1.5 shadow">
              Quét QR Thanh Toán Ngay
            </button>
          ` : ''}
          <button onclick="closeGuideDetailModal()" class="px-5 py-2.5 rounded bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition">
            Đã Hiểu & Đóng
          </button>
        </div>
      </div>
    `;
    if (typeof showGuideDetailPanel === 'function') {
      showGuideDetailPanel(plantName || 'Chi Tiết Cẩm Nang', `Đơn hàng #${orderId}`);
    } else {
      modal.classList.remove('hidden');
    }
  }
}

async function handleCustomerCancelOrder(orderId) {
  if (!currentUser) return;
  const order = ORDERS.find(o => o.maDonHang === orderId && String(o.maNguoiDung) === String(currentUser.maNguoiDung));
  if (!order) return;

  if (order.trangThai === 'Đã hủy') {
    showToast('Đơn hàng này đã bị hủy trước đó!', 'info');
    return;
  }
  if (order.trangThai === 'Giao thành công') {
    showToast('Đơn hàng đã giao thành công, không thể hủy!', 'warning');
    return;
  }

  const confirmCancel = confirm(`Bạn có chắc chắn muốn hủy đơn hàng #${orderId}?\n\nLƯU Ý QUAN TRỌNG:\nSau khi hủy đơn, cẩm nang gieo trồng chuyên sâu của tất cả giống cây trong đơn sẽ bị KHÓA ngay lập tức!`);
  if (!confirmCancel) return;

  order.trangThai = 'Đã hủy';

  if (isApiConnected) {
    try {
      await fetch(`${API_BASE}/api/customer/orders/${orderId}/cancel?customer_id=${currentUser?.maNguoiDung || 2}`, {
        method: 'PUT'
      });
    } catch (e) {
      console.warn('API error when cancelling order:', e);
    }
  }

  renderCustomerOrders();
  renderProducts();
  if (typeof renderSalesOrders === 'function') renderSalesOrders();
  showToast(`Đơn hàng #${orderId} đã hủy. Cẩm nang gieo trồng đã bị khóa!`, 'warning');
}

async function handleConfirmOrderReceived(orderId, reopenProductId = null) {
  if (!currentUser) return;
  const order = ORDERS.find(o => o.maDonHang === orderId && String(o.maNguoiDung) === String(currentUser.maNguoiDung));
  if (!order) return;

  if (order.trangThai !== 'Giao thành công') {
    showToast('Chỉ có thể xác nhận đã nhận hàng sau khi Nhân viên bán hàng cập nhật đơn sang "Giao thành công"!', 'warning');
    return;
  }

  const ok = confirm(`Bạn xác nhận đã nhận đủ cây giống từ đơn hàng #${orderId}?\n\nSau khi xác nhận, Cẩm nang gieo trồng và nút Đánh giá sẽ mở khóa cho tất cả sản phẩm trong đơn này.`);
  if (!ok) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/customer/orders/${encodeURIComponent(orderId)}/confirm-received?customer_id=${currentUser.maNguoiDung}`, {
        method: 'PUT'
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Không thể xác nhận đã nhận hàng!', 'error');
        return;
      }
      if (data.order) {
        const idx = ORDERS.findIndex(o => o.maDonHang === data.order.maDonHang);
        if (idx > -1) ORDERS[idx] = data.order;
      }
    } catch (err) {
      showToast('Lỗi kết nối máy chủ khi xác nhận nhận hàng', 'error');
      return;
    }
  } else {
    order.khachDaXacNhanNhanHang = true;
    order.ghiChu = order.ghiChu
      ? `${order.ghiChu} | [Khách đã xác nhận nhận hàng]`
      : '[Khách đã xác nhận nhận hàng]';
  }

  renderCustomerOrders();
  populateReviewProductSelect();
  renderProducts();
  if (typeof renderSalesOrders === 'function') renderSalesOrders();
  showToast(`Đã xác nhận nhận hàng đơn #${orderId}! Cẩm nang gieo trồng & đánh giá sản phẩm đã được mở khóa.`, 'success');

  if (reopenProductId) {
    openQuickView(reopenProductId, true);
  }
}

function openProductReviewFromOrder(productId) {
  closeRoleModal();
  openQuickView(productId, true);
}

let custReviewFilter = 'all';
let custReviewUploadedMedia = [];

async function uploadSingleReviewMediaFile(file) {
  const isImg = file.type.startsWith('image/');
  const isVid = file.type.startsWith('video/');
  if (!isImg && !isVid) {
    showToast(`Tệp "${file.name}" không hợp lệ! Chỉ hỗ trợ ảnh hoặc video.`, 'error');
    return null;
  }
  if (file.size > 30 * 1024 * 1024) {
    showToast(`Tệp "${file.name}" vượt quá 30MB!`, 'error');
    return null;
  }
  if (!isApiConnected) {
    showToast('Vui lòng chạy máy chủ FastAPI để tải ảnh / video lên hệ thống!', 'error');
    return null;
  }
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(`${API_BASE}/api/uploads/media`, {
    method: 'POST',
    body: fd
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) {
    showToast(data.detail || `Không thể tải lên tệp "${file.name}"`, 'error');
    return null;
  }
  showToast(data.message || `Đã tải lên "${file.name}"`, 'success');
  return { url: data.url, type: data.mediaType || (isVid ? 'video' : 'image') };
}

function renderCustomerReviewMediaPreview() {
  const box = document.getElementById('custReviewMediaPreview');
  if (!box) return;
  if (custReviewUploadedMedia.length === 0) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = custReviewUploadedMedia.map((m, idx) => {
    const url = resolveUploadedImageUrl(m.url);
    return `
      <div class="relative rounded overflow-hidden border border-emerald-200 bg-slate-900/5 h-24 group">
        ${m.type === 'video'
          ? `<video src="${escGuideHtml(url)}" muted controls class="w-full h-full object-cover"></video><span class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-bold">Video</span>`
          : `<img src="${escGuideHtml(url)}" alt="Ảnh đính kèm" class="w-full h-full object-cover">`
        }
        <button type="button" onclick="removeCustomerReviewMedia(${idx})" class="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] flex items-center justify-center shadow transition" title="Xóa tệp này">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    `;
  }).join('');
}

function removeCustomerReviewMedia(idx) {
  custReviewUploadedMedia.splice(idx, 1);
  renderCustomerReviewMediaPreview();
}

async function handleUploadCustomerReviewMedia(fileInput) {
  const files = Array.from(fileInput?.files || []);
  if (files.length === 0) return;
  const remaining = Math.max(0, 4 - custReviewUploadedMedia.length);
  if (remaining === 0) {
    showToast('Mỗi đánh giá chỉ được đính kèm tối đa 4 ảnh / video!', 'warning');
    fileInput.value = '';
    return;
  }
  const btn = document.getElementById('custReviewMediaUploadBtn');
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Đang tải...`;
  }
  try {
    for (const file of files.slice(0, remaining)) {
      const uploaded = await uploadSingleReviewMediaFile(file);
      if (uploaded) custReviewUploadedMedia.push(uploaded);
    }
    renderCustomerReviewMediaPreview();
  } finally {
    fileInput.value = '';
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

function setCustomerReviewFilter(filter) {
  custReviewFilter = filter;
  ['all', 'unreviewed', 'reviewed'].forEach(f => {
    const btn = document.getElementById(`custRevFilterBtn_${f}`);
    if (!btn) return;
    if (f === filter) {
      btn.className = 'px-3.5 py-2 rounded text-xs font-bold bg-brand-600 text-white shadow-xs transition';
    } else {
      btn.className = 'px-3.5 py-2 rounded text-xs font-bold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition';
    }
  });
  renderCustomerReviewOrders();
}

function openCustomerReviewForm(productId, orderId = '') {
  if (!currentUser) {
    openLoginModal('customer');
    return;
  }
  if (!canCurrentUserReviewProduct(productId)) {
    showToast('Bạn chỉ có thể đánh giá sau khi đơn hàng giao thành công và bạn đã bấm "Xác nhận đã nhận hàng"!', 'warning');
    return;
  }
  closeCustomerReviewViewer();

  const product = PRODUCTS.find(p => Number(p.maGiongCay) === Number(productId));
  document.getElementById('custReviewProduct').value = String(productId);
  document.getElementById('custReviewOrderId').value = orderId || '';
  document.getElementById('custReviewComment').value = '';
  custReviewUploadedMedia = [];
  renderCustomerReviewMediaPreview();
  setRating(5);

  const titleEl = document.getElementById('custReviewFormTitle');
  const orderBadge = document.getElementById('custReviewFormOrderBadge');
  const thumbEl = document.getElementById('custReviewFormThumb');
  if (titleEl) titleEl.textContent = product ? product.tenGiongCay : `Sản phẩm #${productId}`;
  if (orderBadge) {
    orderBadge.textContent = orderId ? `Đơn hàng #${orderId}` : 'Sản phẩm đã nhận hàng';
  }
  if (thumbEl) {
    if (product?.hinhAnh) {
      thumbEl.src = product.hinhAnh;
      thumbEl.classList.remove('hidden');
    } else {
      thumbEl.classList.add('hidden');
    }
  }

  const card = document.getElementById('custReviewFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  setTimeout(() => document.getElementById('custReviewComment')?.focus(), 120);
}

function closeCustomerReviewForm() {
  document.getElementById('custReviewFormCard')?.classList.add('hidden');
  custReviewUploadedMedia = [];
  renderCustomerReviewMediaPreview();
}

function openCustomerReviewViewer(productId, orderId = '') {
  const myReviews = REVIEWS.filter(
    r => currentUser && String(r.maNguoiDung) === String(currentUser.maNguoiDung) && Number(r.maGiongCay) === Number(productId)
  );
  if (myReviews.length === 0) {
    showToast('Chưa tìm thấy đánh giá của bạn cho sản phẩm này.', 'info');
    return;
  }
  closeCustomerReviewForm();

  const product = PRODUCTS.find(p => Number(p.maGiongCay) === Number(productId));
  const titleEl = document.getElementById('custReviewViewTitle');
  const bodyEl = document.getElementById('custReviewViewBody');
  if (titleEl) {
    titleEl.innerHTML = `<i class="fa-solid fa-eye text-brand-600"></i> Đánh Giá Của Bạn: <span class="text-brand-700">${escGuideHtml(product?.tenGiongCay || myReviews[0].tenGiongCay)}</span>${orderId ? ` <span class="text-[11px] font-mono text-slate-400">(#${escGuideHtml(orderId)})</span>` : ''}`;
  }
  if (bodyEl) {
    bodyEl.innerHTML = myReviews.map(r => `
      <div class="p-4 rounded-md bg-slate-50 border border-slate-200 space-y-2.5">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div class="flex items-center gap-2">
            <span class="flex items-center gap-0.5 text-sm">${renderStarsHtml(r.soSao, 'text-sm')}</span>
            <span class="text-xs font-extrabold text-amber-700">${r.soSao}.0 / 5 sao</span>
          </div>
          <span class="text-[11px] text-slate-400">${escGuideHtml(r.ngayDanhGia || '')}</span>
        </div>
        <p class="text-xs text-slate-800 leading-relaxed bg-white p-3 rounded border border-slate-100">"${escGuideHtml(r.noiDung)}"</p>
        ${renderReviewMediaHtml(r.hinhAnhVideo)}
        ${r.phanHoi ? `
          <div class="p-3 rounded bg-blue-50 border border-blue-100 text-xs text-blue-900">
            <p class="font-bold text-[11px] text-blue-700 flex items-center gap-1">
              Phản hồi từ ${escGuideHtml(r.nguoiPhanHoi || 'Nhân viên bán hàng')}:
            </p>
            <p class="mt-0.5">${escGuideHtml(r.phanHoi)}</p>
          </div>
        ` : `<p class="text-[11px] text-slate-400 italic">Cửa hàng chưa phản hồi đánh giá này.</p>`}
      </div>
    `).join('') + `
      <div class="flex justify-end pt-1">
        <button type="button" onclick="openProductReviewFromOrder(${Number(productId)})" class="px-3.5 py-2 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition">
          Xem tất cả đánh giá trên trang sản phẩm
        </button>
      </div>
    `;
  }

  const card = document.getElementById('custReviewViewCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function closeCustomerReviewViewer() {
  document.getElementById('custReviewViewCard')?.classList.add('hidden');
}

function renderCustomerReviewOrders() {
  const listEl = document.getElementById('customerReviewOrdersList');
  const statsEl = document.getElementById('custReviewStatsBadge');
  if (!listEl) return;

  if (!currentUser) {
    if (statsEl) statsEl.textContent = '';
    listEl.innerHTML = `
      <div class="p-8 text-center rounded-md bg-white border border-slate-200 space-y-2">
        <p class="text-xs font-semibold text-slate-600">Vui lòng đăng nhập để xem và gửi đánh giá cho các đơn hàng đã mua.</p>
      </div>
    `;
    return;
  }

  const userOrders = ORDERS.filter(o => String(o.maNguoiDung) === String(currentUser.maNguoiDung) && o.trangThai !== 'Đã hủy');
  let unreviewedItemCount = 0;
  let reviewedItemCount = 0;

  // Ghép cặp 1-1: mỗi đơn hàng đã xác nhận nhận hàng chỉ tương ứng tối đa 1 lượt đánh giá cho mỗi sản phẩm
  const reviewPoolByProduct = {};
  REVIEWS.filter(r => String(r.maNguoiDung) === String(currentUser.maNguoiDung))
    .slice()
    .reverse() // cũ nhất trước để khớp với đơn cũ hơn
    .forEach(r => {
      const k = String(r.maGiongCay);
      if (!reviewPoolByProduct[k]) reviewPoolByProduct[k] = [];
      reviewPoolByProduct[k].push(r);
    });
  const reviewCursorByProduct = {};

  // Duyệt theo thứ tự cũ -> mới để phân bổ review công bằng cho từng lượt mua, sau đó đảo lại mới -> cũ để hiển thị
  const enrichedOldToNew = userOrders.slice().reverse().map(o => {
    const isDelivered = o.trangThai === 'Giao thành công';
    const isConfirmed = isOrderConfirmedReceived(o);
    const itemsWithState = (o.chiTietDonHang || []).map(item => {
      const k = String(item.maGiongCay);
      const pool = reviewPoolByProduct[k] || [];
      const cursor = reviewCursorByProduct[k] || 0;
      let rev = null;
      if (isConfirmed && cursor < pool.length) {
        rev = pool[cursor];
        reviewCursorByProduct[k] = cursor + 1;
      }
      const reviewed = Boolean(rev);
      if (isConfirmed) {
        if (reviewed) reviewedItemCount++;
        else unreviewedItemCount++;
      }
      return { item, review: rev, reviewed };
    });

    const hasUnreviewed = isConfirmed && itemsWithState.some(x => !x.reviewed);
    const hasReviewed = itemsWithState.some(x => x.reviewed);
    const allReviewed = itemsWithState.length > 0 && itemsWithState.every(x => x.reviewed);
    return { order: o, isDelivered, isConfirmed, itemsWithState, hasUnreviewed, hasReviewed, allReviewed };
  });
  const enriched = enrichedOldToNew.reverse();

  if (statsEl) {
    statsEl.textContent = `(Chưa đánh giá: ${unreviewedItemCount} • Đã đánh giá: ${reviewedItemCount})`;
  }

  const filtered = enriched.filter(entry => {
    if (custReviewFilter === 'unreviewed') {
      return entry.hasUnreviewed || (!entry.isConfirmed && !entry.allReviewed);
    }
    if (custReviewFilter === 'reviewed') {
      return entry.hasReviewed;
    }
    return true;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="p-10 text-center rounded-md bg-white border border-dashed border-slate-300 space-y-2">
        
        <p class="text-xs font-bold text-slate-600">${
          custReviewFilter === 'unreviewed'
            ? 'Bạn đã đánh giá hết các đơn hàng đủ điều kiện!'
            : custReviewFilter === 'reviewed'
              ? 'Bạn chưa gửi đánh giá nào.'
              : 'Bạn chưa có đơn hàng nào để đánh giá.'
        }</p>
        <p class="text-[11px] text-slate-400">Đơn hàng sau khi giao thành công và bấm "Xác nhận đã nhận hàng" sẽ hiển thị nút Đánh giá tại đây.</p>
      </div>
    `;
    return;
  }

  const renderOrderCard = (entry) => {
    const { order: o, isDelivered, isConfirmed, itemsWithState, hasUnreviewed, allReviewed } = entry;
    const visibleItems = itemsWithState.filter(x => {
      if (custReviewFilter === 'unreviewed') return !x.reviewed;
      if (custReviewFilter === 'reviewed') return x.reviewed;
      return true;
    });

    let orderReviewBadge = '';
    if (allReviewed) {
      orderReviewBadge = `<span class="px-2.5 py-1 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">Đã đánh giá đủ</span>`;
    } else if (hasUnreviewed) {
      const pendingCnt = itemsWithState.filter(x => !x.reviewed).length;
      orderReviewBadge = `<span class="px-2.5 py-1 rounded text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">Còn ${pendingCnt} SP chưa đánh giá</span>`;
    } else if (isDelivered && !isConfirmed) {
      orderReviewBadge = `<button type="button" onclick="handleConfirmOrderReceived('${escGuideHtml(o.maDonHang)}')" class="px-3 py-1 rounded bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold shadow-xs transition">Xác nhận đã nhận hàng để đánh giá</button>`;
    } else {
      orderReviewBadge = `<span class="px-2.5 py-1 rounded text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">${escGuideHtml(o.trangThai)}</span>`;
    }

    return `
      <div class="bg-white rounded-md border border-slate-200 shadow-2xs overflow-hidden">
        <div class="px-4 py-3 bg-slate-50/90 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-mono font-extrabold text-xs text-slate-900">#${escGuideHtml(o.maDonHang)}</span>
            <span class="text-[11px] text-slate-400">• ${escGuideHtml(o.ngayDat || '')}</span>
            <span class="text-[11px] font-bold text-brand-700">• ${formatVND(o.tongTien)}</span>
          </div>
          <div class="flex items-center gap-2 flex-wrap">${orderReviewBadge}</div>
        </div>

        <div class="divide-y divide-slate-100">
          ${visibleItems.map(({ item, review, reviewed }) => {
            const prodObj = PRODUCTS.find(p => Number(p.maGiongCay) === Number(item.maGiongCay));
            const thumb = prodObj?.hinhAnh || item.hinhAnh || '/static/images/hoanong-placeholder.svg';
            const mediaCount = Array.isArray(review?.hinhAnhVideo) ? review.hinhAnhVideo.length : 0;

            let actionHtml = '';
            if (reviewed) {
              actionHtml = `
                <div class="flex items-center gap-2 shrink-0">
                  <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                    ${review.soSao}.0${mediaCount > 0 ? ` • ${mediaCount}` : ''}
                  </span>
                  <button type="button" onclick="openCustomerReviewViewer(${item.maGiongCay}, '${escGuideHtml(o.maDonHang)}')" class="px-3.5 py-1.5 rounded bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 whitespace-nowrap">
                    <i class="fa-regular fa-eye"></i> Xem
                  </button>
                </div>
              `;
            } else if (isConfirmed) {
              actionHtml = `
                <div class="flex items-center gap-2 shrink-0">
                  <span class="hidden sm:inline-block px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">Chưa đánh giá</span>
                  <button type="button" onclick="openCustomerReviewForm(${item.maGiongCay}, '${escGuideHtml(o.maDonHang)}')" class="px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-xs transition flex items-center gap-1.5 whitespace-nowrap">
                    Đánh giá
                  </button>
                </div>
              `;
            } else {
              actionHtml = `
                <span class="text-[11px] text-slate-400 italic shrink-0">Chờ nhận hàng</span>
              `;
            }

            return `
              <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition">
                <div class="flex items-center gap-3 min-w-0">
                  <img src="${escGuideHtml(thumb)}" alt="${escGuideHtml(item.tenGiongCay)}" class="w-12 h-12 rounded object-cover border border-slate-200 shrink-0" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
                  <div class="min-w-0">
                    <h5 class="font-bold text-xs sm:text-sm text-slate-900 truncate">${escGuideHtml(item.tenGiongCay)}</h5>
                    <p class="text-[11px] text-slate-500">Số lượng: <strong>x${item.soLuong || 1}</strong> • Đơn giá: ${formatVND(item.donGia)}</p>
                    ${reviewed && review?.noiDung ? `<p class="text-[11px] text-slate-500 italic mt-0.5 line-clamp-1">"${escGuideHtml(review.noiDung)}"</p>` : ''}
                  </div>
                </div>
                ${actionHtml}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  };

  if (custReviewFilter === 'all') {
    const unrevOrders = filtered.filter(e => !e.allReviewed);
    const revOrders = filtered.filter(e => e.allReviewed);
    let html = '';
    if (unrevOrders.length > 0) {
      html += `
        <div class="space-y-3">
          <h5 class="font-heading font-bold text-xs uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
            Đơn hàng chưa đánh giá (${unrevOrders.length})
          </h5>
          ${unrevOrders.map(renderOrderCard).join('')}
        </div>
      `;
    }
    if (revOrders.length > 0) {
      html += `
        <div class="space-y-3 ${unrevOrders.length > 0 ? 'pt-2' : ''}">
          <h5 class="font-heading font-bold text-xs uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
            Đơn hàng đã đánh giá (${revOrders.length})
          </h5>
          ${revOrders.map(renderOrderCard).join('')}
        </div>
      `;
    }
    listEl.innerHTML = html;
  } else {
    listEl.innerHTML = filtered.map(renderOrderCard).join('');
  }
}

function populateReviewProductSelect() {
  renderCustomerReviewOrders();
}

function setRating(val) {
  selectedRating = val;
  const container = document.getElementById('starRatingSelect');
  const valEl = document.getElementById('starRatingValue');
  if (valEl) valEl.innerText = `${val} sao`;
  if (container) {
    const stars = container.querySelectorAll('span');
    stars.forEach((s, idx) => {
      if (idx < val) s.className = "text-amber-500 font-bold";
      else if (idx < 5) s.className = "text-slate-300";
    });
  }
}

async function handleSubmitCustomerReview() {
  if (!currentUser) {
    showToast('Vui lòng Đăng nhập tài khoản để gửi đánh giá sản phẩm!', 'error');
    openLoginModal('customer');
    return;
  }

  const pid = parseInt(document.getElementById('custReviewProduct').value, 10);
  const comment = (document.getElementById('custReviewComment')?.value || '').trim();
  const product = PRODUCTS.find(p => Number(p.maGiongCay) === pid);

  const quota = getCurrentUserProductReviewQuota(pid);
  if (!pid || quota.purchasedCount <= 0) {
    showToast('Bạn chỉ có thể đánh giá sản phẩm sau khi đơn hàng giao thành công và bạn đã bấm "Xác nhận đã nhận hàng"!', 'warning');
    return;
  }
  if (quota.remainingCount <= 0) {
    showToast(`Mỗi lượt mua chỉ được đánh giá 1 lần! Bạn đã đánh giá đủ ${quota.reviewedCount}/${quota.purchasedCount} lượt mua cho giống cây này.`, 'warning');
    return;
  }

  if (!comment) {
    showToast('Vui lòng nhập nhận xét của bạn', 'error');
    return;
  }

  const mediaPayload = custReviewUploadedMedia.map(m => ({ url: m.url, type: m.type }));
  let savedReview = null;
  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/customer/reviews?customer_id=${currentUser.maNguoiDung}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maGiongCay: pid, soSao: selectedRating, noiDung: comment, hinhAnhVideo: mediaPayload })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Không thể gửi đánh giá sản phẩm!', 'error');
        return;
      }
      savedReview = data;
    } catch (e) {
      showToast('Lỗi kết nối khi gửi đánh giá!', 'error');
      return;
    }
  }

  const newRev = savedReview || {
    maDanhGia: Date.now(),
    maGiongCay: pid,
    tenGiongCay: product ? product.tenGiongCay : "Cây giống Hoa Nông Seedlings",
    maNguoiDung: currentUser.maNguoiDung,
    hoTen: currentUser.hoTen || "Khách Hàng",
    soSao: selectedRating,
    noiDung: comment,
    hinhAnhVideo: mediaPayload,
    ngayDanhGia: new Date().toLocaleDateString('vi-VN') + " " + new Date().toLocaleTimeString('vi-VN'),
    phanHoi: null,
    nguoiPhanHoi: null,
    ngayPhanHoi: null
  };

  REVIEWS.unshift(newRev);
  closeCustomerReviewForm();
  if (isApiConnected) {
    await loadProductsFromApi();
  } else {
    renderProducts();
  }
  renderDynamicReviews();
  renderCustomerOrders();
  renderCustomerReviewOrders();
  if (typeof renderSalesReviews === 'function') renderSalesReviews();
  showToast('Cảm ơn bạn đã gửi đánh giá sản phẩm!', 'success');
}

// ================= 3. CHỨC NĂNG TÁC NHÂN C) NHÂN VIÊN BÁN HÀNG =================
function resetSalesOrderFilters() {
  const searchEl = document.getElementById('salesOrderSearchInput');
  const statusEl = document.getElementById('salesOrderStatusFilter');
  const payEl = document.getElementById('salesOrderPaymentFilter');
  if (searchEl) searchEl.value = '';
  if (statusEl) statusEl.value = 'all';
  if (payEl) payEl.value = 'all';
  renderSalesOrders();
}

function renderSalesOrders() {
  const listEl = document.getElementById('salesOrdersList');
  if (!listEl) return;

  const query = (document.getElementById('salesOrderSearchInput')?.value || '').trim().toLowerCase();
  const queryCleanCode = query.replace(/[^a-z0-9]/g, '');
  const statusFilter = document.getElementById('salesOrderStatusFilter')?.value || 'all';
  const paymentFilter = document.getElementById('salesOrderPaymentFilter')?.value || 'all';

  const hasActiveFilter = Boolean(query) || statusFilter !== 'all' || paymentFilter !== 'all';
  const resetBtn = document.getElementById('salesOrderResetFilterBtn');
  if (resetBtn) resetBtn.classList.toggle('hidden', !hasActiveFilter);

  const filteredOrders = ORDERS.filter(o => {
    const normStatus = normalizeOrderStatus(o.trangThai);
    if (statusFilter !== 'all' && normStatus !== statusFilter) return false;

    const isOnline = isOnlinePaymentMethod(o.phuongThucThanhToan);
    const isCancelled = normStatus === 'Đã hủy';
    const isPaymentDone = isOrderPaymentConfirmed(o);

    if (paymentFilter === 'unpaid' && (isPaymentDone || isCancelled)) return false;
    if (paymentFilter === 'paid' && !isPaymentDone) return false;
    if (paymentFilter === 'online' && !isOnline) return false;
    if (paymentFilter === 'cod' && isOnline) return false;

    if (query) {
      const oidRaw = String(o.maDonHang || '').toLowerCase();
      const oidClean = oidRaw.replace(/[^a-z0-9]/g, '');
      const itemsText = Array.isArray(o.chiTietDonHang) ? o.chiTietDonHang.map(it => it.tenGiongCay || '').join(' ').toLowerCase() : '';
      const haystack = `${oidRaw} #${oidRaw} ${o.tenNguoiNhan || ''} ${o.soDienThoai || ''} ${o.diaChi || ''} ${itemsText}`.toLowerCase();
      if (!haystack.includes(query) && (!queryCleanCode || !oidClean.includes(queryCleanCode))) {
        return false;
      }
    }
    return true;
  });

  const countBadge = document.getElementById('salesOrderCountBadge');
  if (countBadge) {
    countBadge.textContent = hasActiveFilter
      ? `(${filteredOrders.length}/${ORDERS.length} đơn hàng)`
      : `(${ORDERS.length} đơn hàng)`;
  }

  if (filteredOrders.length === 0) {
    listEl.innerHTML = `<div class="p-8 text-center text-xs text-slate-400 bg-white rounded-md border border-slate-200">Không tìm thấy đơn hàng nào khớp bộ lọc đang chọn.</div>`;
    return;
  }

  const statusOptions = [
    'Chờ xử lý',
    'Đang vận chuyển',
    'Giao thành công',
    'Đã hủy'
  ];

  listEl.innerHTML = filteredOrders.map(o => {
    const normStatus = normalizeOrderStatus(o.trangThai);
    const itemsSummary = Array.isArray(o.chiTietDonHang) && o.chiTietDonHang.length > 0
      ? o.chiTietDonHang.map(it => `${it.tenGiongCay} ×${it.soLuong}`).join(', ')
      : '';
    const isOnline = isOnlinePaymentMethod(o.phuongThucThanhToan);
    const isCancelled = normStatus === 'Đã hủy';
    const isDelivered = normStatus === 'Giao thành công';
    const isConfirmedReceived = isOrderConfirmedReceived(o);
    const isCodPaid = isOrderCodPaid(o);
    const isPaymentDone = isOrderPaymentConfirmed(o);
    const isPendingQr = isOnline && !isCancelled && !isPaymentDone;
    const isPendingCod = !isOnline && !isCancelled && !isDelivered && !isCodPaid;
    const isCodReadyToComplete = !isOnline && !isCancelled && !isDelivered && isCodPaid;
    const canSelectShipping = normStatus === 'Đang vận chuyển' || !isPendingQr;
    const canSelectDelivered = isDelivered || (isOnline ? isPaymentDone : isCodPaid);
    const pmLabel = isOnline ? 'Chuyển khoản VietQR' : (o.phuongThucThanhToan || 'COD');

    let paymentPill = '';
    if (isCancelled) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">Đã hủy • Khóa cẩm nang</span>`;
    } else if (isDelivered && isConfirmedReceived) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">✓ Khách đã nhận hàng • Đã mở cẩm nang</span>`;
    } else if (isDelivered) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-800">Đã giao • Chờ khách xác nhận nhận hàng</span>`;
    } else if (isCodReadyToComplete) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Đã nhận tiền COD • Chờ bấm Giao thành công</span>`;
    } else if (isPendingQr) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">Chờ thanh toán QR (SePay)</span>`;
    } else if (isPendingCod) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">COD • Chưa nhận tiền</span>`;
    } else if (normStatus === 'Chờ xử lý') {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">✓ Đã thanh toán - Chờ xử lý</span>`;
    } else {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">✓ Đã thanh toán chuyển khoản</span>`;
    }

    return `
      <div class="p-4 rounded-md bg-white border ${(isPendingQr || isPendingCod) ? 'border-amber-200 bg-amber-50/20' : (isCodReadyToComplete ? 'border-emerald-200 bg-emerald-50/15' : 'border-slate-200')} shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div class="space-y-1 flex-1 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono font-extrabold text-brand-800">#${o.maDonHang}</span>
            <span class="text-xs font-bold text-slate-900">• ${o.tenNguoiNhan} (${o.soDienThoai})</span>
            <span class="text-[10px] text-slate-400">${o.ngayDat || ''}</span>
            ${paymentPill}
          </div>
          <p class="text-xs text-slate-500">${o.diaChi}</p>
          ${itemsSummary ? `<p class="text-[11px] text-slate-600 line-clamp-2"><span class="font-semibold text-slate-700">Sản phẩm:</span> ${itemsSummary}</p>` : ''}
          <p class="text-xs font-bold text-brand-700">${formatVND(o.tongTien)} • <span class="text-slate-600 font-semibold">${pmLabel}</span></p>
        </div>

        <div class="w-full sm:w-64 flex flex-col items-stretch gap-2 shrink-0">
          ${isPendingQr ? `
            <div class="w-full px-3 py-1.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold text-center">
              Chờ SePay / Admin đối soát QR
            </div>
          ` : isPendingCod ? `
            <button type="button" onclick="handleSalesConfirmPayment('${o.maDonHang}', true)" class="w-full px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition shadow-sm text-center">
              1. Xác nhận đã nhận tiền (COD)
            </button>
          ` : isCodReadyToComplete ? `
            <button type="button" onclick="handleChangeOrderStatus('${o.maDonHang}', 'Giao thành công')" class="w-full px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm text-center">
              2. Giao hàng thành công
            </button>
          ` : ''}
          <select onchange="handleChangeOrderStatus('${o.maDonHang}', this.value)" class="w-full px-3 py-1.5 rounded border border-slate-200 text-xs font-bold bg-white text-slate-800">
            ${statusOptions.map(st => {
              const lockedShipping = (st === 'Đang vận chuyển' && !canSelectShipping);
              const lockedDelivered = (st === 'Giao thành công' && !canSelectDelivered);
              const isLocked = lockedShipping || lockedDelivered;
              const baseLabel = (st === 'Chờ xử lý' && isOnline && isPaymentDone)
                ? 'Đã thanh toán - Chờ xử lý'
                : st;
              const label = isLocked
                ? `${baseLabel} (Chờ nhận tiền)`
                : baseLabel;
              return `<option value="${st}" ${normStatus === st ? 'selected' : ''} ${isLocked ? 'disabled' : ''}>${label}</option>`;
            }).join('')}
          </select>
        </div>
      </div>
    `;
  }).join('');
}

async function handleSalesConfirmPayment(orderId, isCod = true) {
  if (!isCod) {
    showToast('Nhân viên bán hàng không có quyền xác nhận thủ công đơn chuyển khoản QR. Vui lòng chờ SePay hoặc liên hệ Admin đối soát!', 'warning');
    return;
  }
  const confirmMsg = `Xác nhận đã thu tiền mặt COD cho đơn hàng #${orderId}?\n\nSau khi xác nhận nhận tiền COD, bạn có thể bấm nút hoặc chọn trạng thái "Giao thành công".`;
  if (!confirm(confirmMsg)) return;

  if (isApiConnected) {
    try {
      const actorParam = currentUser?.maNguoiDung ? `?actor_id=${encodeURIComponent(currentUser.maNguoiDung)}` : '';
      const res = await fetch(`${API_BASE}/api/payments/${encodeURIComponent(orderId)}/confirm-manual${actorParam}`, {
        method: 'POST'
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Không thể xác nhận thanh toán!', 'error');
        return;
      }
      showToast(data.message || `Đã xác nhận thanh toán #${orderId}!`, 'success');
      await syncActorsDataFromApi();
      renderSalesOrders();
      renderCustomerOrders();
      renderProducts();
      renderAdminRevenue();
      return;
    } catch (err) {
      showToast('Lỗi kết nối khi xác nhận thanh toán', 'error');
      return;
    }
  }
  const order = ORDERS.find(o => o.maDonHang === orderId);
  if (order) {
    order.daThuTienCod = true;
    order.daXacNhanThanhToan = true;
    order.ghiChu = order.ghiChu ? `${order.ghiChu} | [Đã nhận tiền COD]` : '[Đã nhận tiền COD]';
    renderSalesOrders();
    showToast(`Đã xác nhận nhận tiền COD cho đơn #${orderId}! Bây giờ bạn có thể bấm Giao thành công.`, 'success');
  }
}

async function handleChangeOrderStatus(orderId, newStatus) {
  const order = ORDERS.find(o => o.maDonHang === orderId);
  if (order && (newStatus === 'Đang vận chuyển' || newStatus === 'Giao thành công') && order.trangThai !== newStatus) {
    const isOnline = isOnlinePaymentMethod(order.phuongThucThanhToan);
    if (isOnline && !isOrderPaymentConfirmed(order)) {
      showToast('Đơn chuyển khoản QR chưa được SePay hoặc Admin đối soát xác nhận nhận tiền, chưa thể chuyển sang vận chuyển / giao thành công!', 'warning');
      renderSalesOrders();
      return;
    }
    if (newStatus === 'Giao thành công' && !isOnline && !isOrderCodPaid(order)) {
      showToast('Đơn COD bắt buộc phải bấm "Xác nhận đã nhận tiền (COD)" trước khi chuyển sang "Giao thành công"!', 'warning');
      renderSalesOrders();
      return;
    }
  }

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/sales/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trangThai: newStatus })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Không thể cập nhật trạng thái đơn hàng!', 'error');
        renderSalesOrders();
        return;
      }
      if (data.order && order) {
        Object.assign(order, data.order);
      } else if (order) {
        order.trangThai = newStatus;
      }
    } catch (e) {
      showToast('Lỗi kết nối khi cập nhật trạng thái đơn hàng!', 'error');
      renderSalesOrders();
      return;
    }
  } else if (order) {
    order.trangThai = newStatus;
  }

  showToast(`Đã đổi trạng thái đơn #${orderId} sang '${newStatus}'`, 'info');
  renderSalesOrders();
  renderCustomerOrders();
  renderProducts();
  renderAdminRevenue();
}

function handleSalesCouponTypeChange() {
  const type = document.getElementById('salesCouponType')?.value || 'fixed';
  const label = document.getElementById('salesCouponValueLabel');
  const input = document.getElementById('salesCouponValue');
  if (type === 'percent') {
    if (label) label.innerText = 'Phần trăm giảm (%)';
    if (input) { input.max = 100; input.value = 15; }
  } else {
    if (label) label.innerText = 'Số tiền giảm (đ)';
    if (input) { input.removeAttribute('max'); input.value = 20000; }
  }
}

function editSalesCoupon(code) {
  const c = COUPONS[code];
  if (!c) return;
  const isPercent = Number(c.phanTramGiam || 0) > 0;
  const codeEl = document.getElementById('salesCouponCode');
  const typeEl = document.getElementById('salesCouponType');
  const valEl = document.getElementById('salesCouponValue');
  const qtyEl = document.getElementById('salesCouponQty');
  const minEl = document.getElementById('salesCouponMinOrder');
  const descEl = document.getElementById('salesCouponDesc');
  if (codeEl) codeEl.value = c.maGiamGia || '';
  if (typeEl) typeEl.value = isPercent ? 'percent' : 'fixed';
  handleSalesCouponTypeChange();
  if (valEl) valEl.value = isPercent ? c.phanTramGiam : (c.khuyenMai || c.giamToiDa || 10000);
  if (qtyEl) qtyEl.value = Math.max(1, Number(c.soLuong || 50));
  if (minEl) minEl.value = Math.max(0, Number(c.donToiThieu || 0));
  if (descEl) descEl.value = c.moTa || '';
  codeEl?.focus();
}

function resetSalesCouponFilters() {
  const searchEl = document.getElementById('salesCouponSearchInput');
  const statusEl = document.getElementById('salesCouponStatusFilter');
  const typeEl = document.getElementById('salesCouponTypeFilter');
  if (searchEl) searchEl.value = '';
  if (statusEl) statusEl.value = 'all';
  if (typeEl) typeEl.value = 'all';
  renderSalesCoupons();
}

function renderSalesCoupons() {
  const listEl = document.getElementById('salesCouponsList');
  if (!listEl) return;

  const allCoupons = Object.values(COUPONS);
  const query = (document.getElementById('salesCouponSearchInput')?.value || '').trim().toLowerCase();
  const statusFilter = document.getElementById('salesCouponStatusFilter')?.value || 'all';
  const typeFilter = document.getElementById('salesCouponTypeFilter')?.value || 'all';

  const hasActiveFilter = Boolean(query) || statusFilter !== 'all' || typeFilter !== 'all';
  const resetBtn = document.getElementById('salesCouponResetFilterBtn');
  if (resetBtn) resetBtn.classList.toggle('hidden', !hasActiveFilter);

  const filtered = allCoupons.filter(c => {
    const qtyVal = typeof c.soLuong === 'number' ? c.soLuong : (c.dangHoatDong ? 50 : 0);
    const activeNow = Boolean(c.dangHoatDong) && qtyVal > 0;
    const isPercent = Number(c.phanTramGiam || 0) > 0;
    const minVal = Math.max(0, Number(c.donToiThieu || 0));

    if (statusFilter === 'active' && !activeNow) return false;
    if (statusFilter === 'inactive' && activeNow) return false;

    if (typeFilter === 'percent' && !isPercent) return false;
    if (typeFilter === 'fixed' && isPercent) return false;
    if (typeFilter === 'min_order' && minVal <= 0) return false;

    if (query) {
      const hay = `${c.maGiamGia || ''} ${c.moTa || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const countBadge = document.getElementById('salesCouponCountBadge');
  if (countBadge) {
    countBadge.textContent = hasActiveFilter
      ? `(${filtered.length}/${allCoupons.length} mã)`
      : `(${allCoupons.length} mã)`;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-md border border-dashed border-slate-200">Không tìm thấy thẻ giảm giá nào khớp bộ lọc.</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(c => {
    const discountText = c.phanTramGiam > 0
      ? `Giảm ${c.phanTramGiam}%`
      : `Giảm ${formatVND(c.khuyenMai || c.giamToiDa || 0)}`;
    const qtyVal = typeof c.soLuong === 'number' ? c.soLuong : (c.dangHoatDong ? 50 : 0);
    const minVal = Math.max(0, Number(c.donToiThieu || 0));
    const minLabel = minVal > 0 ? `Đơn từ ${formatVND(minVal)}` : 'Mọi đơn hàng';

    return `
      <div class="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-mono font-extrabold text-sm text-brand-700">${c.maGiamGia}</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded ${c.dangHoatDong ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
              ${c.dangHoatDong ? `Đang bật (${qtyVal} lượt)` : 'Tạm tắt (0 lượt)'}
            </span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded ${minVal > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-200/80 text-slate-600'}">
              ${minLabel}
            </span>
          </div>
          <p class="text-xs text-slate-500 mt-1">${c.moTa || discountText} • <strong class="text-slate-700">${discountText}</strong></p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="editSalesCoupon('${c.maGiamGia}')" class="px-2.5 py-1 rounded text-xs font-bold bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition">
            Sửa
          </button>
          <button onclick="handleToggleCoupon('${c.maGiamGia}')" class="px-3 py-1 rounded text-xs font-bold ${c.dangHoatDong ? 'bg-rose-100 text-rose-800 hover:bg-rose-200' : 'bg-emerald-600 text-white hover:bg-emerald-700'} transition">
            ${c.dangHoatDong ? 'Tắt mã' : 'Bật mã'}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

async function handleToggleCoupon(code) {
  if (COUPONS[code]) {
    COUPONS[code].dangHoatDong = !COUPONS[code].dangHoatDong;
    COUPONS[code].soLuong = COUPONS[code].dangHoatDong ? 50 : 0;

    if (isApiConnected) {
      try {
        const res = await fetch(`${API_BASE}/api/sales/coupons/${encodeURIComponent(code)}/toggle`, { method: 'PUT' });
        if (res.ok) {
          const data = await res.json();
          COUPONS[code].dangHoatDong = data.dangHoatDong;
          if (typeof data.soLuong === 'number') COUPONS[code].soLuong = data.soLuong;
        }
      } catch (e) {}
    }

    renderSalesCoupons();
    showToast(`Đã cập nhật trạng thái voucher ${code}`, 'info');
  }
}

async function handleSalesSaveCoupon() {
  const code = document.getElementById('salesCouponCode').value.trim().toUpperCase();
  const type = document.getElementById('salesCouponType')?.value || 'fixed';
  const rawVal = parseInt(document.getElementById('salesCouponValue')?.value) || 0;
  const qty = Math.max(1, parseInt(document.getElementById('salesCouponQty')?.value) || 50);
  const donToiThieu = Math.max(0, parseInt(document.getElementById('salesCouponMinOrder')?.value) || 0);
  const isPercent = type === 'percent';
  const phanTramGiam = isPercent ? Math.min(100, Math.max(1, rawVal)) : 0;
  const giamToiDa = isPercent ? 0 : Math.max(1000, rawVal);
  const defaultDesc = (isPercent ? `Giảm ${phanTramGiam}%` : `Giảm ${formatVND(giamToiDa)}`) + (donToiThieu > 0 ? ` cho đơn từ ${formatVND(donToiThieu)}` : '');
  const moTa = document.getElementById('salesCouponDesc').value.trim() || defaultDesc;

  if (!code) {
    showToast('Vui lòng nhập mã voucher', 'error');
    return;
  }

  const payload = {
    maGiamGia: code,
    phanTramGiam,
    giamToiDa,
    khuyenMai: isPercent ? phanTramGiam : giamToiDa,
    donToiThieu,
    soLuong: qty,
    dangHoatDong: true,
    moTa
  };

  COUPONS[code] = payload;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/sales/coupons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json();
        if (data.coupon) COUPONS[code] = data.coupon;
      }
    } catch (e) {}
  }

  document.getElementById('salesCouponCode').value = '';
  if (document.getElementById('salesCouponMinOrder')) document.getElementById('salesCouponMinOrder').value = '0';
  document.getElementById('salesCouponDesc').value = '';
  renderSalesCoupons();
  showToast(`Đã lưu voucher ${code} thành công!`, 'success');
}

function resetSalesReviewFilters() {
  const searchEl = document.getElementById('salesReviewSearchInput');
  const replyEl = document.getElementById('salesReviewReplyFilter');
  const ratingEl = document.getElementById('salesReviewRatingFilter');
  const mediaEl = document.getElementById('salesReviewMediaFilter');
  if (searchEl) searchEl.value = '';
  if (replyEl) replyEl.value = 'all';
  if (ratingEl) ratingEl.value = 'all';
  if (mediaEl) mediaEl.value = 'all';
  renderSalesReviews();
}

function renderSalesReviews() {
  const listEl = document.getElementById('salesReviewsManageList');
  if (!listEl) return;

  const query = (document.getElementById('salesReviewSearchInput')?.value || '').trim().toLowerCase();
  const replyFilter = document.getElementById('salesReviewReplyFilter')?.value || 'all';
  const ratingFilter = document.getElementById('salesReviewRatingFilter')?.value || 'all';
  const mediaFilter = document.getElementById('salesReviewMediaFilter')?.value || 'all';

  const hasActiveFilter = Boolean(query) || replyFilter !== 'all' || ratingFilter !== 'all' || mediaFilter !== 'all';
  const resetBtn = document.getElementById('salesReviewResetFilterBtn');
  if (resetBtn) resetBtn.classList.toggle('hidden', !hasActiveFilter);

  const unrepliedTotal = REVIEWS.filter(r => !String(r.phanHoi || '').trim()).length;

  const filtered = REVIEWS.filter(r => {
    const hasReply = Boolean(String(r.phanHoi || '').trim());
    if (replyFilter === 'unreplied' && hasReply) return false;
    if (replyFilter === 'replied' && !hasReply) return false;

    if (ratingFilter !== 'all' && Math.round(Number(r.soSao) || 0) !== Number(ratingFilter)) return false;

    const hasMedia = Array.isArray(r.hinhAnhVideo) && r.hinhAnhVideo.length > 0;
    if (mediaFilter === 'media' && !hasMedia) return false;

    if (query) {
      const hay = `${r.hoTen || ''} ${r.tenGiongCay || ''} ${r.noiDung || ''} ${r.phanHoi || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const statsBadge = document.getElementById('salesReviewStatsBadge');
  if (statsBadge) {
    const countText = hasActiveFilter ? `${filtered.length}/${REVIEWS.length}` : `${REVIEWS.length}`;
    statsBadge.textContent = `(${countText} đánh giá • ${unrepliedTotal} chờ phản hồi)`;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="p-8 text-center text-xs text-slate-400 bg-white rounded-md border border-slate-200">Không tìm thấy đánh giá nào khớp bộ lọc đang chọn.</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(r => {
    const hasReply = Boolean(String(r.phanHoi || '').trim());
    const ratingVal = Math.max(1, Math.min(5, Math.round(Number(r.soSao) || 5)));
    return `
      <div class="p-4 rounded-md bg-white border ${hasReply ? 'border-slate-200' : 'border-amber-200 bg-amber-50/15'} shadow-sm space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-bold text-xs text-slate-900">${r.hoTen} - <span class="text-brand-700">${r.tenGiongCay}</span></span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded ${hasReply ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
              ${hasReply ? '✓ Đã phản hồi' : 'Chờ phản hồi'}
            </span>
            ${r.ngayDanhGia ? `<span class="text-[10px] text-slate-400">${r.ngayDanhGia}</span>` : ''}
          </div>
          <span class="text-amber-400 text-xs font-bold">${'★'.repeat(ratingVal)}<span class="text-slate-300">${'★'.repeat(5 - ratingVal)}</span></span>
        </div>
        <p class="text-xs text-slate-600 bg-slate-50 p-2.5 rounded italic">"${r.noiDung}"</p>
        ${renderReviewMediaHtml(r.hinhAnhVideo)}
        
        <!-- Reply Section -->
        ${hasReply ? `
          <div class="p-2.5 rounded bg-blue-50 border border-blue-100 text-xs text-blue-900">
            <p><strong>${r.nguoiPhanHoi || 'Nhân viên bán hàng'}:</strong> ${r.phanHoi}</p>
            <span class="text-[10px] text-blue-400">${r.ngayPhanHoi || ''}</span>
          </div>
        ` : `
          <div class="flex gap-2 pt-1">
            <input type="text" id="salesReplyInput_${r.maDanhGia}" placeholder="Soạn phản hồi chăm sóc khách hàng..." class="flex-1 px-3 py-1.5 rounded border border-slate-200 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none">
            <button onclick="handleReplyReview(${r.maDanhGia})" class="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded transition">
              Gửi phản hồi
            </button>
          </div>
        `}
      </div>
    `;
  }).join('');
}

async function handleReplyReview(reviewId) {
  const input = document.getElementById(`salesReplyInput_${reviewId}`);
  if (!input) return;
  const phanHoi = input.value.trim();
  if (!phanHoi) {
    showToast('Vui lòng nhập nội dung phản hồi', 'error');
    return;
  }

  const rev = REVIEWS.find(r => r.maDanhGia === reviewId);
  if (rev) {
    const staffName = currentUser?.hoTen || "Lê Văn Bán Hàng";
    rev.phanHoi = phanHoi;
    rev.nguoiPhanHoi = staffName;
    rev.ngayPhanHoi = new Date().toLocaleDateString('vi-VN') + " " + new Date().toLocaleTimeString('vi-VN');

    if (isApiConnected) {
      try {
        await fetch(`${API_BASE}/api/sales/reviews/${reviewId}/reply?staff_name=${encodeURIComponent(staffName)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phanHoi })
        });
      } catch (e) {}
    }

    renderSalesReviews();
    renderDynamicReviews();
    showToast('Đã gửi phản hồi đánh giá thành công!', 'success');
  }
}

// ================= QUẢN LÝ ƯU ĐÃI MÙA GIỐNG (NHÂN VIÊN BÁN HÀNG) =================
let SALES_FLASH_SALE_DATA = null;

async function loadSalesFlashSale(showFeedback = false) {
  if (!isApiConnected) return;
  try {
    const res = await fetch(`${API_BASE}/api/sales/flash-sale`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    SALES_FLASH_SALE_DATA = await res.json();
    renderSalesFlashSale();
    if (showFeedback) {
      showToast('Đã tải cấu hình Ưu đãi mùa giống mới nhất!', 'success');
    }
  } catch (err) {
    console.warn('Could not load sales flash sale:', err);
    if (showFeedback) showToast('Không thể tải dữ liệu Ưu đãi mùa giống', 'error');
  }
}

function _calcDiscountPreview(basePrice, pct) {
  if (basePrice <= 0) return 0;
  const clamped = Math.max(0, Math.min(80, Number(pct) || 0));
  if (clamped <= 0) return basePrice;
  const raw = basePrice * (100 - clamped) / 100;
  const rounded = Math.round(raw / 1000) * 1000;
  return Math.min(basePrice, rounded > 0 ? rounded : Math.max(1000, Math.floor(raw)));
}

function populateSalesFlashSaleProductSelect() {
  const sel = document.getElementById('salesFsProductSelect');
  if (!sel) return;
  const prev = sel.value;
  const sortedProds = [...(PRODUCTS || [])].sort((a, b) => {
    const sa = Number(a.soLuongTon || 0) > 0 ? 0 : 1;
    const sb = Number(b.soLuongTon || 0) > 0 ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return String(a.tenGiongCay || '').localeCompare(String(b.tenGiongCay || ''), 'vi');
  });
  sel.innerHTML = `<option value="">-- Chọn giống cây --</option>` + sortedProds.map(p => {
    const baseP = Number(p.giaGoc || p.donGia || 0);
    const st = Number(p.soLuongTon || 0);
    const label = `${p.tenGiongCay} • Giá gốc ${formatVND(baseP)} (${st > 0 ? `Còn ${st} bầu` : 'Tạm hết đợt'})`;
    return `<option value="${p.maGiongCay}" data-base-price="${baseP}" data-stock="${st}">${escGuideHtml(label)}</option>`;
  }).join('');
  if (prev && sortedProds.some(p => String(p.maGiongCay) === String(prev))) {
    sel.value = prev;
  }
  updateSalesFlashSalePricePreview();
}

function updateSalesFlashSalePricePreview() {
  const box = document.getElementById('salesFsPricePreviewBox');
  const sel = document.getElementById('salesFsProductSelect');
  const pct = Number(document.getElementById('salesFsDiscountPct')?.value || 0);
  if (!box || !sel) return;
  const opt = sel.options[sel.selectedIndex];
  const pid = sel.value;
  if (!pid || !opt) {
    box.innerHTML = 'Chọn giống cây để xem trước giá sau giảm.';
    return;
  }
  const basePrice = Number(opt.getAttribute('data-base-price') || 0);
  const stock = Number(opt.getAttribute('data-stock') || 0);
  if (basePrice <= 0) {
    box.innerHTML = `<span class="text-amber-800 font-semibold">Giống cây này chưa có đơn giá mở bán (chưa có đợt thu hoạch).</span>`;
    return;
  }
  const salePrice = _calcDiscountPreview(basePrice, pct);
  const saved = Math.max(0, basePrice - salePrice);
  box.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span>Giá gốc: <strong class="line-through text-slate-500">${formatVND(basePrice)}</strong> → Giá ưu đãi: <strong class="text-rose-600 text-sm">${formatVND(salePrice)}</strong></span>
      <span class="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">Tiết kiệm ${formatVND(saved)} (-${pct}%)</span>
    </div>
    ${stock <= 0 ? '<p class="text-[10.5px] text-amber-700 mt-1">Lưu ý: Giống này hiện tạm hết đợt, giá ưu đãi sẽ tự kích hoạt ngay khi có đợt mới mở bán.</p>' : ''}
  `;
}

function renderSalesFlashSale() {
  const data = SALES_FLASH_SALE_DATA;
  if (!data) return;

  const pillEl = document.getElementById('salesFlashSaleStatusPill');
  const toggleBtn = document.getElementById('salesFlashSaleQuickToggleBtn');
  if (pillEl) {
    if (data.dangHoatDong) {
      pillEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200';
      pillEl.innerText = 'Đang diễn ra';
    } else if (data.trangThai === 'TamDung') {
      pillEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200';
      pillEl.innerText = 'Đang tạm dừng';
    } else if (data.daHetHan) {
      pillEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700 border border-slate-300';
      pillEl.innerText = 'Đã hết thời gian khuyến mãi';
    } else if (data.sapDienRa) {
      pillEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200';
      pillEl.innerText = 'Sắp diễn ra theo lịch';
    } else {
      pillEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200';
      pillEl.innerText = 'Chưa kích hoạt';
    }
  }
  if (toggleBtn) {
    const isRunning = data.trangThai === 'DangDienRa';
    toggleBtn.innerText = isRunning ? 'Tạm dừng ưu đãi' : 'Kích hoạt ưu đãi';
    toggleBtn.className = isRunning
      ? 'px-3.5 py-2 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-bold transition'
      : 'px-3.5 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition';
  }

  const titleEl = document.getElementById('salesFsTitle');
  const descEl = document.getElementById('salesFsDesc');
  const startEl = document.getElementById('salesFsStartAt');
  const endEl = document.getElementById('salesFsEndAt');
  const statusEl = document.getElementById('salesFsStatus');
  if (titleEl) titleEl.value = data.tenChuongTrinh || '';
  if (descEl) descEl.value = data.moTa || '';
  if (startEl) startEl.value = data.ngayBatDau || '';
  if (endEl) endEl.value = data.ngayKetThuc || '';
  if (statusEl) statusEl.value = data.trangThai || 'DangDienRa';

  populateSalesFlashSaleProductSelect();
  renderSalesFlashSaleItems();
}

function renderSalesFlashSaleItems() {
  const listEl = document.getElementById('salesFlashSaleItemsList');
  const badgeEl = document.getElementById('salesFsItemsCountBadge');
  if (!listEl || !SALES_FLASH_SALE_DATA) return;

  const allItems = SALES_FLASH_SALE_DATA.danhSachSanPham || [];
  const q = (document.getElementById('salesFsSearchInput')?.value || '').trim().toLowerCase();
  const filtered = q
    ? allItems.filter(it => `${it.tenGiongCay || ''} ${it.tenDanhMuc || ''}`.toLowerCase().includes(q))
    : allItems;

  if (badgeEl) {
    badgeEl.textContent = q ? `(${filtered.length}/${allItems.length} giống)` : `(${allItems.length} giống)`;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-md border border-dashed border-slate-200">${allItems.length === 0 ? 'Chưa có giống cây nào trong chương trình Ưu đãi mùa giống. Hãy thêm ở cột bên trái!' : 'Không tìm thấy giống cây nào khớp từ khóa.'}</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(it => {
    const quota = Math.max(1, Number(it.soLuongUuDai || 50));
    const sold = Math.min(quota, Math.max(0, Number(it.soLuongDaBan || 0)));
    const pctSold = Math.min(100, Math.round((sold / quota) * 100));
    const stock = Number(it.soLuongTon || 0);
    return `
      <div class="p-3 rounded-md bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0 flex-1">
          <img src="${it.hinhAnh}" alt="${escGuideHtml(it.tenGiongCay)}" onerror="this.onerror=null;this.src='/static/images/hoanong-placeholder.svg'" class="w-12 h-12 rounded object-cover border border-slate-200 bg-white shrink-0">
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-bold text-xs text-slate-900 truncate">${escGuideHtml(it.tenGiongCay)}</span>
              <span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-600 text-white">-${it.phanTramGiam}%</span>
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${stock > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                ${stock > 0 ? `Kho: ${stock} bầu` : 'Tạm hết đợt'}
              </span>
            </div>
            <p class="text-xs">
              <strong class="text-rose-600">${formatVND(it.giaUuDai)}</strong>
              <span class="text-[11px] text-slate-400 line-through ml-1">${formatVND(it.giaGoc)}</span>
              <span class="text-[11px] text-slate-500 ml-2">• Đã bán ưu đãi: <strong>${sold}/${quota}</strong> suất (${pctSold}%)</span>
            </p>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="editSalesFlashSaleItem(${it.maGiongCay}, ${it.phanTramGiam}, ${it.soLuongUuDai})" class="px-2.5 py-1.5 rounded bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 text-xs font-bold transition flex items-center gap-1">
            <i class="fa-solid fa-pen text-[10px]"></i> Sửa
          </button>
          <button type="button" onclick="handleDeleteSalesFlashSaleItem(${it.maGiongCay}, '${escGuideHtml(it.tenGiongCay).replace(/'/g, '')}')" class="px-2.5 py-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition flex items-center gap-1">
            <i class="fa-solid fa-trash-can text-[10px]"></i> Gỡ
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function editSalesFlashSaleItem(productId, discountPercent, quota) {
  const sel = document.getElementById('salesFsProductSelect');
  const pctEl = document.getElementById('salesFsDiscountPct');
  const qEl = document.getElementById('salesFsQuota');
  if (sel) sel.value = String(productId);
  if (pctEl) pctEl.value = String(discountPercent);
  if (qEl) qEl.value = String(quota);
  updateSalesFlashSalePricePreview();
  pctEl?.focus();
}

async function handleSaveSalesFlashSaleCampaign(e) {
  if (e) e.preventDefault();
  const payload = {
    tenChuongTrinh: (document.getElementById('salesFsTitle')?.value || '').trim(),
    moTa: (document.getElementById('salesFsDesc')?.value || '').trim(),
    ngayBatDau: document.getElementById('salesFsStartAt')?.value || '',
    ngayKetThuc: document.getElementById('salesFsEndAt')?.value || '',
    trangThai: document.getElementById('salesFsStatus')?.value || 'DangDienRa'
  };
  if (!payload.tenChuongTrinh || !payload.ngayBatDau || !payload.ngayKetThuc) {
    showToast('Vui lòng nhập đầy đủ tên chương trình và khung thời gian!', 'error');
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/api/sales/flash-sale`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.detail || 'Không thể lưu cấu hình Ưu đãi mùa giống!', 'error');
      return;
    }
    SALES_FLASH_SALE_DATA = data.campaign;
    renderSalesFlashSale();
    await loadProductsFromApi();
    showToast(data.message || 'Đã lưu cấu hình Ưu đãi mùa giống!', 'success');
  } catch (err) {
    showToast('Lỗi kết nối khi lưu cấu hình ưu đãi', 'error');
  }
}

async function handleToggleSalesFlashSaleStatus() {
  if (!SALES_FLASH_SALE_DATA) await loadSalesFlashSale(false);
  if (!SALES_FLASH_SALE_DATA) return;
  const nextStatus = SALES_FLASH_SALE_DATA.trangThai === 'DangDienRa' ? 'TamDung' : 'DangDienRa';
  const statusSel = document.getElementById('salesFsStatus');
  if (statusSel) statusSel.value = nextStatus;
  await handleSaveSalesFlashSaleCampaign(null);
}

async function handleSaveSalesFlashSaleItem(e) {
  if (e) e.preventDefault();
  const maGiongCay = parseInt(document.getElementById('salesFsProductSelect')?.value || '0', 10);
  const phanTramGiam = parseInt(document.getElementById('salesFsDiscountPct')?.value || '0', 10);
  const soLuongUuDai = parseInt(document.getElementById('salesFsQuota')?.value || '50', 10);
  if (!maGiongCay) {
    showToast('Vui lòng chọn giống cây cần thêm vào Ưu đãi mùa giống!', 'error');
    return;
  }
  if (phanTramGiam < 5 || phanTramGiam > 80) {
    showToast('Mức giảm giá phải nằm trong khoảng từ 5% đến 80%!', 'error');
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/api/sales/flash-sale/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maGiongCay, phanTramGiam, soLuongUuDai: Math.max(1, soLuongUuDai) })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.detail || 'Không thể lưu giống cây vào chương trình ưu đãi!', 'error');
      return;
    }
    SALES_FLASH_SALE_DATA = data.campaign;
    renderSalesFlashSale();
    await loadProductsFromApi();
    showToast(data.message || 'Đã cập nhật giống cây ưu đãi!', 'success');
  } catch (err) {
    showToast('Lỗi kết nối khi lưu giống cây ưu đãi', 'error');
  }
}

async function handleDeleteSalesFlashSaleItem(productId, name) {
  if (!confirm(`Gỡ "${name}" khỏi chương trình Ưu đãi mùa giống? Giá bán sẽ trở về giá gốc ngay lập tức.`)) return;
  try {
    const res = await fetch(`${API_BASE}/api/sales/flash-sale/items/${encodeURIComponent(productId)}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.detail || 'Không thể gỡ sản phẩm khỏi ưu đãi!', 'error');
      return;
    }
    SALES_FLASH_SALE_DATA = data.campaign;
    renderSalesFlashSale();
    await loadProductsFromApi();
    showToast(data.message || 'Đã gỡ sản phẩm khỏi chương trình ưu đãi!', 'info');
  } catch (err) {
    showToast('Lỗi kết nối khi gỡ sản phẩm ưu đãi', 'error');
  }
}
