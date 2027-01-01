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
    const hasRet = o.trangThaiTraHang === 'YeuCauTraHang' || o.trangThaiTraHang === 'DaNhanHangHoan';
    if (statusFilter === 'Trả hàng / Hoàn tiền') {
      if (!hasRet) return false;
    } else if (statusFilter !== 'all' && normStatus !== statusFilter) {
      return false;
    }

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
    listEl.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-xs text-slate-400">Không tìm thấy đơn hàng nào khớp bộ lọc đang chọn.</td></tr>`;
    return;
  }

  const statusOptions = [
    'Chờ xử lý',
    'Đang vận chuyển',
    'Giao thành công',
    'Đã hủy'
  ];

  const _orderPriority = (o) => {
    const st = normalizeOrderStatus(o.trangThai);
    const ret = o.trangThaiTraHang || 'Khong';
    const ref = o.trangThaiHoanTien || 'ChuaHoan';
    const hasRet = ret === 'YeuCauTraHang' || ret === 'DaNhanHangHoan';
    const retDone = ret === 'DaNhanHangHoan' && ref === 'DaHoan' && st === 'Đã hủy';
    if (hasRet && !retDone) return 0;
    if (st === 'Chờ xử lý') return 1;
    if (st === 'Đang vận chuyển') return 2;
    if (st === 'Giao thành công' && !isOrderConfirmedReceived(o)) return 3;
    if (st === 'Giao thành công' && isOrderConfirmedReceived(o)) return 4;
    if (retDone) return 5;
    return 6;
  };
  const _orderNumId = (o) => parseInt(String(o.maDonHang || '').replace(/\D+/g, ''), 10) || 0;
  const sortedOrders = [...filteredOrders].sort((a, b) => {
    const diff = _orderPriority(a) - _orderPriority(b);
    if (diff !== 0) return diff;
    return _orderNumId(b) - _orderNumId(a);
  });

  const _pill = (label, dotCls, boxCls) =>
    `<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${boxCls}"><span class="w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}"></span>${label}</span>`;

  listEl.innerHTML = sortedOrders.map(o => {
    const normStatus = normalizeOrderStatus(o.trangThai);
    const itemsSummary = Array.isArray(o.chiTietDonHang) && o.chiTietDonHang.length > 0
      ? o.chiTietDonHang.map(it => `${it.tenGiongCay} ×${it.soLuong}`).join(', ')
      : '—';
    const isOnline = isOnlinePaymentMethod(o.phuongThucThanhToan);
    const isCancelled = normStatus === 'Đã hủy';
    const isDelivered = normStatus === 'Giao thành công';
    const isConfirmedReceived = isOrderConfirmedReceived(o);
    const returnStatus = o.trangThaiTraHang || 'Khong';
    const refundStatus = o.trangThaiHoanTien || 'ChuaHoan';
    const hasReturnRequest = returnStatus === 'YeuCauTraHang' || returnStatus === 'DaNhanHangHoan';
    const isReturnCompleted = returnStatus === 'DaNhanHangHoan' && refundStatus === 'DaHoan' && isCancelled;
    const returnReason = (o.lyDoTraHang || '').trim();
    const isBothConfirmed = isDelivered && isConfirmedReceived;
    const isCodPaid = isOrderCodPaid(o);
    const isPaymentDone = isOrderPaymentConfirmed(o);
    const isPendingQr = isOnline && !isCancelled && !isPaymentDone;
    const isPendingCod = !isOnline && !isCancelled && !isDelivered && !isCodPaid;
    const isCodReadyToComplete = !isOnline && !isCancelled && !isDelivered && isCodPaid;
    const canSelectShipping = normStatus === 'Đang vận chuyển' || !isPendingQr;
    const canSelectDelivered = isDelivered || (isOnline ? isPaymentDone : isCodPaid);
    const pmLabel = isOnline ? 'VietQR' : (o.phuongThucThanhToan || 'COD');

    let statusPill = '';
    if (isReturnCompleted) {
      statusPill = _pill('Hoàn trả xong', 'bg-slate-400', 'bg-slate-100 text-slate-600 border-slate-200');
    } else if (hasReturnRequest) {
      const retLabel = returnStatus === 'DaNhanHangHoan'
        ? (refundStatus === 'DaHoan' ? 'Đã nhận hoàn • Đã hoàn tiền' : 'Đã nhận hoàn • Chưa hoàn tiền')
        : 'Yêu cầu trả hàng';
      statusPill = _pill(retLabel, 'bg-amber-500', 'bg-amber-50 text-amber-800 border-amber-200');
    } else if (isCancelled) {
      statusPill = _pill('Đã hủy', 'bg-rose-400', 'bg-rose-50 text-rose-700 border-rose-200');
    } else if (isDelivered && isConfirmedReceived) {
      statusPill = _pill('Hoàn tất', 'bg-brand-500', 'bg-brand-50 text-brand-700 border-brand-200');
    } else if (isDelivered) {
      statusPill = _pill('Đã giao • Chờ nhận', 'bg-sky-500', 'bg-sky-50 text-sky-700 border-sky-200');
    } else if (isCodReadyToComplete) {
      statusPill = _pill('Đã thu COD', 'bg-brand-500', 'bg-brand-50 text-brand-700 border-brand-200');
    } else if (isPendingQr) {
      statusPill = _pill('Chờ thanh toán QR', 'bg-amber-500', 'bg-amber-50 text-amber-800 border-amber-200');
    } else if (isPendingCod) {
      statusPill = _pill('Chờ thu COD', 'bg-amber-500', 'bg-amber-50 text-amber-800 border-amber-200');
    } else if (normStatus === 'Chờ xử lý') {
      statusPill = _pill('Đã TT • Chờ xử lý', 'bg-brand-500', 'bg-brand-50 text-brand-700 border-brand-200');
    } else {
      statusPill = _pill(escGuideHtml(normStatus), 'bg-sky-500', 'bg-sky-50 text-sky-700 border-sky-200');
    }

    let actionCellHtml = '';
    if (isReturnCompleted) {
      actionCellHtml = `<span class="text-[11px] font-semibold text-slate-400">Đã hủy &amp; hoàn kho</span>`;
    } else if (isBothConfirmed) {
      actionCellHtml = `<span class="text-[11px] font-semibold text-slate-400">Đã hoàn tất</span>`;
    } else if (isCancelled) {
      actionCellHtml = `<span class="text-[11px] font-semibold text-slate-400">Đã đóng</span>`;
    } else if (hasReturnRequest) {
      actionCellHtml = `
        <div class="flex flex-col items-stretch gap-1.5 max-w-[195px] mx-auto">
          ${returnStatus === 'YeuCauTraHang' ? `
            <button type="button" onclick="handleSalesUpdateReturnStatus('${o.maDonHang}', 'DaNhanHangHoan', null)" class="w-full h-7 px-2 rounded bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold transition">
              Xác nhận nhận hàng hoàn
            </button>
          ` : ''}
          <div class="grid grid-cols-2 gap-1">
            <button type="button" onclick="handleSalesUpdateReturnStatus('${o.maDonHang}', null, 'ChuaHoan')" class="h-7 px-1.5 rounded text-[10.5px] font-bold border transition ${refundStatus === 'ChuaHoan' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">
              Chưa hoàn
            </button>
            <button type="button" onclick="handleSalesUpdateReturnStatus('${o.maDonHang}', null, 'DaHoan')" class="h-7 px-1.5 rounded text-[10.5px] font-bold border transition ${refundStatus === 'DaHoan' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-brand-50'}">
              Đã hoàn tiền
            </button>
          </div>
        </div>
      `;
    } else {
      const primaryActionBtn = isPendingCod
        ? `<button type="button" onclick="handleSalesConfirmPayment('${o.maDonHang}', true)" class="w-full h-7 px-2.5 rounded bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold transition">Xác nhận thu COD</button>`
        : isCodReadyToComplete
          ? `<button type="button" onclick="handleChangeOrderStatus('${o.maDonHang}', 'Giao thành công')" class="w-full h-7 px-2.5 rounded bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold transition">Giao thành công</button>`
          : '';
      actionCellHtml = `
        <div class="flex flex-col items-stretch gap-1.5 max-w-[185px] mx-auto">
          ${primaryActionBtn}
          <select onchange="handleChangeOrderStatus('${o.maDonHang}', this.value)" class="w-full h-7 px-2 rounded border border-slate-300 text-[11px] font-semibold bg-white text-slate-700 focus:border-brand-500 focus:outline-none">
            ${statusOptions.map(st => {
              const lockedShipping = (st === 'Đang vận chuyển' && !canSelectShipping);
              const lockedDelivered = (st === 'Giao thành công' && !canSelectDelivered);
              const lockedCancel = (st === 'Đã hủy' && isDelivered);
              const isLocked = lockedShipping || lockedDelivered || lockedCancel;
              const baseLabel = (st === 'Chờ xử lý' && isOnline && isPaymentDone)
                ? 'Đã TT - Chờ xử lý'
                : st;
              const label = lockedCancel
                ? `${baseLabel} (Đã giao)`
                : (isLocked ? `${baseLabel} (Chờ tiền)` : baseLabel);
              return `<option value="${st}" ${normStatus === st ? 'selected' : ''} ${isLocked ? 'disabled' : ''}>${label}</option>`;
            }).join('')}
          </select>
        </div>
      `;
    }

    return `
      <tr class="transition align-middle">
        <td class="px-2.5 py-2 whitespace-nowrap w-[130px]">
          <div class="font-mono font-extrabold text-brand-800">#${escGuideHtml(o.maDonHang)}</div>
          <div class="text-[10.5px] text-slate-400">${escGuideHtml(o.ngayDat || '')}</div>
        </td>
        <td class="px-2.5 py-2 min-w-[190px]">
          <div class="flex items-center gap-1 flex-wrap">
            <span class="font-bold text-slate-900">${escGuideHtml(o.tenNguoiNhan)}</span>
            <span class="text-[11px] text-slate-500">(${escGuideHtml(o.soDienThoai)})</span>
          </div>
          <p class="text-[11px] text-slate-500 truncate mt-0.5" title="${escGuideHtml(o.diaChi || '')}">${escGuideHtml(o.diaChi || '')}</p>
        </td>
        <td class="px-2.5 py-2 min-w-[170px]">
          <p class="text-[11px] text-slate-700 line-clamp-2" title="${escGuideHtml(itemsSummary)}">${escGuideHtml(itemsSummary)}</p>
        </td>
        <td class="px-2.5 py-2 whitespace-nowrap w-[110px]">
          <div class="font-extrabold text-brand-700">${formatVND(o.tongTien)}</div>
          <span class="inline-block text-[10px] font-semibold text-slate-500 mt-0.5">${escGuideHtml(pmLabel)}</span>
        </td>
        <td class="px-2.5 py-2 whitespace-nowrap w-[150px]">
          ${statusPill}
          ${hasReturnRequest && returnReason ? `<p class="text-[10.5px] text-slate-500 line-clamp-1 mt-1 whitespace-normal" title="${escGuideHtml(returnReason)}">Lý do: ${escGuideHtml(returnReason)}</p>` : ''}
        </td>
        <td class="px-2 py-2 whitespace-nowrap w-[72px] !text-center">
          ${o.maNguoiDung ? `
            <button type="button" onclick="openSalesChatWithCustomer(${o.maNguoiDung}, '${o.maDonHang}')" class="px-2 py-1 rounded bg-slate-100 hover:bg-brand-600 text-slate-700 hover:text-white border border-slate-300 text-[11px] font-bold transition inline-flex items-center justify-center gap-1" title="Nhắn tin với khách">
              <i class="fa-solid fa-comments text-[10px]"></i>Chat
            </button>
          ` : `<span class="text-slate-300">—</span>`}
        </td>
        <td class="px-2.5 py-2 w-[175px]">
          ${actionCellHtml}
        </td>
      </tr>
    `;
  }).join('');
}

