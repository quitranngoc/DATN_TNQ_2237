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
    const returnStatus = o.trangThaiTraHang || 'Khong';
    const refundStatus = o.trangThaiHoanTien || 'ChuaHoan';
    const hasReturnRequest = returnStatus === 'YeuCauTraHang' || returnStatus === 'DaNhanHangHoan';
    const isReturnCompleted = returnStatus === 'DaNhanHangHoan' && refundStatus === 'DaHoan' && isCancelled;
    const returnReason = (o.lyDoTraHang || '').trim();
    const isShipping = normStatus === 'Đang vận chuyển';
    const isOnline = isOnlinePaymentMethod(o.phuongThucThanhToan);
    const isPaymentDone = isOrderPaymentConfirmed(o);
    const isWaitingPayment = isOnline && !isCancelled && !isDelivered && !isPaymentDone;
    const isPaidPendingProcess = isOnline && !isCancelled && normStatus === 'Chờ xử lý' && isPaymentDone;
    const displayStatusLabel = isReturnCompleted
      ? 'Đã trả hàng & hoàn tiền (Đã hủy)'
      : hasReturnRequest
        ? (returnStatus === 'DaNhanHangHoan' ? 'Đã nhận đơn hoàn trả' : 'Đang yêu cầu trả hàng')
        : (isDelivered && isConfirmedReceived)
          ? 'Đã hoàn thành'
          : isPaidPendingProcess
            ? 'Đã thanh toán - Chờ xử lý'
            : (isWaitingPayment ? 'Chờ thanh toán QR' : normStatus);
    const isGuideUnlocked = isOrderGuideUnlocked(o);
    const lockReason = getOrderGuideLockReason(o);

    let statusBadgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
    let statusIcon = 'fa-clock';
    if (hasReturnRequest) {
      statusBadgeClass = returnStatus === 'DaNhanHangHoan'
        ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
        : 'bg-orange-100 text-orange-800 border-orange-200';
      statusIcon = 'fa-rotate-left';
    } else if (isDelivered) {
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
    if (hasReturnRequest) {
      const retText = isReturnCompleted
        ? 'Shop đã <strong>nhận được đơn hoàn trả</strong> và <strong>đã hoàn tiền</strong> — đơn hàng đã được hủy để hoàn số lượng giống về kho.'
        : returnStatus === 'DaNhanHangHoan'
          ? 'Nhân viên bán hàng đã xác nhận <strong>nhận được đơn hoàn trả</strong>.'
          : 'Đã gửi yêu cầu <strong>Trả hàng / Hoàn tiền</strong> — đang chờ người bán xác nhận nhận lại hàng.';
      const refBadge = refundStatus === 'DaHoan'
        ? '<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[11px]">✓ Đã hoàn tiền</span>'
        : '<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[11px]">Chưa hoàn tiền</span>';
      noticeBannerHtml = `
        <div class="p-3 rounded-md bg-orange-50/90 border border-orange-200 text-orange-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="space-y-0.5">
            <p>${retText}</p>
            ${returnReason ? `<p class="text-[11px] text-orange-800">Lý do: <em>"${escGuideHtml(returnReason)}"</em></p>` : ''}
          </div>
          <div class="flex items-center gap-2 shrink-0">${refBadge}</div>
        </div>
      `;
    } else if (isCancelled) {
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
      <div class="p-3.5 rounded-md bg-white border ${isCancelled ? 'border-slate-200 opacity-90' : 'border-slate-200/90 shadow-2xs hover:border-emerald-200'} transition space-y-2.5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between pb-2.5 border-b border-slate-100 gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-mono font-extrabold text-sm text-brand-800">#${o.maDonHang}</span>
            <span class="text-[11px] text-slate-400">• ${o.ngayDat}</span>
            <span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${statusBadgeClass}">
              ${displayStatusLabel}
            </span>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            ${(isDelivered && !isConfirmedReceived) ? `
              <button onclick="handleConfirmOrderReceived('${o.maDonHang}')" class="px-2.5 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded transition flex items-center gap-1 shadow-2xs">
                Xác nhận đã nhận hàng
              </button>
            ` : ''}
            ${isConfirmedReceived && !hasReturnRequest ? `
              <button type="button" onclick="handleRequestOrderReturn('${o.maDonHang}')" class="px-2.5 py-1 text-[11px] font-bold text-orange-700 hover:text-white bg-orange-50 hover:bg-orange-600 border border-orange-300 rounded transition flex items-center gap-1" title="Gửi yêu cầu trả hàng / hoàn tiền">
                <i class="fa-solid fa-rotate-left text-[10px]"></i> Trả hàng / Hoàn tiền
              </button>
            ` : ''}
            ${hasReturnRequest ? `
              <span class="inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-bold ${refundStatus === 'DaHoan' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-800 border border-amber-200'}">
                ${refundStatus === 'DaHoan' ? '✓ Đã hoàn tiền' : 'Chưa hoàn tiền'}
              </span>
            ` : ''}
            ${isWaitingPayment ? `
              <button onclick="reopenOrderQrPayment('${o.maDonHang}')" class="px-2.5 py-1 text-[11px] font-bold bg-pink-600 hover:bg-pink-700 text-white rounded transition shadow-2xs">
                Quét QR Thanh Toán
              </button>
            ` : ''}
            ${(!isDelivered && !isCancelled) ? `
              <button onclick="handleCustomerCancelOrder('${o.maDonHang}')" class="px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded transition">
                Hủy đơn
              </button>
            ` : ''}
            ${isCancelled ? `
              <button type="button" onclick="reorderCancelledOrder('${o.maDonHang}')" class="px-2.5 py-1 text-[11px] font-bold bg-brand-600 hover:bg-brand-700 text-white rounded transition shadow-2xs">
                Đặt lại đơn
              </button>
            ` : ''}
            <button type="button" onclick="openCustomerChatWidget('${o.maDonHang}')" class="px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:text-white bg-blue-50 hover:bg-blue-600 border border-blue-200 rounded transition flex items-center gap-1" title="Nhắn tin cho người bán về đơn này">
              <i class="fa-solid fa-comments text-[10px]"></i> Chat shop
            </button>
          </div>
        </div>

        ${noticeBannerHtml}

        <div class="divide-y divide-slate-100 border border-slate-100 rounded overflow-hidden">
          ${(o.chiTietDonHang || []).map(item => {
            const itemThumb = _resolveOrderItemThumb(item);
            return `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3 py-2 ${!isGuideUnlocked ? 'bg-slate-50/70' : 'bg-emerald-50/20 hover:bg-emerald-50/40'} transition">
              <div class="flex items-center gap-2.5 min-w-0">
                <img src="${itemThumb}" alt="${escGuideHtml(item.tenGiongCay || 'Cây giống')}" onerror="this.onerror=null;this.src='/static/images/hoanong-placeholder.svg'" class="w-11 h-11 rounded object-cover border border-slate-200 bg-white shrink-0">
                <div class="min-w-0">
                  <h5 class="text-xs font-bold text-slate-900 truncate">${item.tenGiongCay}</h5>
                  <p class="text-[11px] text-slate-500">SL: <strong class="text-slate-800">×${item.soLuong}</strong> • Đơn giá: ${formatVND(item.donGia)}</p>
                </div>
              </div>

              <div class="shrink-0 flex flex-wrap items-center gap-1.5">
                ${isConfirmedReceived ? (() => {
                  const alreadyReviewed = hasCurrentUserReviewedProduct(item.maGiongCay);
                  return `
                    <button onclick="openProductReviewFromOrder(${item.maGiongCay})" class="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded ${alreadyReviewed ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300' : 'bg-amber-500 hover:bg-amber-600 text-slate-950'} text-[11px] font-bold transition">
                      ${alreadyReviewed ? 'Đã đánh giá' : 'Đánh giá'}
                    </button>
                  `;
                })() : ''}
                ${isGuideUnlocked ? `
                  <button onclick="viewOrderPlantGuide(${item.maGiongCay}, '${o.maDonHang}')" class="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition">
                    <i class="fa-solid fa-book-open text-amber-300 text-[10px]"></i> Cẩm nang
                  </button>
                ` : isCancelled ? `
                  <button onclick="handleBlockedGuideClick('${o.maDonHang}', '${item.tenGiongCay}', 'cancelled')" class="inline-flex items-center px-2.5 py-1 rounded bg-slate-200 text-slate-500 text-[11px] font-semibold">
                    Đã khóa cẩm nang
                  </button>
                ` : lockReason === 'awaiting_confirm_received' ? `
                  <button onclick="handleBlockedGuideClick('${o.maDonHang}', '${item.tenGiongCay}', 'awaiting_confirm_received')" class="inline-flex items-center px-2.5 py-1 rounded bg-emerald-100 text-emerald-900 hover:bg-emerald-200 text-[11px] font-semibold border border-emerald-300 transition">
                    Xác nhận nhận để mở
                  </button>
                ` : lockReason === 'unpaid_qr' ? `
                  <button onclick="handleBlockedGuideClick('${o.maDonHang}', '${item.tenGiongCay}', 'unpaid_qr')" class="inline-flex items-center px-2.5 py-1 rounded bg-amber-100 text-amber-900 text-[11px] font-semibold border border-amber-300">
                    Chờ TT QR
                  </button>
                ` : `
                  <button onclick="handleBlockedGuideClick('${o.maDonHang}', '${item.tenGiongCay}', 'not_delivered')" class="inline-flex items-center px-2.5 py-1 rounded bg-amber-100 text-amber-900 text-[11px] font-semibold border border-amber-300">
                    Chờ giao &amp; nhận
                  </button>
                `}
              </div>
            </div>
          `;
          }).join('')}
        </div>

        <div class="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-500 gap-1.5">
          <div class="truncate">
            <span class="text-slate-700">${o.diaChi}</span> • <span class="font-semibold text-slate-700">${o.phuongThucThanhToan}</span>${o.ghiChu ? ` • <span class="italic">"${o.ghiChu}"</span>` : ''}
          </div>
          <div class="shrink-0 flex items-center gap-1.5">
            <span class="text-slate-400">Tổng:</span>
            <span class="font-extrabold text-brand-700 text-sm">${formatVND(o.tongTien)}</span>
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

  const confirmCancel = await showDeleteConfirmModal({
    title: 'Xác nhận hủy đơn hàng?',
    targetLabel: `Đơn hàng #${orderId}`,
    targetMeta: `Tổng tiền: ${formatVND(order.tongTien || 0)}`,
    warnings: [
      'Sau khi hủy đơn, số lượng cây giống sẽ được hoàn về kho.',
      'Cẩm nang gieo trồng chuyên sâu của các giống cây trong đơn sẽ bị khóa ngay lập tức.'
    ],
    confirmText: 'Xác nhận hủy đơn'
  });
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

  const ok = await showDeleteConfirmModal({
    title: 'Xác nhận đã nhận đủ cây giống?',
    targetLabel: `Đơn hàng #${orderId}`,
    targetMeta: `Tổng tiền: ${formatVND(order.tongTien || 0)}`,
    warnings: [
      'Cẩm nang gieo trồng và chức năng Đánh giá sẽ mở khóa ngay cho tất cả giống cây trong đơn này.',
      'Sau khi xác nhận nhận hàng, đơn không thể hủy trực tiếp (nếu có sự cố bạn có thể chọn Trả hàng / Hoàn tiền).'
    ],
    confirmText: 'Tôi đã nhận hàng'
  });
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

async function handleRequestOrderReturn(orderId) {
  if (!currentUser) return;
  const order = ORDERS.find(o => o.maDonHang === orderId && String(o.maNguoiDung) === String(currentUser.maNguoiDung));
  if (!order) return;

  if (!isOrderConfirmedReceived(order)) {
    showToast('Chỉ có thể yêu cầu trả hàng / hoàn tiền sau khi đơn đã giao và bạn đã xác nhận nhận hàng!', 'warning');
    return;
  }

  const reason = prompt(`Nhập lý do yêu cầu Trả hàng / Hoàn tiền cho đơn #${orderId} (VD: Cây giống bị gãy, héo, giao nhầm giống...):`);
  if (reason === null) return;
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    showToast('Vui lòng nhập lý do trả hàng (ít nhất 3 ký tự)!', 'error');
    return;
  }

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/customer/orders/${encodeURIComponent(orderId)}/return-request?customer_id=${currentUser.maNguoiDung}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lyDoTraHang: cleanReason })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Không thể gửi yêu cầu trả hàng / hoàn tiền!', 'error');
        return;
      }
      if (data.order) {
        const idx = ORDERS.findIndex(o => o.maDonHang === data.order.maDonHang);
        if (idx > -1) ORDERS[idx] = data.order;
      }
      showToast(data.message || `Đã gửi yêu cầu trả hàng cho đơn #${orderId}!`, 'success');
    } catch (err) {
      showToast('Lỗi kết nối khi gửi yêu cầu trả hàng / hoàn tiền', 'error');
      return;
    }
  } else {
    order.trangThaiTraHang = 'YeuCauTraHang';
    order.trangThaiHoanTien = 'ChuaHoan';
    order.lyDoTraHang = cleanReason;
    showToast(`Đã gửi yêu cầu trả hàng cho đơn #${orderId}!`, 'success');
  }

  renderCustomerOrders();
  if (typeof renderSalesOrders === 'function') renderSalesOrders();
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
      btn.className = 'px-2.5 py-1.5 rounded text-xs font-bold bg-brand-600 text-white shadow-2xs transition whitespace-nowrap';
    } else {
      btn.className = 'px-2.5 py-1.5 rounded text-xs font-bold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition whitespace-nowrap';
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
      <tr>
        <td colspan="4" class="p-8 text-center text-xs font-semibold text-slate-500">
          Vui lòng đăng nhập để xem và gửi đánh giá cho các đơn hàng đã mua.
        </td>
      </tr>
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

  const flatRows = [];
  filtered.forEach(entry => {
    const { order: o, isDelivered, isConfirmed, itemsWithState } = entry;
    itemsWithState.forEach(x => {
      if (custReviewFilter === 'unreviewed' && x.reviewed) return;
      if (custReviewFilter === 'reviewed' && !x.reviewed) return;
      flatRows.push({ order: o, isDelivered, isConfirmed, ...x });
    });
  });

  if (custReviewFilter === 'all') {
    flatRows.sort((a, b) => Number(a.reviewed) - Number(b.reviewed));
  }

  if (flatRows.length === 0) {
    listEl.innerHTML = `
      <tr>
        <td colspan="4" class="p-8 text-center text-xs text-slate-500">
          <div class="font-bold text-slate-600">${
            custReviewFilter === 'unreviewed'
              ? 'Bạn đã đánh giá hết các đơn hàng đủ điều kiện!'
              : custReviewFilter === 'reviewed'
                ? 'Bạn chưa gửi đánh giá nào.'
                : 'Bạn chưa có đơn hàng nào để đánh giá.'
          }</div>
          <div class="text-[11px] text-slate-400 mt-1">Đơn hàng sau khi giao thành công và bấm "Xác nhận đã nhận hàng" sẽ hiển thị nút Đánh giá tại đây.</div>
        </td>
      </tr>
    `;
    return;
  }

  listEl.innerHTML = flatRows.map(({ order: o, isDelivered, isConfirmed, item, review, reviewed }) => {
    const prodObj = PRODUCTS.find(p => Number(p.maGiongCay) === Number(item.maGiongCay));
    const thumb = prodObj?.hinhAnh || item.hinhAnh || '/static/images/hoanong-placeholder.svg';
    const mediaCount = Array.isArray(review?.hinhAnhVideo) ? review.hinhAnhVideo.length : 0;

    let statusHtml = '';
    let actionHtml = '';
    if (reviewed) {
      statusHtml = `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-bold">✓ Đã đánh giá (${review.soSao}.0★${mediaCount > 0 ? ` • ${mediaCount} tệp` : ''})</span>`;
      actionHtml = `
        <button type="button" onclick="openCustomerReviewViewer(${item.maGiongCay}, '${escGuideHtml(o.maDonHang)}')" class="px-2.5 py-1 rounded bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold transition inline-flex items-center gap-1 whitespace-nowrap">
          <i class="fa-regular fa-eye"></i> Xem
        </button>
      `;
    } else if (isConfirmed) {
      statusHtml = `<span class="inline-block px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-bold">Chưa đánh giá</span>`;
      actionHtml = `
        <button type="button" onclick="openCustomerReviewForm(${item.maGiongCay}, '${escGuideHtml(o.maDonHang)}')" class="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold transition whitespace-nowrap">
          Đánh giá
        </button>
      `;
    } else if (isDelivered && !isConfirmed) {
      statusHtml = `<span class="inline-block px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 text-[10.5px] font-bold">Chờ xác nhận nhận</span>`;
      actionHtml = `
        <button type="button" onclick="handleConfirmOrderReceived('${escGuideHtml(o.maDonHang)}')" class="px-2.5 py-1 rounded bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold transition whitespace-nowrap">
          Xác nhận đã nhận
        </button>
      `;
    } else {
      statusHtml = `<span class="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[10.5px] font-bold">${escGuideHtml(o.trangThai)}</span>`;
      actionHtml = `<span class="text-[11px] text-slate-400 italic">Chờ nhận hàng</span>`;
    }

    return `
      <tr class="transition align-middle">
        <td class="px-3 py-2.5 whitespace-nowrap">
          <div class="font-mono font-extrabold text-slate-900">#${escGuideHtml(o.maDonHang)}</div>
          <div class="text-[10.5px] text-slate-400">${escGuideHtml(o.ngayDat || '')} • <span class="font-semibold text-brand-700">${formatVND(o.tongTien)}</span></div>
        </td>
        <td class="px-3 py-2.5">
          <div class="inline-flex items-center gap-2.5 min-w-0 text-left max-w-full">
            <img src="${escGuideHtml(thumb)}" alt="${escGuideHtml(item.tenGiongCay)}" class="w-10 h-10 rounded object-cover border border-slate-200 shrink-0" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
            <div class="min-w-0">
              <div class="font-bold text-slate-900 truncate max-w-[260px]">${escGuideHtml(item.tenGiongCay)}</div>
              <div class="text-[11px] text-slate-500">SL: <strong>×${item.soLuong || 1}</strong> • ${formatVND(item.donGia)}</div>
              ${reviewed && review?.noiDung ? `<p class="text-[11px] text-slate-500 italic line-clamp-1 mt-0.5">"${escGuideHtml(review.noiDung)}"</p>` : ''}
            </div>
          </div>
        </td>
        <td class="px-3 py-2.5 whitespace-nowrap">${statusHtml}</td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">${actionHtml}</td>
      </tr>
    `;
  }).join('');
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
  if (!pid || quota.soLuotDaMua <= 0) {
    showToast('Bạn chỉ có thể đánh giá sản phẩm sau khi đơn hàng giao thành công và bạn đã bấm "Xác nhận đã nhận hàng"!', 'warning');
    return;
  }
  if (quota.soLuotConLai <= 0) {
    showToast(`Mỗi lượt mua chỉ được đánh giá 1 lần! Bạn đã đánh giá đủ ${quota.soLuotDaDanhGia}/${quota.soLuotDaMua} lượt mua cho giống cây này.`, 'warning');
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

