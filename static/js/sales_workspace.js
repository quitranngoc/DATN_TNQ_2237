// ============================================================================
// SALES WORKSPACE: Không gian Nhân viên bán hàng (Đơn hàng, Mã giảm giá, Ưu đãi, Đánh giá)
// ============================================================================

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