async function handleSalesConfirmPayment(orderId, isCod = true) {
  if (!isCod) {
    showToast('Nhân viên bán hàng không có quyền xác nhận thủ công đơn chuyển khoản QR. Vui lòng chờ SePay hoặc liên hệ Admin đối soát!', 'warning');
    return;
  }
  const ok = await showDeleteConfirmModal({
    title: 'Xác nhận đã thu tiền mặt COD?',
    targetLabel: `Đơn hàng #${orderId}`,
    targetMeta: 'Phương thức: Thanh toán khi nhận hàng (COD)',
    warnings: [
      'Sau khi xác nhận nhận tiền COD, bạn có thể chuyển đơn sang trạng thái "Giao thành công".'
    ],
    confirmText: 'Xác nhận thu COD'
  });
  if (!ok) return;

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

async function handleSalesUpdateReturnStatus(orderId, trangThaiTraHang = null, trangThaiHoanTien = null) {
  const order = ORDERS.find(o => o.maDonHang === orderId);
  if (!order) return;

  const payload = {};
  if (trangThaiTraHang) payload.trangThaiTraHang = trangThaiTraHang;
  if (trangThaiHoanTien) payload.trangThaiHoanTien = trangThaiHoanTien;
  if (Object.keys(payload).length === 0) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/sales/orders/${encodeURIComponent(orderId)}/return-status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Không thể cập nhật trạng thái trả hàng / hoàn tiền!', 'error');
        return;
      }
      if (data.order) {
        Object.assign(order, data.order);
      }
      showToast(data.message || `Đã cập nhật trạng thái trả hàng cho #${orderId}`, 'success');
      if (data.daHoanKho) {
        if (typeof loadProductsFromApi === 'function') await loadProductsFromApi();
        if (typeof renderAdminRevenue === 'function') renderAdminRevenue();
      }
    } catch (err) {
      showToast('Lỗi kết nối khi cập nhật trạng thái trả hàng / hoàn tiền', 'error');
      return;
    }
  } else {
    if (trangThaiTraHang) order.trangThaiTraHang = trangThaiTraHang;
    if (trangThaiHoanTien) order.trangThaiHoanTien = trangThaiHoanTien;
    if (order.trangThaiTraHang === 'DaNhanHangHoan' && order.trangThaiHoanTien === 'DaHoan') {
      order.trangThai = 'Đã hủy';
    }
    showToast(`Đã cập nhật trạng thái trả hàng cho #${orderId}`, 'success');
  }

  renderSalesOrders();
  renderCustomerOrders();
  if (typeof renderProducts === 'function') renderProducts();
}

