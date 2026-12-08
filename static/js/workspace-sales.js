// ================= 2. CHỨC NĂNG TÁC NHÂN B) KHÁCH HÀNG =================
function loadCustomerProfile() {
  // Giữ hàm tương thích ngược; thông tin cá nhân đã được mở qua openAccountProfileModal() cho tất cả tài khoản.
}

async function handleSaveCustomerProfile() {
  await handleSaveAccountProfile();
}

function renderCustomerOrders() {
  const listEl = document.getElementById('customerOrderHistoryList');
  if (!listEl) return;

  if (!currentUser) {
    listEl.innerHTML = `
      <div class="text-center py-10 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
        <div class="text-3xl text-slate-300"><i class="fa-solid fa-lock"></i></div>
        <p class="text-xs text-slate-600 font-semibold">Vui lòng đăng nhập tài khoản để xem lịch sử mua hàng và cẩm nang gieo trồng.</p>
        <button onclick="openLoginModal('customer')" class="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded-xl shadow transition">
          Đăng Nhập Tài Khoản
        </button>
      </div>
    `;
    return;
  }

  // Filter orders strictly for the current customer
  const userOrders = ORDERS.filter(o => o.customerId === currentUser.id);

  if (userOrders.length === 0) {
    listEl.innerHTML = `
      <div class="text-center py-10 bg-slate-50 rounded-2xl border border-slate-200">
        <div class="text-3xl text-slate-300 mb-2"><i class="fa-solid fa-box-open"></i></div>
        <p class="text-xs text-slate-500 font-semibold">Bạn chưa có đơn hàng nào.</p>
        <p class="text-[11px] text-slate-400 mt-1">Hãy đặt mua giống cây trồng F1 để nhận cẩm nang gieo trồng chuyên sâu!</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = userOrders.map(o => {
    const isCancelled = o.status === 'Đã hủy' || o.status.toLowerCase().includes('hủy');
    const isDelivered = o.status === 'Giao thành công';
    const isConfirmedReceived = isOrderConfirmedReceived(o);
    const isShipping = o.status === 'Đang vận chuyển';
    const isWaitingPayment = o.status === 'Chờ thanh toán' || o.status === 'ChoThanhToan';
    const isGuideUnlocked = isOrderGuideUnlocked(o);
    const lockReason = getOrderGuideLockReason(o);

    let statusBadgeClass = 'bg-slate-100 text-slate-800 border-slate-200';
    let statusIcon = 'fa-clock';
    if (isDelivered) {
      statusBadgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
      statusIcon = 'fa-circle-check';
    } else if (isWaitingPayment) {
      statusBadgeClass = 'bg-amber-100 text-amber-800 border-amber-200';
      statusIcon = 'fa-qrcode';
    } else if (isShipping) {
      statusBadgeClass = 'bg-blue-100 text-blue-800 border-blue-200';
      statusIcon = 'fa-truck-fast';
    } else if (isCancelled) {
      statusBadgeClass = 'bg-rose-100 text-rose-800 border-rose-200';
      statusIcon = 'fa-ban';
    } else if (o.status === 'Đã xác nhận') {
      statusBadgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
      statusIcon = 'fa-circle-check';
    }

    let noticeBannerHtml = '';
    if (isCancelled) {
      noticeBannerHtml = `
        <div class="p-3 rounded-2xl bg-rose-50/80 border border-rose-100 text-rose-900 text-xs flex items-center gap-2">
          <i class="fa-solid fa-lock text-rose-600 text-sm"></i>
          <span>Đơn hàng đã hủy: <strong>Cẩm nang gieo trồng của các giống cây trong đơn này đã bị KHÓA.</strong></span>
        </div>
      `;
    } else if (isGuideUnlocked) {
      noticeBannerHtml = `
        <div class="p-2.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
          <i class="fa-solid fa-circle-check text-emerald-600"></i>
          <span>Đã xác nhận nhận hàng: <strong>Cẩm nang gieo trồng & đánh giá sản phẩm đã mở khóa!</strong></span>
        </div>
      `;
    } else if (lockReason === 'awaiting_confirm_received') {
      noticeBannerHtml = `
        <div class="p-3 rounded-2xl bg-emerald-50/90 border border-emerald-300 text-emerald-950 text-xs flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2">
            <i class="fa-solid fa-box-open text-emerald-600 text-sm"></i>
            <span>Đơn hàng đã <strong>Giao thành công</strong>! Hãy bấm <strong>"Xác nhận đã nhận hàng"</strong> để mở khóa cẩm nang gieo trồng và đánh giá sản phẩm.</span>
          </div>
        </div>
      `;
    } else if (lockReason === 'unpaid_qr') {
      noticeBannerHtml = `
        <div class="p-3 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2">
            <i class="fa-solid fa-qrcode text-pink-600 text-sm"></i>
            <span>Đơn đang chờ chuyển khoản VietQR (<strong>${formatVND(o.finalTotal)}</strong>). Sau khi thanh toán, giao hàng thành công và bấm <strong>Xác nhận đã nhận hàng</strong>, cẩm nang sẽ được mở khóa!</span>
          </div>
        </div>
      `;
    } else {
      noticeBannerHtml = `
        <div class="p-3 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
          <i class="fa-solid fa-lock text-amber-600 text-sm"></i>
          <span>Đơn đang ở trạng thái <strong>${o.status}</strong>: Cẩm nang gieo trồng sẽ mở khóa sau khi đơn <strong>Giao thành công</strong> và bạn bấm <strong>Xác nhận đã nhận hàng</strong>!</span>
        </div>
      `;
    }

    return `
      <div class="p-5 rounded-3xl bg-white border ${isCancelled ? 'border-slate-200 opacity-90' : 'border-slate-200/90 shadow-sm hover:border-emerald-200'} transition space-y-3.5">
        <!-- Order Header -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
          <div class="flex items-center gap-2">
            <span class="font-mono font-extrabold text-sm sm:text-base text-brand-800">#${o.orderId}</span>
            <span class="text-[11px] text-slate-400">• ${o.createdAt}</span>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusBadgeClass}">
              <i class="fa-solid ${statusIcon}"></i> ${o.status}
            </span>
            ${(isDelivered && !isConfirmedReceived) ? `
              <button onclick="handleConfirmOrderReceived('${o.orderId}')" class="px-3 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition flex items-center gap-1 shadow-sm">
                <i class="fa-solid fa-box-open"></i> Xác nhận đã nhận hàng
              </button>
            ` : ''}
            ${isConfirmedReceived ? `
              <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-brand-100 text-brand-800 border border-brand-200">
                <i class="fa-solid fa-check-double text-brand-600"></i> Đã nhận hàng
              </span>
            ` : ''}
            ${isWaitingPayment ? `
              <button onclick="reopenOrderQrPayment('${o.orderId}')" class="px-2.5 py-1 text-[11px] font-bold bg-pink-600 hover:bg-pink-700 text-white rounded-lg transition flex items-center gap-1 shadow-xs">
                <i class="fa-solid fa-qrcode"></i> Quét QR Thanh Toán
              </button>
            ` : ''}
            ${(!isDelivered && !isCancelled) ? `
              <button onclick="handleCustomerCancelOrder('${o.orderId}')" class="px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg transition" title="Hủy đơn hàng này">
                Hủy đơn
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Status Notice Banner -->
        ${noticeBannerHtml}

        <!-- Items & Cultivation Guides List -->
        <div class="space-y-2">
          <p class="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <i class="fa-solid fa-seedling text-emerald-600"></i> Danh Sách Cây Giống & Cẩm Nang Canh Tác Từng Loại:
          </p>
          <div class="space-y-2">
            ${o.items.map(item => `
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl ${!isGuideUnlocked ? 'bg-slate-50 border border-slate-200/80' : 'bg-emerald-50/30 border border-emerald-100/70 hover:border-emerald-300'} transition">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-xl ${!isGuideUnlocked ? 'bg-slate-200 text-slate-400' : 'bg-emerald-100 text-emerald-800'} flex items-center justify-center font-bold text-lg shadow-sm shrink-0">
                    ${!isGuideUnlocked ? '<i class="fa-solid fa-lock text-[10px]"></i>' : '<i class="fa-solid fa-book-open text-[10px]"></i>'}
                  </div>
                  <div>
                    <h5 class="text-xs font-bold text-slate-900">${item.name}</h5>
                    <p class="text-[11px] text-slate-500">${item.unit || 'Cây giống F1'} • Số lượng: <strong class="text-slate-800">x${item.qty}</strong> • Đơn giá: ${formatVND(item.price)}</p>
                  </div>
                </div>

                <div class="shrink-0 flex flex-wrap items-center gap-2">
                  ${isConfirmedReceived ? (() => {
                    const alreadyReviewed = hasCurrentUserReviewedProduct(item.id);
                    return `
                      <button onclick="openProductReviewFromOrder(${item.id})" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl ${alreadyReviewed ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300' : 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-sm'} text-xs font-bold transition">
                        <i class="fa-solid fa-star text-[11px]"></i> ${alreadyReviewed ? 'Đã đánh giá (Xem)' : 'Đánh giá'}
                      </button>
                    `;
                  })() : ''}
                  ${isGuideUnlocked ? `
                    <button onclick="viewOrderPlantGuide(${item.id}, '${o.orderId}')" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm hover:shadow transition">
                      <i class="fa-solid fa-book-open text-amber-300 text-[11px]"></i> Xem cẩm nang trồng
                    </button>
                  ` : isCancelled ? `
                    <button onclick="handleBlockedGuideClick('${o.orderId}', '${item.name}', 'cancelled')" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-200 text-slate-500 hover:text-slate-700 text-xs font-semibold border border-slate-300 transition">
                      <i class="fa-solid fa-lock text-[11px] text-slate-400"></i> Đã hủy (Khóa cẩm nang)
                    </button>
                  ` : lockReason === 'awaiting_confirm_received' ? `
                    <button onclick="handleBlockedGuideClick('${o.orderId}', '${item.name}', 'awaiting_confirm_received')" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 hover:bg-emerald-200 text-xs font-semibold border border-emerald-300 transition">
                      <i class="fa-solid fa-lock text-[11px] text-emerald-700"></i> Xác nhận nhận hàng để mở
                    </button>
                  ` : lockReason === 'unpaid_qr' ? `
                    <button onclick="handleBlockedGuideClick('${o.orderId}', '${item.name}', 'unpaid_qr')" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 hover:bg-amber-200 text-xs font-semibold border border-amber-300 transition">
                      <i class="fa-solid fa-lock text-[11px] text-amber-700"></i> Chờ thanh toán QR
                    </button>
                  ` : `
                    <button onclick="handleBlockedGuideClick('${o.orderId}', '${item.name}', 'not_delivered')" class="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 hover:bg-amber-200 text-xs font-semibold border border-amber-300 transition">
                      <i class="fa-solid fa-lock text-[11px] text-amber-700"></i> Chờ giao & xác nhận nhận hàng
                    </button>
                  `}
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Order Metadata Footer -->
        <div class="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-2">
          <div class="space-y-0.5">
            <p>Nhận hàng: <span class="text-slate-700">${o.customerAddress}</span></p>
            <p>Thanh toán: <span class="font-medium text-slate-700">${o.paymentMethod}</span> ${o.deliveryNote ? `• Ghi chú: <span class="italic text-slate-500">"${o.deliveryNote}"</span>` : ''}</p>
          </div>
          <div class="text-left sm:text-right">
            <span class="text-slate-400 text-[11px]">Tổng thanh toán:</span>
            <p class="font-bold text-brand-700 text-sm sm:text-base">${formatVND(o.finalTotal)}</p>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function viewOrderPlantGuide(productId, orderId) {
  if (!currentUser) {
    showToast('Vui lòng đăng nhập tài khoản để xem cẩm nang!', 'warning');
    openLoginModal('customer');
    return;
  }

  const order = ORDERS.find(o => o.orderId === orderId && String(o.customerId) === String(currentUser.id));
  if (!order) {
    showToast('Không tìm thấy thông tin đơn hàng này trong tài khoản của bạn!', 'error');
    return;
  }

  if (!isOrderGuideUnlocked(order)) {
    handleBlockedGuideClick(orderId, '', getOrderGuideLockReason(order));
    return;
  }

  let guide = GUIDES.find(g => g.productId === productId || g.id === productId);
  if (!guide) {
    const prod = PRODUCTS.find(p => p.id === productId);
    if (prod) {
      guide = GUIDES.find(g => g.plantName.toLowerCase().includes(prod.name.toLowerCase()) || prod.name.toLowerCase().includes(g.plantName.toLowerCase()));
    }
  }

  if (guide) {
    openGuideDetailModal(guide.id, orderId);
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
      <div class="text-center py-6 px-4 space-y-4">
        <div class="w-16 h-16 rounded-full ${iconBg} flex items-center justify-center text-3xl mx-auto shadow-inner">
          <i class="fa-solid ${isUnpaidQr ? 'fa-qrcode' : (isAwaitingConfirm ? 'fa-box-open' : 'fa-lock')}"></i>
        </div>
        <h3 class="font-heading font-extrabold text-xl ${titleColor}">Cẩm Nang Gieo Trồng Đang Khóa</h3>
        <p class="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">${descHtml}</p>
        <div class="p-3.5 border rounded-2xl text-xs max-w-md mx-auto text-left space-y-1 ${boxClass}">
          ${detailsHtml}
        </div>
        <div class="pt-2 flex flex-wrap items-center justify-center gap-2.5">
          ${isAwaitingConfirm ? `
            <button onclick="closeGuideDetailModal(); handleConfirmOrderReceived('${orderId}')" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition flex items-center gap-1.5 shadow">
              <i class="fa-solid fa-box-open"></i> Xác Nhận Đã Nhận Hàng Ngay
            </button>
          ` : isUnpaidQr ? `
            <button onclick="closeGuideDetailModal(); reopenOrderQrPayment('${orderId}')" class="px-5 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs transition flex items-center gap-1.5 shadow">
              <i class="fa-solid fa-qrcode"></i> Quét QR Thanh Toán Ngay
            </button>
          ` : ''}
          <button onclick="closeGuideDetailModal()" class="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition">
            Đã Hiểu & Đóng
          </button>
        </div>
      </div>
    `;
    modal.classList.remove('hidden');
  }
}

async function handleCustomerCancelOrder(orderId) {
  if (!currentUser) return;
  const order = ORDERS.find(o => o.orderId === orderId && o.customerId === currentUser.id);
  if (!order) return;

  if (order.status === 'Đã hủy') {
    showToast('Đơn hàng này đã bị hủy trước đó!', 'info');
    return;
  }
  if (order.status === 'Giao thành công') {
    showToast('Đơn hàng đã giao thành công, không thể hủy!', 'warning');
    return;
  }

  const confirmCancel = confirm(`Bạn có chắc chắn muốn hủy đơn hàng #${orderId}?\n\nLƯU Ý QUAN TRỌNG:\nSau khi hủy đơn, cẩm nang gieo trồng chuyên sâu của tất cả giống cây trong đơn sẽ bị KHÓA ngay lập tức!`);
  if (!confirmCancel) return;

  order.status = 'Đã hủy';

  if (isApiConnected) {
    try {
      await fetch(`${API_BASE}/api/customer/orders/${orderId}/cancel?customer_id=${currentUser?.id || 2}`, {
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

function handleCustomerTrackOrder() {
  const input = document.getElementById('custTrackingInput');
  const resultBlock = document.getElementById('custTrackingResult');
  const code = input.value.trim().toUpperCase();

  if (!code) {
    showToast('Vui lòng nhập mã đơn hàng', 'error');
    return;
  }

  const order = ORDERS.find(o => o.orderId.toUpperCase() === code);
  if (!order) {
    showToast('Không tìm thấy đơn hàng với mã này!', 'error');
    resultBlock.classList.add('hidden');
    return;
  }

  resultBlock.classList.remove('hidden');
  resultBlock.innerHTML = `
    <div class="flex items-center justify-between border-b border-emerald-200 pb-2">
      <span class="font-mono font-extrabold text-sm text-brand-900">Mã đơn: #${order.orderId}</span>
      <span class="px-2.5 py-0.5 rounded-full bg-brand-600 text-white font-bold text-xs">${order.status}</span>
    </div>
    <p><strong>Người nhận:</strong> ${order.customerName} (${order.customerPhone})</p>
    <p><strong>Địa chỉ:</strong> ${order.customerAddress}</p>
    <p><strong>Thời gian tạo đơn:</strong> ${order.createdAt}</p>
    <p><strong>Tổng thanh toán:</strong> <strong class="text-brand-700 text-sm">${formatVND(order.finalTotal)}</strong></p>
    <div class="mt-2 pt-2 border-t border-emerald-200 text-[11px] text-emerald-800 flex items-center gap-2">
      <i class="fa-solid fa-truck text-emerald-600"></i> Nông trại đang thu hoạch và sẵn sàng chuyển phát tận nơi.
    </div>
  `;
}

async function handleConfirmOrderReceived(orderId, reopenProductId = null) {
  if (!currentUser) return;
  const order = ORDERS.find(o => o.orderId === orderId && String(o.customerId) === String(currentUser.id));
  if (!order) return;

  if (order.status !== 'Giao thành công') {
    showToast('Chỉ có thể xác nhận đã nhận hàng sau khi Nhân viên bán hàng cập nhật đơn sang "Giao thành công"!', 'warning');
    return;
  }

  const ok = confirm(`Bạn xác nhận đã nhận đủ cây giống từ đơn hàng #${orderId}?\n\nSau khi xác nhận, Cẩm nang gieo trồng và nút ⭐ Đánh giá sẽ mở khóa cho tất cả sản phẩm trong đơn này.`);
  if (!ok) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/customer/orders/${encodeURIComponent(orderId)}/confirm-received?customer_id=${currentUser.id}`, {
        method: 'PUT'
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || 'Không thể xác nhận đã nhận hàng!', 'error');
        return;
      }
      if (data.order) {
        const idx = ORDERS.findIndex(o => o.orderId === data.order.orderId);
        if (idx > -1) ORDERS[idx] = data.order;
      }
    } catch (err) {
      showToast('Lỗi kết nối máy chủ khi xác nhận nhận hàng', 'error');
      return;
    }
  } else {
    order.customerConfirmedReceived = true;
    order.deliveryNote = order.deliveryNote
      ? `${order.deliveryNote} | [Khách đã xác nhận nhận hàng]`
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
      <div class="relative rounded-xl overflow-hidden border border-emerald-200 bg-slate-900/5 h-24 group">
        ${m.type === 'video'
          ? `<video src="${escGuideHtml(url)}" muted controls class="w-full h-full object-cover"></video><span class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-bold"><i class="fa-solid fa-video mr-0.5"></i>Video</span>`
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
      btn.className = 'px-3.5 py-2 rounded-xl text-xs font-bold bg-brand-600 text-white shadow-xs transition';
    } else {
      btn.className = 'px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition';
    }
  });
  renderCustomerReviewOrders();
}

function getCurrentUserReviewForProduct(productId) {
  if (!currentUser) return null;
  return REVIEWS.find(
    r => String(r.customerId) === String(currentUser.id) && Number(r.productId) === Number(productId)
  ) || null;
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

  const product = PRODUCTS.find(p => Number(p.id) === Number(productId));
  document.getElementById('custReviewProduct').value = String(productId);
  document.getElementById('custReviewOrderId').value = orderId || '';
  document.getElementById('custReviewComment').value = '';
  custReviewUploadedMedia = [];
  renderCustomerReviewMediaPreview();
  setRating(5);

  const titleEl = document.getElementById('custReviewFormTitle');
  const orderBadge = document.getElementById('custReviewFormOrderBadge');
  const thumbEl = document.getElementById('custReviewFormThumb');
  if (titleEl) titleEl.textContent = product ? product.name : `Sản phẩm #${productId}`;
  if (orderBadge) {
    orderBadge.textContent = orderId ? `Đơn hàng #${orderId}` : 'Sản phẩm đã nhận hàng';
  }
  if (thumbEl) {
    if (product?.image) {
      thumbEl.src = product.image;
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
    r => currentUser && String(r.customerId) === String(currentUser.id) && Number(r.productId) === Number(productId)
  );
  if (myReviews.length === 0) {
    showToast('Chưa tìm thấy đánh giá của bạn cho sản phẩm này.', 'info');
    return;
  }
  closeCustomerReviewForm();

  const product = PRODUCTS.find(p => Number(p.id) === Number(productId));
  const titleEl = document.getElementById('custReviewViewTitle');
  const bodyEl = document.getElementById('custReviewViewBody');
  if (titleEl) {
    titleEl.innerHTML = `<i class="fa-solid fa-eye text-brand-600"></i> Đánh Giá Của Bạn: <span class="text-brand-700">${escGuideHtml(product?.name || myReviews[0].productName)}</span>${orderId ? ` <span class="text-[11px] font-mono text-slate-400">(#${escGuideHtml(orderId)})</span>` : ''}`;
  }
  if (bodyEl) {
    bodyEl.innerHTML = myReviews.map(r => `
      <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div class="flex items-center gap-2">
            <span class="flex items-center gap-0.5 text-sm">${renderStarsHtml(r.rating, 'text-sm')}</span>
            <span class="text-xs font-extrabold text-amber-700">${r.rating}.0 / 5 sao</span>
          </div>
          <span class="text-[11px] text-slate-400"><i class="fa-regular fa-clock mr-1"></i>${escGuideHtml(r.createdAt || '')}</span>
        </div>
        <p class="text-xs text-slate-800 leading-relaxed bg-white p-3 rounded-xl border border-slate-100">"${escGuideHtml(r.comment)}"</p>
        ${renderReviewMediaHtml(r.media)}
        ${r.reply ? `
          <div class="p-3 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-900">
            <p class="font-bold text-[11px] text-blue-700 flex items-center gap-1">
              <i class="fa-solid fa-reply"></i> Phản hồi từ ${escGuideHtml(r.repliedBy || 'Nhân viên bán hàng')}:
            </p>
            <p class="mt-0.5">${escGuideHtml(r.reply)}</p>
          </div>
        ` : `<p class="text-[11px] text-slate-400 italic">Cửa hàng chưa phản hồi đánh giá này.</p>`}
      </div>
    `).join('') + `
      <div class="flex justify-end pt-1">
        <button type="button" onclick="openProductReviewFromOrder(${Number(productId)})" class="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition">
          <i class="fa-solid fa-up-right-from-square mr-1"></i> Xem tất cả đánh giá trên trang sản phẩm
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
      <div class="p-8 text-center rounded-2xl bg-white border border-slate-200 space-y-2">
        <p class="text-xs font-semibold text-slate-600">Vui lòng đăng nhập để xem và gửi đánh giá cho các đơn hàng đã mua.</p>
      </div>
    `;
    return;
  }

  const userOrders = ORDERS.filter(o => String(o.customerId) === String(currentUser.id) && o.status !== 'Đã hủy');
  let unreviewedItemCount = 0;
  let reviewedItemCount = 0;

  const enriched = userOrders.map(o => {
    const isDelivered = o.status === 'Giao thành công';
    const isConfirmed = isOrderConfirmedReceived(o);
    const itemsWithState = (o.items || []).map(item => {
      const rev = getCurrentUserReviewForProduct(item.id);
      const reviewed = Boolean(rev);
      if (isConfirmed) {
        if (reviewed) reviewedItemCount++;
        else unreviewedItemCount++;
      } else if (reviewed) {
        reviewedItemCount++;
      }
      return { item, review: rev, reviewed };
    });

    const hasUnreviewed = isConfirmed && itemsWithState.some(x => !x.reviewed);
    const hasReviewed = itemsWithState.some(x => x.reviewed);
    const allReviewed = itemsWithState.length > 0 && itemsWithState.every(x => x.reviewed);
    return { order: o, isDelivered, isConfirmed, itemsWithState, hasUnreviewed, hasReviewed, allReviewed };
  });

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
      <div class="p-10 text-center rounded-2xl bg-white border border-dashed border-slate-300 space-y-2">
        <div class="text-3xl text-slate-300">⭐</div>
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
      orderReviewBadge = `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200"><i class="fa-solid fa-circle-check mr-1"></i>Đã đánh giá đủ</span>`;
    } else if (hasUnreviewed) {
      const pendingCnt = itemsWithState.filter(x => !x.reviewed).length;
      orderReviewBadge = `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200"><i class="fa-regular fa-clock mr-1"></i>Còn ${pendingCnt} SP chưa đánh giá</span>`;
    } else if (isDelivered && !isConfirmed) {
      orderReviewBadge = `<button type="button" onclick="handleConfirmOrderReceived('${escGuideHtml(o.orderId)}')" class="px-3 py-1 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold shadow-xs transition"><i class="fa-solid fa-box-open mr-1"></i>Xác nhận đã nhận hàng để đánh giá</button>`;
    } else {
      orderReviewBadge = `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">${escGuideHtml(o.status)}</span>`;
    }

    return `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div class="px-4 py-3 bg-slate-50/90 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-mono font-extrabold text-xs text-slate-900">#${escGuideHtml(o.orderId)}</span>
            <span class="text-[11px] text-slate-400">• ${escGuideHtml(o.createdAt || '')}</span>
            <span class="text-[11px] font-bold text-brand-700">• ${formatVND(o.finalTotal)}</span>
          </div>
          <div class="flex items-center gap-2 flex-wrap">${orderReviewBadge}</div>
        </div>

        <div class="divide-y divide-slate-100">
          ${visibleItems.map(({ item, review, reviewed }) => {
            const prodObj = PRODUCTS.find(p => Number(p.id) === Number(item.id));
            const thumb = prodObj?.image || item.image || 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=200&q=80';
            const mediaCount = Array.isArray(review?.media) ? review.media.length : 0;

            let actionHtml = '';
            if (reviewed) {
              actionHtml = `
                <div class="flex items-center gap-2 shrink-0">
                  <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                    <i class="fa-solid fa-star text-amber-500"></i> ${review.rating}.0${mediaCount > 0 ? ` • <i class="fa-regular fa-image ml-0.5"></i> ${mediaCount}` : ''}
                  </span>
                  <button type="button" onclick="openCustomerReviewViewer(${item.id}, '${escGuideHtml(o.orderId)}')" class="px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 whitespace-nowrap">
                    <i class="fa-regular fa-eye"></i> Xem
                  </button>
                </div>
              `;
            } else if (isConfirmed) {
              actionHtml = `
                <div class="flex items-center gap-2 shrink-0">
                  <span class="hidden sm:inline-block px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">Chưa đánh giá</span>
                  <button type="button" onclick="openCustomerReviewForm(${item.id}, '${escGuideHtml(o.orderId)}')" class="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-xs transition flex items-center gap-1.5 whitespace-nowrap">
                    <i class="fa-solid fa-star"></i> Đánh giá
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
                  <img src="${escGuideHtml(thumb)}" alt="${escGuideHtml(item.name)}" class="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=200&q=80';">
                  <div class="min-w-0">
                    <h5 class="font-bold text-xs sm:text-sm text-slate-900 truncate">${escGuideHtml(item.name)}</h5>
                    <p class="text-[11px] text-slate-500">Số lượng: <strong>x${item.qty || item.quantity || 1}</strong> • Đơn giá: ${formatVND(item.price)}</p>
                    ${reviewed && review?.comment ? `<p class="text-[11px] text-slate-500 italic mt-0.5 line-clamp-1">"${escGuideHtml(review.comment)}"</p>` : ''}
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
            <i class="fa-regular fa-clock"></i> Đơn hàng chưa đánh giá (${unrevOrders.length})
          </h5>
          ${unrevOrders.map(renderOrderCard).join('')}
        </div>
      `;
    }
    if (revOrders.length > 0) {
      html += `
        <div class="space-y-3 ${unrevOrders.length > 0 ? 'pt-2' : ''}">
          <h5 class="font-heading font-bold text-xs uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
            <i class="fa-solid fa-circle-check"></i> Đơn hàng đã đánh giá (${revOrders.length})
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
  const product = PRODUCTS.find(p => Number(p.id) === pid);

  if (!pid || !canCurrentUserReviewProduct(pid)) {
    showToast('Bạn chỉ có thể đánh giá sản phẩm sau khi đơn hàng giao thành công và bạn đã bấm "Xác nhận đã nhận hàng"!', 'warning');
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
      const res = await fetch(`${API_BASE}/api/customer/reviews?customer_id=${currentUser.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: pid, rating: selectedRating, comment, media: mediaPayload })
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
    id: Date.now(),
    productId: pid,
    productName: product ? product.name : "Cây giống Hoa Nông Seedlings",
    customerId: currentUser.id,
    customerName: currentUser.fullName || "Khách Hàng",
    rating: selectedRating,
    comment,
    media: mediaPayload,
    createdAt: new Date().toLocaleDateString('vi-VN') + " " + new Date().toLocaleTimeString('vi-VN'),
    reply: null,
    repliedBy: null,
    repliedAt: null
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
function renderSalesOrders() {
  const listEl = document.getElementById('salesOrdersList');
  if (!listEl) return;

  const statusFilter = document.getElementById('salesOrderStatusFilter')?.value || 'all';
  const filteredOrders = statusFilter === 'all'
    ? ORDERS
    : ORDERS.filter(o => o.status === statusFilter);

  if (filteredOrders.length === 0) {
    listEl.innerHTML = `<div class="p-8 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">Không có đơn hàng nào ở trạng thái này.</div>`;
    return;
  }

  const statusOptions = [
    'Chờ thanh toán',
    'Chờ xác nhận',
    'Đã xác nhận',
    'Đang vận chuyển',
    'Giao thành công',
    'Đã hủy'
  ];

  listEl.innerHTML = filteredOrders.map(o => {
    const itemsSummary = Array.isArray(o.items) && o.items.length > 0
      ? o.items.map(it => `${it.name} ×${it.qty}`).join(', ')
      : '';
    const isOnline = isOnlinePaymentMethod(o.paymentMethod);
    const isCancelled = o.status === 'Đã hủy' || o.status.toLowerCase().includes('hủy');
    const isDelivered = o.status === 'Giao thành công';
    const isConfirmedReceived = isOrderConfirmedReceived(o);
    const isCodPaid = isOrderCodPaid(o);
    const isPaymentDone = isOrderPaymentConfirmed(o);
    const isPendingQr = isOnline && !isCancelled && !isPaymentDone;
    const isPendingCod = !isOnline && !isCancelled && !isDelivered && !isCodPaid;
    const isCodReadyToComplete = !isOnline && !isCancelled && !isDelivered && isCodPaid;
    const canSelectDelivered = isDelivered || (isOnline ? isPaymentDone : isCodPaid);
    const pmLabel = isOnline ? 'Chuyển khoản VietQR' : (o.paymentMethod || 'COD');

    let paymentPill = '';
    if (isCancelled) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">Đã hủy • Khóa cẩm nang</span>`;
    } else if (isDelivered && isConfirmedReceived) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">✓ Khách đã nhận hàng • Đã mở cẩm nang</span>`;
    } else if (isDelivered) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">Đã giao • Chờ khách xác nhận nhận hàng</span>`;
    } else if (isCodReadyToComplete) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">Đã nhận tiền COD • Chờ bấm Giao thành công</span>`;
    } else if (isPendingQr) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Chờ thanh toán QR</span>`;
    } else if (isPendingCod) {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">COD • Chưa nhận tiền</span>`;
    } else {
      paymentPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">✓ Đã thanh toán chuyển khoản</span>`;
    }

    return `
      <div class="p-4 rounded-2xl bg-white border ${(isPendingQr || isPendingCod) ? 'border-amber-200 bg-amber-50/20' : (isCodReadyToComplete ? 'border-emerald-200 bg-emerald-50/15' : 'border-slate-200')} shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div class="space-y-1 flex-1 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono font-extrabold text-brand-800">#${o.orderId}</span>
            <span class="text-xs font-bold text-slate-900">• ${o.customerName} (${o.customerPhone})</span>
            <span class="text-[10px] text-slate-400">${o.createdAt || ''}</span>
            ${paymentPill}
          </div>
          <p class="text-xs text-slate-500">${o.customerAddress}</p>
          ${itemsSummary ? `<p class="text-[11px] text-slate-600 line-clamp-2"><span class="font-semibold text-slate-700">Sản phẩm:</span> ${itemsSummary}</p>` : ''}
          <p class="text-xs font-bold text-brand-700">${formatVND(o.finalTotal)} • <span class="text-slate-600 font-semibold">${pmLabel}</span></p>
        </div>

        <div class="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2 w-full sm:w-auto shrink-0">
          ${isPendingQr ? `
            <button onclick="handleSalesConfirmPayment('${o.orderId}', false)" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm">
              ✓ Xác nhận đã nhận tiền (QR)
            </button>
          ` : isPendingCod ? `
            <button onclick="handleSalesConfirmPayment('${o.orderId}', true)" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition shadow-sm">
              1. Xác nhận đã nhận tiền (COD)
            </button>
          ` : isCodReadyToComplete ? `
            <button onclick="handleChangeOrderStatus('${o.orderId}', 'Giao thành công')" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm">
              2. Giao hàng thành công
            </button>
          ` : ''}
          <select onchange="handleChangeOrderStatus('${o.orderId}', this.value)" class="flex-1 sm:flex-none px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold bg-white text-slate-800">
            ${statusOptions.map(st => {
              const lockedDelivered = (st === 'Giao thành công' && !canSelectDelivered);
              const label = lockedDelivered
                ? (isOnline ? 'Giao thành công (Chờ nhận tiền QR)' : 'Giao thành công (Bấm nhận tiền COD trước)')
                : st;
              return `<option value="${st}" ${o.status === st ? 'selected' : ''} ${lockedDelivered ? 'disabled' : ''}>${label}</option>`;
            }).join('')}
          </select>
        </div>
      </div>
    `;
  }).join('');
}

async function handleSalesConfirmPayment(orderId, isCod = false) {
  const confirmMsg = isCod
    ? `Xác nhận đã thu tiền mặt COD cho đơn hàng #${orderId}?\n\nSau khi xác nhận nhận tiền COD, bạn có thể bấm nút hoặc chọn trạng thái "Giao thành công".`
    : `Xác nhận đơn hàng #${orderId} đã nhận thanh toán chuyển khoản VietQR?`;
  if (!confirm(confirmMsg)) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/payments/${encodeURIComponent(orderId)}/confirm-manual`, {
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
  const order = ORDERS.find(o => o.orderId === orderId);
  if (order && isCod) {
    order.codPaidConfirmed = true;
    order.paymentConfirmed = true;
    order.deliveryNote = order.deliveryNote ? `${order.deliveryNote} | [Đã nhận tiền COD]` : '[Đã nhận tiền COD]';
    renderSalesOrders();
    showToast(`Đã xác nhận nhận tiền COD cho đơn #${orderId}! Bây giờ bạn có thể bấm Giao thành công.`, 'success');
    return;
  }
  handleChangeOrderStatus(orderId, 'Đã xác nhận');
}

async function handleChangeOrderStatus(orderId, newStatus) {
  const order = ORDERS.find(o => o.orderId === orderId);
  if (order && newStatus === 'Giao thành công' && order.status !== 'Giao thành công') {
    const isOnline = isOnlinePaymentMethod(order.paymentMethod);
    if (!isOnline && !isOrderCodPaid(order)) {
      showToast('Đơn COD bắt buộc phải bấm "Xác nhận đã nhận tiền (COD)" trước khi chuyển sang "Giao thành công"!', 'warning');
      renderSalesOrders();
      return;
    }
    if (isOnline && !isOrderPaymentConfirmed(order)) {
      showToast('Đơn chuyển khoản chưa xác nhận nhận tiền nên chưa thể chuyển sang "Giao thành công"!', 'warning');
      renderSalesOrders();
      return;
    }
  }

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/sales/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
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
        order.status = newStatus;
      }
    } catch (e) {
      showToast('Lỗi kết nối khi cập nhật trạng thái đơn hàng!', 'error');
      renderSalesOrders();
      return;
    }
  } else if (order) {
    order.status = newStatus;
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
  const isPercent = Number(c.discountPercent || 0) > 0;
  const codeEl = document.getElementById('salesCouponCode');
  const typeEl = document.getElementById('salesCouponType');
  const valEl = document.getElementById('salesCouponValue');
  const qtyEl = document.getElementById('salesCouponQty');
  const minEl = document.getElementById('salesCouponMinOrder');
  const descEl = document.getElementById('salesCouponDesc');
  if (codeEl) codeEl.value = c.code || '';
  if (typeEl) typeEl.value = isPercent ? 'percent' : 'fixed';
  handleSalesCouponTypeChange();
  if (valEl) valEl.value = isPercent ? c.discountPercent : (c.discountAmount || c.maxDiscount || 10000);
  if (qtyEl) qtyEl.value = Math.max(1, Number(c.quantity || 50));
  if (minEl) minEl.value = Math.max(0, Number(c.minOrderValue || 0));
  if (descEl) descEl.value = c.description || '';
  codeEl?.focus();
}