async function handleChangeOrderStatus(orderId, newStatus) {
  const order = ORDERS.find(o => o.maDonHang === orderId);
  if (order && isOrderConfirmedReceived(order) && newStatus !== 'Giao thành công') {
    showToast('Đơn đã giao thành công và khách đã xác nhận nhận hàng, không thể hủy hoặc đổi trạng thái!', 'warning');
    renderSalesOrders();
    return;
  }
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

function resetSalesCouponForm(hideCard = true) {
  const codeEl = document.getElementById('salesCouponCode');
  const typeEl = document.getElementById('salesCouponType');
  const valEl = document.getElementById('salesCouponValue');
  const qtyEl = document.getElementById('salesCouponQty');
  const minEl = document.getElementById('salesCouponMinOrder');
  const descEl = document.getElementById('salesCouponDesc');
  const titleEl = document.getElementById('salesCouponFormTitle');
  if (codeEl) codeEl.value = '';
  if (typeEl) typeEl.value = 'fixed';
  handleSalesCouponTypeChange();
  if (valEl) valEl.value = '20000';
  if (qtyEl) qtyEl.value = '50';
  if (minEl) minEl.value = '0';
  if (descEl) descEl.value = '';
  if (titleEl) titleEl.textContent = 'Tạo Thẻ Giảm Giá Mới';
  if (hideCard) document.getElementById('salesCouponFormCard')?.classList.add('hidden');
}

function openSalesCouponFormForCreate() {
  resetSalesCouponForm(false);
  const card = document.getElementById('salesCouponFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  setTimeout(() => document.getElementById('salesCouponCode')?.focus(), 80);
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
  const titleEl = document.getElementById('salesCouponFormTitle');
  if (codeEl) codeEl.value = c.maGiamGia || '';
  if (typeEl) typeEl.value = isPercent ? 'percent' : 'fixed';
  handleSalesCouponTypeChange();
  if (valEl) valEl.value = isPercent ? c.phanTramGiam : (c.khuyenMai || c.giamToiDa || 10000);
  if (qtyEl) qtyEl.value = Math.max(1, Number(c.soLuong || 50));
  if (minEl) minEl.value = Math.max(0, Number(c.donToiThieu || 0));
  if (descEl) descEl.value = c.moTa || '';
  if (titleEl) titleEl.textContent = `Cập Nhật Voucher ${c.maGiamGia}`;
  const card = document.getElementById('salesCouponFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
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
    listEl.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-xs text-slate-400">Không tìm thấy thẻ giảm giá nào khớp bộ lọc.</td></tr>`;
    return;
  }

  listEl.innerHTML = filtered.map(c => {
    const discountText = c.phanTramGiam > 0
      ? `Giảm ${c.phanTramGiam}%`
      : `Giảm ${formatVND(c.khuyenMai || c.giamToiDa || 0)}`;
    const qtyVal = typeof c.soLuong === 'number' ? c.soLuong : (c.dangHoatDong ? 50 : 0);
    const minVal = Math.max(0, Number(c.donToiThieu || 0));
    const minLabel = minVal > 0 ? `Đơn từ ${formatVND(minVal)}` : 'Mọi đơn hàng';
    const isActive = Boolean(c.dangHoatDong) && qtyVal > 0;

    return `
      <tr class="hover:bg-slate-50/80 transition align-middle">
        <td class="px-3 py-2.5 font-mono font-extrabold text-brand-700 whitespace-nowrap">${escGuideHtml(c.maGiamGia)}</td>
        <td class="px-3 py-2.5 font-bold text-slate-900 whitespace-nowrap">${discountText}</td>
        <td class="px-3 py-2.5 whitespace-nowrap">
          <span class="text-[11px] font-bold px-2 py-0.5 rounded ${minVal > 0 ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-slate-100 text-slate-600'}">${minLabel}</span>
        </td>
        <td class="px-3 py-2.5 text-center font-bold text-slate-700 whitespace-nowrap">${qtyVal}</td>
        <td class="px-3 py-2.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded ${isActive ? 'bg-brand-100 text-brand-800' : 'bg-rose-100 text-rose-800'}">
              ${isActive ? '● Đang bật' : 'Tạm tắt'}
            </span>
            <span class="text-xs text-slate-600 line-clamp-1">${escGuideHtml(c.moTa || discountText)}</span>
          </div>
        </td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <div class="inline-flex items-center gap-1.5">
            <button type="button" onclick="editSalesCoupon('${c.maGiamGia}')" class="px-2.5 py-1 rounded text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition">
              <i class="fa-solid fa-pen-to-square mr-1"></i>Sửa
            </button>
            <button type="button" onclick="handleToggleCoupon('${c.maGiamGia}')" class="px-2.5 py-1 rounded text-[11px] font-bold ${isActive ? 'bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200' : 'bg-brand-600 text-white hover:bg-brand-700'} transition">
              ${isActive ? 'Tắt mã' : 'Bật mã'}
            </button>
            <button type="button" onclick="handleDeleteCoupon('${c.maGiamGia}')" class="px-2 py-1 rounded text-[11px] font-bold bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 transition" title="Xóa thẻ giảm giá">
              <i class="fa-solid fa-trash-can mr-1"></i>Xóa
            </button>
          </div>
        </td>
      </tr>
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

async function handleDeleteCoupon(code) {
  const c = COUPONS[code];
  if (!c) return;
  const confirmed = await showDeleteConfirmModal({
    title: 'Xác nhận xóa thẻ giảm giá?',
    targetLabel: `Mã voucher: ${c.maGiamGia}`,
    targetMeta: c.moTa || (c.phanTramGiam > 0 ? `Giảm ${c.phanTramGiam}%` : `Giảm ${formatVND(c.khuyenMai || c.giamToiDa || 0)}`),
    warnings: [
      'Mã giảm giá này sẽ bị xóa vĩnh viễn khỏi bảng TheGiamGia trong MySQL và khách hàng không thể tiếp tục áp dụng.',
      'Nếu mã từng được sử dụng ở các đơn hàng trước đây, hệ thống sẽ tự gỡ liên kết mã mà vẫn giữ nguyên tổng tiền & lịch sử đơn hàng.'
    ],
    confirmText: 'Xóa mã giảm giá'
  });
  if (!confirmed) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/sales/coupons/${encodeURIComponent(code)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể xóa thẻ giảm giá!', 'error');
        return;
      }
      delete COUPONS[code];
      if ((document.getElementById('salesCouponCode')?.value || '').trim().toUpperCase() === code) {
        resetSalesCouponForm(true);
      }
      renderSalesCoupons();
      showToast(data.message || `Đã xóa thẻ giảm giá ${code}!`, 'success');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi xóa thẻ giảm giá!', 'error');
      return;
    }
  }

  delete COUPONS[code];
  renderSalesCoupons();
  showToast(`Đã xóa thẻ giảm giá ${code}!`, 'success');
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

  resetSalesCouponForm(true);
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

function quickFilterSalesReviews(mode) {
  resetSalesReviewFilters();
  if (mode === 'unreplied') {
    const el = document.getElementById('salesReviewReplyFilter');
    if (el) el.value = 'unreplied';
  } else if (mode === 'low') {
    const el = document.getElementById('salesReviewRatingFilter');
    if (el) el.value = 'low';
  }
  renderSalesReviews();
}

function renderSalesReviewAnalytics() {
  const kpiEl = document.getElementById('salesReviewKpiCards');
  const topBody = document.getElementById('salesTopSellingBody');
  const lowBody = document.getElementById('salesLowRatedBody');
  if (!kpiEl && !topBody && !lowBody) return;

  const reviews = Array.isArray(REVIEWS) ? REVIEWS : [];
  const orders = Array.isArray(ORDERS) ? ORDERS : [];

  const totalRev = reviews.length;
  const avgRating = totalRev > 0
    ? (reviews.reduce((s, r) => s + (Number(r.soSao) || 5), 0) / totalRev).toFixed(1)
    : '0.0';
  const unrepliedCnt = reviews.filter(r => !String(r.phanHoi || '').trim()).length;
  const lowRevCnt = reviews.filter(r => (Number(r.soSao) || 5) <= 3).length;

  // Gom thống kê đánh giá theo tên giống cây
  const revByPlant = {};
  reviews.forEach(r => {
    const name = String(r.tenGiongCay || 'Khác').trim();
    if (!revByPlant[name]) revByPlant[name] = { name, sum: 0, count: 0, low: 0 };
    const star = Number(r.soSao) || 5;
    revByPlant[name].sum += star;
    revByPlant[name].count += 1;
    if (star <= 3) revByPlant[name].low += 1;
  });

  // Gom thống kê bán chạy từ các đơn hợp lệ (không tính đơn đã hủy)
  let validOrderCnt = 0;
  let totalQtySold = 0;
  const salesByPlant = {};
  orders.forEach(o => {
    const st = typeof normalizeOrderStatus === 'function' ? normalizeOrderStatus(o.trangThai) : String(o.trangThai || '');
    if (st === 'Đã hủy') return;
    validOrderCnt += 1;
    const items = Array.isArray(o.chiTietDonHang) ? o.chiTietDonHang : [];
    items.forEach(it => {
      const name = String(it.tenGiongCay || 'Khác').trim();
      const qty = Math.max(0, Number(it.soLuong) || 0);
      const rev = qty * Math.max(0, Number(it.donGia) || 0);
      totalQtySold += qty;
      if (!salesByPlant[name]) salesByPlant[name] = { name, qty: 0, revenue: 0 };
      salesByPlant[name].qty += qty;
      salesByPlant[name].revenue += rev;
    });
  });

  if (kpiEl) {
    kpiEl.innerHTML = `
      <button type="button" onclick="quickFilterSalesReviews('all')" class="ws-kpi-card is-amber">
        <div class="ws-kpi-label">Điểm TB Toàn Shop</div>
        <div class="ws-kpi-val text-amber-600">${avgRating} ★</div>
        <div class="ws-kpi-sub">Tổng cộng <strong class="text-slate-700">${totalRev}</strong> lượt đánh giá</div>
      </button>

      <button type="button" onclick="quickFilterSalesReviews('unreplied')" class="ws-kpi-card is-sky" title="Bấm để lọc đánh giá chưa phản hồi">
        <div class="ws-kpi-label">Chờ Shop Phản Hồi</div>
        <div class="ws-kpi-val text-sky-700">${unrepliedCnt} đánh giá</div>
        <div class="ws-kpi-sub">Bấm để lọc nhanh các lượt chưa trả lời</div>
      </button>

      <button type="button" onclick="quickFilterSalesReviews('low')" class="ws-kpi-card is-rose" title="Bấm để lọc đánh giá ≤ 3 sao">
        <div class="ws-kpi-label">Đánh Giá Thấp (≤ 3★)</div>
        <div class="ws-kpi-val text-rose-700">${lowRevCnt} lượt</div>
        <div class="ws-kpi-sub">Bấm để xem &amp; chăm sóc khách hàng</div>
      </button>

      <div class="ws-kpi-card is-brand">
        <div class="ws-kpi-label">Tổng Lượng Bán</div>
        <div class="ws-kpi-val text-brand-800">${totalQtySold.toLocaleString('vi-VN')} bầu</div>
        <div class="ws-kpi-sub">Trên <strong class="text-slate-700">${validOrderCnt}</strong> đơn hàng hợp lệ</div>
      </div>
    `;
  }

  const topSelling = Object.values(salesByPlant).sort((a, b) => b.qty - a.qty).slice(0, 5);
  const topCountEl = document.getElementById('salesTopSellingCount');
  if (topCountEl) topCountEl.textContent = `${topSelling.length} giống`;
  if (topBody) {
    if (topSelling.length === 0) {
      topBody.innerHTML = `<tr><td colspan="4" class="p-4 text-center text-xs text-slate-400">Chưa có dữ liệu đơn bán.</td></tr>`;
    } else {
      topBody.innerHTML = topSelling.map((it, idx) => {
        const rv = revByPlant[it.name];
        const starText = rv ? `<span class="font-bold text-amber-600">${(rv.sum / rv.count).toFixed(1)}★</span>` : `<span class="text-slate-400">—</span>`;
        return `
          <tr class="align-middle">
            <td class="px-2.5 py-1.5">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="font-mono text-[10px] font-bold px-1 py-0.5 rounded bg-brand-100 text-brand-800 shrink-0">#${idx + 1}</span>
                <span class="font-bold text-slate-900 truncate">${escGuideHtml(it.name)}</span>
              </div>
            </td>
            <td class="px-2.5 py-1.5 font-extrabold text-brand-700 whitespace-nowrap">${it.qty.toLocaleString('vi-VN')} bầu</td>
            <td class="px-2.5 py-1.5 font-semibold text-slate-700 whitespace-nowrap">${formatVND(it.revenue)}</td>
            <td class="px-2.5 py-1.5 whitespace-nowrap">${starText}</td>
          </tr>
        `;
      }).join('');
    }
  }

  const lowRated = Object.values(revByPlant)
    .map(p => ({ ...p, avg: p.sum / p.count }))
    .filter(p => p.avg <= 3.5 || p.low > 0)
    .sort((a, b) => a.avg - b.avg || b.low - a.low)
    .slice(0, 5);
  const lowCountEl = document.getElementById('salesLowRatedCount');
  if (lowCountEl) lowCountEl.textContent = `${lowRated.length} giống`;
  const lowOk = document.getElementById('salesLowRatedOkBanner');
  const lowWrap = document.getElementById('salesLowRatedTableWrap');
  if (lowRated.length === 0) {
    lowOk?.classList.remove('hidden');
    lowWrap?.classList.add('hidden');
  } else {
    lowOk?.classList.add('hidden');
    lowWrap?.classList.remove('hidden');
    if (lowBody) {
      lowBody.innerHTML = lowRated.map(p => `
        <tr class="align-middle">
          <td class="px-2.5 py-1.5 font-bold text-slate-900 truncate">${escGuideHtml(p.name)}</td>
          <td class="px-2.5 py-1.5 font-extrabold ${p.avg <= 3 ? 'text-rose-700' : 'text-amber-700'} whitespace-nowrap">${p.avg.toFixed(1)} ★</td>
          <td class="px-2.5 py-1.5 font-bold text-rose-700 whitespace-nowrap">${p.low} lượt</td>
          <td class="px-2.5 py-1.5 font-semibold text-slate-600 whitespace-nowrap">${p.count}</td>
        </tr>
      `).join('');
    }
  }
}

function renderSalesReviews() {
  renderSalesReviewAnalytics();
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

    const starNum = Math.round(Number(r.soSao) || 0);
    if (ratingFilter === 'low' && starNum > 3) return false;
    if (ratingFilter !== 'all' && ratingFilter !== 'low' && starNum !== Number(ratingFilter)) return false;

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
    listEl.innerHTML = `<tr><td colspan="4" class="p-8 text-center text-xs text-slate-400">Không tìm thấy đánh giá nào khớp bộ lọc đang chọn.</td></tr>`;
    return;
  }

  listEl.innerHTML = filtered.map(r => {
    const hasReply = Boolean(String(r.phanHoi || '').trim());
    const ratingVal = Math.max(1, Math.min(5, Math.round(Number(r.soSao) || 5)));
    return `
      <tr class="transition align-top">
        <td class="px-3 py-2.5 whitespace-nowrap">
          <div class="font-bold text-slate-900">${escGuideHtml(r.hoTen)}</div>
          <div class="text-[11px] font-semibold text-brand-700 mt-0.5">${escGuideHtml(r.tenGiongCay)}</div>
          ${r.ngayDanhGia ? `<div class="text-[10px] text-slate-400 mt-0.5">${escGuideHtml(r.ngayDanhGia)}</div>` : ''}
        </td>
        <td class="px-3 py-2.5 max-w-md space-y-1.5">
          <div class="text-amber-400 text-xs font-bold leading-none">${'★'.repeat(ratingVal)}<span class="text-slate-300">${'★'.repeat(5 - ratingVal)}</span> <span class="text-[10.5px] text-slate-500 ml-1">${ratingVal}/5</span></div>
          <p class="text-xs text-slate-700 italic">"${escGuideHtml(r.noiDung)}"</p>
          ${renderReviewMediaHtml(r.hinhAnhVideo)}
        </td>
        <td class="px-3 py-2.5 whitespace-nowrap">
          <span class="inline-block text-[10px] font-bold px-2 py-0.5 rounded ${hasReply ? 'bg-brand-100 text-brand-800' : 'bg-amber-100 text-amber-800'}">
            ${hasReply ? '✓ Đã phản hồi' : 'Chờ phản hồi'}
          </span>
        </td>
        <td class="px-3 py-2.5 min-w-[260px]" id="salesReplyCell_${r.maDanhGia}">
          ${hasReply ? `
            <div class="p-2 rounded bg-sky-50/80 border border-sky-200 text-xs text-sky-900 flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <p><strong>${escGuideHtml(r.nguoiPhanHoi || 'NV Bán hàng')}:</strong> ${escGuideHtml(r.phanHoi)}</p>
                ${r.ngayPhanHoi ? `<span class="text-[10px] text-sky-600">${escGuideHtml(r.ngayPhanHoi)}</span>` : ''}
              </div>
              <button type="button" onclick="openEditSalesReviewReply(${r.maDanhGia})" class="px-2 py-0.5 rounded bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-bold transition shrink-0" title="Chỉnh sửa phản hồi của shop">
                <i class="fa-solid fa-pen-to-square"></i>
              </button>
            </div>
          ` : `
            <div class="flex items-center gap-1.5">
              <input type="text" id="salesReplyInput_${r.maDanhGia}" placeholder="Soạn phản hồi khách hàng..." class="flex-1 min-w-0 px-2.5 py-1.5 rounded border border-slate-200 text-xs bg-white focus:ring-2 focus:ring-sky-500 focus:outline-none">
              <button type="button" onclick="handleReplyReview(${r.maDanhGia})" class="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold rounded transition whitespace-nowrap">
                Gửi
              </button>
            </div>
          `}
        </td>
      </tr>
    `;
  }).join('');
}

function openEditSalesReviewReply(reviewId) {
  const rev = REVIEWS.find(r => Number(r.maDanhGia) === Number(reviewId));
  const cell = document.getElementById(`salesReplyCell_${reviewId}`);
  if (!rev || !cell) return;
  cell.innerHTML = `
    <div class="flex items-center gap-1.5">
      <input type="text" id="salesReplyInput_${reviewId}" value="${escGuideHtml(rev.phanHoi || '')}" placeholder="Cập nhật phản hồi khách hàng..." class="flex-1 min-w-0 px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-sky-500 focus:outline-none">
      <button type="button" onclick="handleReplyReview(${reviewId})" class="px-2.5 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold rounded transition whitespace-nowrap">Lưu</button>
      <button type="button" onclick="renderSalesReviews()" class="px-2 py-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold rounded transition whitespace-nowrap">Hủy</button>
    </div>
  `;
  const inp = document.getElementById(`salesReplyInput_${reviewId}`);
  if (inp) { inp.focus(); inp.select(); }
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
    const staffName = currentUser?.hoTen || "Nhân viên bán hàng";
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
      pillEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-brand-100 text-brand-800 border border-brand-200';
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
    toggleBtn.innerText = isRunning ? 'Tạm dừng' : 'Kích hoạt';
    toggleBtn.className = isRunning
      ? 'px-2.5 py-1.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-bold transition whitespace-nowrap'
      : 'px-2.5 py-1.5 rounded bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-2xs transition whitespace-nowrap';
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

function toggleSalesFlashSaleConfigPanel(forceOpen = null) {
  const panel = document.getElementById('salesFsConfigPanel');
  if (!panel) return;
  const shouldOpen = forceOpen === null ? panel.classList.contains('hidden') : Boolean(forceOpen);
  panel.classList.toggle('hidden', !shouldOpen);
  if (shouldOpen) {
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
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
    listEl.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-xs text-slate-400">${allItems.length === 0 ? 'Chưa có giống cây nào trong chương trình Ưu đãi mùa giống. Bấm "Cấu hình / Thêm SP" ở thanh trên để thêm!' : 'Không tìm thấy giống cây nào khớp từ khóa.'}</td></tr>`;
    return;
  }

  listEl.innerHTML = filtered.map(it => {
    const quota = Math.max(1, Number(it.soLuongUuDai || 50));
    const sold = Math.min(quota, Math.max(0, Number(it.soLuongDaBan || 0)));
    const pctSold = Math.min(100, Math.round((sold / quota) * 100));
    const stock = Number(it.soLuongTon || 0);
    return `
      <tr class="hover:bg-slate-50/80 transition align-middle">
        <td class="px-3 py-2.5">
          <div class="inline-flex items-center gap-2.5 min-w-0 text-left max-w-full">
            <img src="${it.hinhAnh}" alt="${escGuideHtml(it.tenGiongCay)}" onerror="this.onerror=null;this.src='/static/images/hoanong-placeholder.svg'" class="w-10 h-10 rounded object-cover border border-slate-200 bg-white shrink-0">
            <div class="min-w-0">
              <div class="font-bold text-slate-900 truncate">${escGuideHtml(it.tenGiongCay)}</div>
              ${it.tenDanhMuc ? `<div class="text-[10.5px] text-slate-500">${escGuideHtml(it.tenDanhMuc)}</div>` : ''}
            </div>
          </div>
        </td>
        <td class="px-3 py-2.5 text-right text-slate-400 line-through whitespace-nowrap">${formatVND(it.giaGoc)}</td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <span class="font-extrabold text-rose-600">${formatVND(it.giaUuDai)}</span>
          <span class="ml-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-600 text-white">-${it.phanTramGiam}%</span>
        </td>
        <td class="px-3 py-2.5 min-w-[140px]">
          <div class="flex items-center justify-between text-[11px] text-slate-600 mb-1">
            <span><strong>${sold}</strong>/${quota} suất</span>
            <span class="font-bold text-slate-500">${pctSold}%</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
            <div class="h-1.5 rounded-full bg-rose-500" style="width: ${pctSold}%"></div>
          </div>
        </td>
        <td class="px-3 py-2.5 text-center whitespace-nowrap">
          <span class="text-[10.5px] font-bold px-2 py-0.5 rounded ${stock > 0 ? 'bg-brand-100 text-brand-800' : 'bg-amber-100 text-amber-800'}">
            ${stock > 0 ? `${stock} bầu` : 'Hết đợt'}
          </span>
        </td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <div class="inline-flex items-center gap-1.5">
            <button type="button" onclick="editSalesFlashSaleItem(${it.maGiongCay}, ${it.phanTramGiam}, ${it.soLuongUuDai})" class="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition">
              <i class="fa-solid fa-pen mr-1"></i>Sửa
            </button>
            <button type="button" onclick="handleDeleteSalesFlashSaleItem(${it.maGiongCay}, '${escGuideHtml(it.tenGiongCay).replace(/'/g, '')}')" class="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition">
              <i class="fa-solid fa-trash-can mr-1"></i>Gỡ
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function editSalesFlashSaleItem(productId, discountPercent, quota) {
  toggleSalesFlashSaleConfigPanel(true);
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
  const ok = await showDeleteConfirmModal({
    title: 'Gỡ cây giống khỏi Ưu đãi mùa giống?',
    targetLabel: name,
    targetMeta: `Mã giống cây #${productId}`,
    warnings: [
      'Giá bán của giống cây này sẽ trở về giá gốc ngay lập tức trên cửa hàng.'
    ],
    confirmText: 'Gỡ khỏi ưu đãi'
  });
  if (!ok) return;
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