function renderSalesCoupons() {
  const listEl = document.getElementById('salesCouponsList');
  if (!listEl) return;

  listEl.innerHTML = Object.values(COUPONS).map(c => {
    const discountText = c.discountPercent > 0
      ? `Giảm ${c.discountPercent}%`
      : `Giảm ${formatVND(c.discountAmount || c.maxDiscount || 0)}`;
    const qtyVal = typeof c.quantity === 'number' ? c.quantity : (c.isActive ? 50 : 0);
    const minVal = Math.max(0, Number(c.minOrderValue || 0));
    const minLabel = minVal > 0 ? `Đơn từ ${formatVND(minVal)}` : 'Mọi đơn hàng';

    return `
      <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-mono font-extrabold text-sm text-brand-700">${c.code}</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${c.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
              ${c.isActive ? `Đang bật (${qtyVal} lượt)` : 'Tạm tắt (0 lượt)'}
            </span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${minVal > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-200/80 text-slate-600'}">
              ${minLabel}
            </span>
          </div>
          <p class="text-xs text-slate-500 mt-1">${c.description || discountText} • <strong class="text-slate-700">${discountText}</strong></p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="editSalesCoupon('${c.code}')" class="px-2.5 py-1 rounded-xl text-xs font-bold bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition">
            Sửa
          </button>
          <button onclick="handleToggleCoupon('${c.code}')" class="px-3 py-1 rounded-xl text-xs font-bold ${c.isActive ? 'bg-rose-100 text-rose-800 hover:bg-rose-200' : 'bg-emerald-600 text-white hover:bg-emerald-700'} transition">
            ${c.isActive ? 'Tắt mã' : 'Bật mã'}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

async function handleToggleCoupon(code) {
  if (COUPONS[code]) {
    COUPONS[code].isActive = !COUPONS[code].isActive;
    COUPONS[code].quantity = COUPONS[code].isActive ? 50 : 0;

    if (isApiConnected) {
      try {
        const res = await fetch(`${API_BASE}/api/sales/coupons/${encodeURIComponent(code)}/toggle`, { method: 'PUT' });
        if (res.ok) {
          const data = await res.json();
          COUPONS[code].isActive = data.isActive;
          if (typeof data.quantity === 'number') COUPONS[code].quantity = data.quantity;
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
  const minOrderValue = Math.max(0, parseInt(document.getElementById('salesCouponMinOrder')?.value) || 0);
  const isPercent = type === 'percent';
  const percent = isPercent ? Math.min(100, Math.max(1, rawVal)) : 0;
  const maxDiscount = isPercent ? 0 : Math.max(1000, rawVal);
  const defaultDesc = (isPercent ? `Giảm ${percent}%` : `Giảm ${formatVND(maxDiscount)}`) + (minOrderValue > 0 ? ` cho đơn từ ${formatVND(minOrderValue)}` : '');
  const desc = document.getElementById('salesCouponDesc').value.trim() || defaultDesc;

  if (!code) {
    showToast('Vui lòng nhập mã voucher', 'error');
    return;
  }

  const payload = {
    code,
    discountPercent: percent,
    maxDiscount,
    discountAmount: isPercent ? percent : maxDiscount,
    minOrderValue,
    quantity: qty,
    isActive: true,
    description: desc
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

function renderSalesReviews() {
  const listEl = document.getElementById('salesReviewsManageList');
  if (!listEl) return;

  listEl.innerHTML = REVIEWS.map(r => `
    <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-2">
      <div class="flex items-center justify-between">
        <span class="font-bold text-xs text-slate-900">${r.customerName} - <span class="text-brand-700">${r.productName}</span></span>
        <span class="text-amber-400 text-xs">${'★'.repeat(r.rating)}</span>
      </div>
      <p class="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl italic">"${r.comment}"</p>
      ${renderReviewMediaHtml(r.media)}
      
      <!-- Reply Section -->
      ${r.reply ? `
        <div class="p-2.5 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-900">
          <p><strong>${r.repliedBy || 'Nhân viên bán hàng'}:</strong> ${r.reply}</p>
          <span class="text-[10px] text-blue-400">${r.repliedAt || ''}</span>
        </div>
      ` : `
        <div class="flex gap-2 pt-1">
          <input type="text" id="salesReplyInput_${r.id}" placeholder="Soạn phản hồi chăm sóc khách hàng..." class="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
          <button onclick="handleReplyReview(${r.id})" class="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition">
            Gửi phản hồi
          </button>
        </div>
      `}
    </div>
  `).join('');
}

async function handleReplyReview(reviewId) {
  const input = document.getElementById(`salesReplyInput_${reviewId}`);
  if (!input) return;
  const reply = input.value.trim();
  if (!reply) {
    showToast('Vui lòng nhập nội dung phản hồi', 'error');
    return;
  }

  const rev = REVIEWS.find(r => r.id === reviewId);
  if (rev) {
    const staffName = currentUser?.fullName || "Lê Văn Bán Hàng";
    rev.reply = reply;
    rev.repliedBy = staffName;
    rev.repliedAt = new Date().toLocaleDateString('vi-VN') + " " + new Date().toLocaleTimeString('vi-VN');

    if (isApiConnected) {
      try {
        await fetch(`${API_BASE}/api/sales/reviews/${reviewId}/reply?staff_name=${encodeURIComponent(staffName)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reply })
        });
      } catch (e) {}
    }

    renderSalesReviews();
    renderDynamicReviews();
    showToast('Đã gửi phản hồi đánh giá thành công!', 'success');
  }
}
