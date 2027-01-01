let checkoutOverrideItems = null;
let checkoutReorderOrderId = null;

async function applyCouponByCode(rawCode, source = 'cart') {
  const code = String(rawCode || '').trim().toUpperCase();
  const cartMsg = document.getElementById('couponMessage');
  const ckMsg = document.getElementById('checkoutCouponMessage');
  const cartInput = document.getElementById('couponInput');
  const ckInput = document.getElementById('checkoutCouponInput');
  const selectedItems = source === 'checkout' ? getActiveCheckoutItems() : getSelectedCartItems();
  const subtotal = selectedItems.reduce((sum, item) => sum + item.donGia * item.soLuong, 0);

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
      const res = await fetch(`${API_BASE}/api/orders/coupons/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maGiamGia: code, tamTinh: subtotal })
      });
      const result = await res.json();
      if (result.hopLe) {
        appliedCoupon = result.maGiamGia;
        setFeedback(true, result.thongBao);
        showToast(result.thongBao, 'success');
      } else {
        appliedCoupon = null;
        setFeedback(false, result.thongBao);
        showToast(result.thongBao, 'error');
      }
      updateCartUI();
      return;
    } catch (e) {
      console.warn("API coupon error, falling back to local check", e);
    }
  }

  // Local fallback có kiểm tra điều kiện đơn tối thiểu
  const localC = COUPONS[code];
  if (localC && localC.dangHoatDong) {
    const minReq = Math.max(0, Number(localC.donToiThieu || 0));
    if (minReq > 0 && subtotal < minReq) {
      appliedCoupon = null;
      const errText = `Đơn hàng từ ${formatVND(minReq)} trở lên mới dùng được mã ${code} (cần mua thêm ${formatVND(minReq - subtotal)})`;
      setFeedback(false, errText);
      showToast(errText, 'error');
    } else {
      appliedCoupon = localC.maGiamGia;
      const okText = `Áp dụng ${localC.maGiamGia} thành công!`;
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

function _estimateCheckoutCouponSavings(c, subtotal) {
  const baseSub = Math.max(0, Number(subtotal || 0));
  if (!c || baseSub <= 0) return 0;
  const pct = Number(c.phanTramGiam || 0);
  const directDiscount = pct > 0
    ? Math.min(Math.round(baseSub * pct / 100), Number(c.giamToiDa || 0) || baseSub)
    : Math.min(Number(c.khuyenMai || c.giamToiDa || 0), baseSub);
  const codeUp = String(c.maGiamGia || '').toUpperCase();
  const freeshipBonus = (baseSub < 300000 && codeUp.includes('FREESHIP')) ? 30000 : 0;
  return Math.max(0, directDiscount + freeshipBonus);
}

function renderCheckoutCoupons(subtotalVal = null) {
  const box = document.getElementById('checkoutAvailableCoupons');
  if (!box) return;
  const subtotal = subtotalVal !== null
    ? subtotalVal
    : getActiveCheckoutItems().reduce((sum, item) => sum + item.donGia * item.soLuong, 0);

  const activeList = Object.values(COUPONS || {}).filter(c => c && c.dangHoatDong && (typeof c.soLuong !== 'number' || c.soLuong > 0));
  if (activeList.length === 0) {
    box.innerHTML = `<p class="text-[11px] text-slate-400 italic">Hiện chưa có mã ưu đãi nào đang mở.</p>`;
    return;
  }

  const enriched = activeList.map(c => {
    const minReq = Math.max(0, Number(c.donToiThieu || 0));
    const eligible = subtotal > 0 && subtotal >= minReq;
    const savings = eligible ? _estimateCheckoutCouponSavings(c, subtotal) : 0;
    const potentialSavings = _estimateCheckoutCouponSavings(c, Math.max(subtotal, minReq));
    const missing = Math.max(0, minReq - subtotal);
    return { c, minReq, eligible, savings, potentialSavings, missing };
  });

  // Ưu tiên voucher đủ điều kiện có mức tiết kiệm thực tế cao nhất lên trên cùng
  enriched.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (a.eligible) {
      if (b.savings !== a.savings) return b.savings - a.savings;
      if (a.minReq !== b.minReq) return a.minReq - b.minReq;
    } else {
      if (a.missing !== b.missing) return a.missing - b.missing;
      if (b.potentialSavings !== a.potentialSavings) return b.potentialSavings - a.potentialSavings;
    }
    return String(a.c.maGiamGia || '').localeCompare(String(b.c.maGiamGia || ''));
  });

  const bestEligibleCode = (enriched[0] && enriched[0].eligible && enriched[0].savings > 0)
    ? String(enriched[0].c.maGiamGia || '').toUpperCase()
    : null;

  box.innerHTML = enriched.map(({ c, minReq, eligible, savings, missing }) => {
    const codeUp = String(c.maGiamGia || '').toUpperCase();
    const isApplied = appliedCoupon && appliedCoupon.toUpperCase() === codeUp;
    const isBest = Boolean(bestEligibleCode && codeUp === bestEligibleCode);
    const discountText = Number(c.phanTramGiam || 0) > 0
      ? `Giảm ${c.phanTramGiam}%`
      : `Giảm ${formatVND(c.khuyenMai || c.giamToiDa || 0)}`;

    return `
      <div class="p-2.5 rounded border flex items-center justify-between gap-2 transition ${
        isApplied
          ? 'bg-emerald-50 border-brand-500 ring-1 ring-brand-400'
          : (isBest
            ? 'bg-emerald-50/50 border-brand-400 hover:border-brand-500 hover:bg-emerald-50'
            : (eligible ? 'bg-white border-slate-200 hover:border-brand-400 hover:bg-emerald-50/30' : 'bg-slate-50 border-slate-200/80 opacity-75'))
      }">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-mono font-extrabold text-xs text-brand-700">${c.maGiamGia}</span>
            ${isBest ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-brand-600 text-white">Tốt nhất</span>` : ''}
            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">${discountText}</span>
            ${eligible && !isBest && savings > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200/80">-${formatVND(savings)}</span>` : ''}
            <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded ${minReq > 0 ? 'bg-amber-50 text-amber-800 border border-amber-200/80' : 'bg-slate-100 text-slate-600'}">
              ${minReq > 0 ? `Đơn từ ${formatVND(minReq)}` : 'Mọi đơn'}
            </span>
          </div>
          <p class="text-[10.5px] text-slate-500 mt-0.5 line-clamp-1">${c.moTa || discountText}</p>
          ${!eligible && minReq > 0 ? `<p class="text-[10px] font-bold text-amber-700 mt-0.5">Mua thêm ${formatVND(missing)} để áp dụng</p>` : ''}
        </div>
        ${isApplied ? `
          <span class="px-2.5 py-1 rounded bg-brand-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0">
            Đang dùng
          </span>
        ` : (eligible ? `
          <button type="button" onclick="applyCheckoutCoupon('${c.maGiamGia}')" class="px-2.5 py-1 rounded ${isBest ? 'bg-brand-600 hover:bg-brand-700 text-white border border-brand-600' : 'bg-emerald-50 hover:bg-brand-600 text-brand-700 hover:text-white border border-emerald-200 hover:border-brand-600'} text-[10.5px] font-bold whitespace-nowrap shrink-0 transition">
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
  const totalSelectedQty = items.reduce((sum, it) => sum + (Number(it.soLuong) || 0), 0);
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
        <img src="${item.hinhAnh}" alt="${item.tenGiongCay}" class="w-10 h-10 rounded object-cover shrink-0 border border-slate-200" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
        <div class="min-w-0 flex-1">
          <p class="font-bold text-slate-800 truncate">${item.tenGiongCay}</p>
          <p class="text-[11px] text-slate-500">${formatVND(item.donGia)} × <strong>${item.soLuong}</strong>${isReorder && item.tonKhoToiDa ? ` <span class="text-[10px] text-slate-400">(Tồn: ${item.tonKhoToiDa})</span>` : ''}</p>
        </div>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        ${isReorder ? `
          <div class="inline-flex items-center border border-slate-200 rounded bg-white">
            <button type="button" onclick="adjustCheckoutReorderQty(${idx}, -1)" class="w-6 h-6 text-slate-600 hover:bg-slate-100 font-bold text-xs transition">−</button>
            <span class="px-2 text-[11px] font-bold text-slate-800">${item.soLuong}</span>
            <button type="button" onclick="adjustCheckoutReorderQty(${idx}, 1)" class="w-6 h-6 text-slate-600 hover:bg-slate-100 font-bold text-xs transition">+</button>
          </div>
        ` : ''}
        <span class="font-extrabold text-brand-700 min-w-[68px] text-right">${formatVND(item.donGia * item.soLuong)}</span>
      </div>
    </div>
  `).join('');
}

function adjustCheckoutReorderQty(index, delta) {
  if (!Array.isArray(checkoutOverrideItems) || !checkoutOverrideItems[index]) return;
  const item = checkoutOverrideItems[index];
  const maxStock = Number(item.tonKhoToiDa || 999);
  const nextQty = (Number(item.soLuong) || 1) + delta;
  if (nextQty <= 0) {
    if (checkoutOverrideItems.length <= 1) {
      showToast('Đơn đặt lại cần có ít nhất 1 sản phẩm!', 'warning');
      return;
    }
    checkoutOverrideItems.splice(index, 1);
  } else if (nextQty > maxStock) {
    showToast(`Giống "${item.tenGiongCay}" hiện chỉ còn ${maxStock} bầu trong kho!`, 'warning');
    item.soLuong = maxStock;
  } else {
    item.soLuong = nextQty;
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
  const order = ORDERS.find(o => o.maDonHang === orderId && String(o.maNguoiDung) === String(currentUser.maNguoiDung));
  if (!order) {
    showToast('Không tìm thấy đơn hàng này trong tài khoản của bạn!', 'error');
    return;
  }
  if (!Array.isArray(order.chiTietDonHang) || order.chiTietDonHang.length === 0) {
    showToast('Đơn hàng cũ không có danh sách sản phẩm để đặt lại!', 'error');
    return;
  }

  const validItems = [];
  const skippedOutOfStock = [];
  const adjustedQtyNames = [];

  order.chiTietDonHang.forEach(it => {
    const liveProd = Array.isArray(PRODUCTS)
      ? PRODUCTS.find(p => String(p.maGiongCay) === String(it.maGiongCay))
      : null;
    const stock = liveProd ? Number(liveProd.soLuongTon || 0) : Number(it.soLuong || 1);
    if (liveProd && stock <= 0) {
      skippedOutOfStock.push(it.tenGiongCay || liveProd.tenGiongCay);
      return;
    }
    const desiredQty = Math.max(1, Number(it.soLuong || 1));
    const finalQty = liveProd ? Math.min(desiredQty, stock) : desiredQty;
    if (liveProd && finalQty < desiredQty) {
      adjustedQtyNames.push(`${liveProd.tenGiongCay} (còn ${stock})`);
    }
    validItems.push({
      maGiongCay: liveProd ? liveProd.maGiongCay : it.maGiongCay,
      tenGiongCay: liveProd ? liveProd.tenGiongCay : it.tenGiongCay,
      donGia: liveProd ? Number(liveProd.donGia) : Number(it.donGia || 0),
      donVi: liveProd ? (liveProd.donVi || it.donVi || 'Cây giống F1') : (it.donVi || 'Cây giống F1'),
      soLuong: finalQty,
      tonKhoToiDa: liveProd ? stock : 999,
      hinhAnh: (liveProd && liveProd.hinhAnh) ? liveProd.hinhAnh : (it.hinhAnh || '/static/images/hoanong-placeholder.svg')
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
    checkoutReorderOrderId = reorderOrder.maDonHang;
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

  renderCheckoutItemsPreview();

  const defName = (currentUser.hoTen || '').trim();
  const defPhone = (currentUser.soDienThoai || '').trim();
  const defAddr = (currentUser.diaChi || '').trim();

  const defNameEl = document.getElementById('defaultAddrName');
  const defPhoneEl = document.getElementById('defaultAddrPhone');
  const defAddrEl = document.getElementById('defaultAddrText');
  if (defNameEl) defNameEl.innerText = defName || 'Chưa cập nhật tên';
  if (defPhoneEl) defPhoneEl.innerText = defPhone || 'Chưa có SĐT';
  if (defAddrEl) defAddrEl.innerText = defAddr || 'Chưa có địa chỉ mặc định trong tài khoản';

  renderSavedOtherAddresses();

  const defaultRadio = document.getElementById('addrModeDefault');
  const otherRadio = document.getElementById('addrModeOther');

  if (reorderOrder) {
    const oldName = (reorderOrder.tenNguoiNhan || '').trim();
    const oldPhone = (reorderOrder.soDienThoai || '').trim();
    const oldAddr = (reorderOrder.diaChi || '').trim();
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
    if (noteEl) noteEl.value = _stripSystemOrderNotes(reorderOrder.ghiChu);

    const oldIsOnline = isOnlinePaymentMethod(reorderOrder.phuongThucThanhToan);
    const targetPmValue = oldIsOnline ? 'BANK_QR' : 'COD';
    const pmRadio = document.querySelector(`input[name="paymentMethod"][value="${targetPmValue}"]`);
    if (pmRadio) pmRadio.checked = true;
    toggleQRPreview(oldIsOnline);
  } else {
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

  const defKey = `${(currentUser.hoTen || '').trim()}|${(currentUser.soDienThoai || '').trim()}|${(currentUser.diaChi || '').trim()}`.toLowerCase();
  const seen = new Set([defKey]);
  const saved = [];
  (ORDERS || []).forEach(o => {
    if (String(o.maNguoiDung) !== String(currentUser.maNguoiDung)) return;
    const n = (o.tenNguoiNhan || '').trim();
    const p = (o.soDienThoai || '').trim();
    const a = (o.diaChi || '').trim();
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

const VN_PROVINCES_API_BASE = 'https://provinces.open-api.vn/api';
let _vnProvincesCache = null;
const _vnDistrictsCache = {};
const _vnWardsCache = {};

function _getVnAddressIds(prefix) {
  return {
    prov: `${prefix}Province`,
    dist: `${prefix}District`,
    ward: `${prefix}Ward`,
    street: `${prefix}Street`,
    full: prefix === 'profile' ? 'accountProfileAddress' : (prefix === 'reg' ? 'regAddress' : 'orderAddress')
  };
}

async function initVnAddressPicker(prefix = 'order') {
  const ids = _getVnAddressIds(prefix);
  const provEl = document.getElementById(ids.prov);
  const distEl = document.getElementById(ids.dist);
  const wardEl = document.getElementById(ids.ward);
  const streetEl = document.getElementById(ids.street);
  if (!provEl) return;

  if (streetEl) streetEl.value = '';
  if (distEl) {
    distEl.innerHTML = '<option value="">-- Quận / Huyện --</option>';
    distEl.disabled = true;
  }
  if (wardEl) {
    wardEl.innerHTML = '<option value="">-- Phường / Xã --</option>';
    wardEl.disabled = true;
  }

  if (!_vnProvincesCache) {
    provEl.innerHTML = '<option value="">Đang tải 63 Tỉnh/Thành...</option>';
    try {
      const res = await fetch(`${VN_PROVINCES_API_BASE}/p/`);
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) _vnProvincesCache = list;
      }
    } catch (e) {
      console.warn('Không thể tải API Tỉnh/Thành VN:', e);
    }
  }

  if (Array.isArray(_vnProvincesCache) && _vnProvincesCache.length > 0) {
    provEl.innerHTML = '<option value="">-- Tỉnh / Thành phố --</option>' +
      _vnProvincesCache.map(p => `<option value="${p.code}">${p.name}</option>`).join('');
  } else {
    provEl.innerHTML = '<option value="">Không tải được API (nhập tay bên dưới)</option>';
  }
}

async function onVnProvinceChange(prefix = 'order') {
  const ids = _getVnAddressIds(prefix);
  const provEl = document.getElementById(ids.prov);
  const distEl = document.getElementById(ids.dist);
  const wardEl = document.getElementById(ids.ward);
  if (!provEl || !distEl || !wardEl) return;

  const provCode = provEl.value;
  wardEl.innerHTML = '<option value="">-- Phường / Xã --</option>';
  wardEl.disabled = true;

  if (!provCode) {
    distEl.innerHTML = '<option value="">-- Quận / Huyện --</option>';
    distEl.disabled = true;
    syncVnComposedAddress(prefix);
    return;
  }

  let districts = _vnDistrictsCache[provCode];
  if (!districts) {
    distEl.disabled = true;
    distEl.innerHTML = '<option value="">Đang tải Quận/Huyện...</option>';
    try {
      const res = await fetch(`${VN_PROVINCES_API_BASE}/p/${encodeURIComponent(provCode)}?depth=2`);
      if (res.ok) {
        const data = await res.json();
        districts = Array.isArray(data?.districts) ? data.districts : [];
        _vnDistrictsCache[provCode] = districts;
      }
    } catch (e) {
      districts = [];
    }
  }

  distEl.innerHTML = '<option value="">-- Quận / Huyện --</option>' +
    (districts || []).map(d => `<option value="${d.code}">${d.name}</option>`).join('');
  distEl.disabled = !(districts && districts.length > 0);
  syncVnComposedAddress(prefix);
}

async function onVnDistrictChange(prefix = 'order') {
  const ids = _getVnAddressIds(prefix);
  const distEl = document.getElementById(ids.dist);
  const wardEl = document.getElementById(ids.ward);
  if (!distEl || !wardEl) return;

  const distCode = distEl.value;
  if (!distCode) {
    wardEl.innerHTML = '<option value="">-- Phường / Xã --</option>';
    wardEl.disabled = true;
    syncVnComposedAddress(prefix);
    return;
  }

  let wards = _vnWardsCache[distCode];
  if (!wards) {
    wardEl.disabled = true;
    wardEl.innerHTML = '<option value="">Đang tải Phường/Xã...</option>';
    try {
      const res = await fetch(`${VN_PROVINCES_API_BASE}/d/${encodeURIComponent(distCode)}?depth=2`);
      if (res.ok) {
        const data = await res.json();
        wards = Array.isArray(data?.wards) ? data.wards : [];
        _vnWardsCache[distCode] = wards;
      }
    } catch (e) {
      wards = [];
    }
  }

  wardEl.innerHTML = '<option value="">-- Phường / Xã --</option>' +
    (wards || []).map(w => `<option value="${w.code}">${w.name}</option>`).join('');
  wardEl.disabled = !(wards && wards.length > 0);
  syncVnComposedAddress(prefix);
}

function syncVnComposedAddress(prefix = 'order') {
  const ids = _getVnAddressIds(prefix);
  const provEl = document.getElementById(ids.prov);
  const distEl = document.getElementById(ids.dist);
  const wardEl = document.getElementById(ids.ward);
  const streetEl = document.getElementById(ids.street);
  const fullEl = document.getElementById(ids.full);
  if (!fullEl) return;

  const street = (streetEl?.value || '').trim();
  const wardName = wardEl?.value ? (wardEl.options[wardEl.selectedIndex]?.text || '').trim() : '';
  const distName = distEl?.value ? (distEl.options[distEl.selectedIndex]?.text || '').trim() : '';
  const provName = provEl?.value ? (provEl.options[provEl.selectedIndex]?.text || '').trim() : '';

  const parts = [street, wardName, distName, provName].filter(Boolean);
  if (parts.length > 0) {
    fullEl.value = parts.join(', ');
  }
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
    initVnAddressPicker('order');
    if (nameEl) { nameEl.required = true; nameEl.value = prefill ? (prefill.name || '') : ''; }
    if (phoneEl) { phoneEl.required = true; phoneEl.value = prefill ? (prefill.phone || '') : ''; }
    if (addrEl) { addrEl.required = true; addrEl.value = prefill ? (prefill.address || '') : ''; }
    if (!prefill) setTimeout(() => nameEl?.focus(), 50);
  } else {
    defaultBox?.classList.remove('hidden');
    otherBox?.classList.add('hidden');
    if (nameEl) { nameEl.required = false; nameEl.value = (currentUser?.hoTen || '').trim(); }
    if (phoneEl) { phoneEl.required = false; phoneEl.value = (currentUser?.soDienThoai || '').trim(); }
    if (addrEl) { addrEl.required = false; addrEl.value = (currentUser?.diaChi || '').trim(); }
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
  const orderId = activeVietQrSession?.payment?.maDonHang;
  closeVietQrModal();

  if (orderId && isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/payments/${encodeURIComponent(orderId)}/cancel`, {
        method: 'POST'
      });
      if (res.ok) {
        const data = await res.json();
        if (data.donHang) {
          const idx = ORDERS.findIndex(o => o.maDonHang === data.donHang.maDonHang);
          if (idx > -1) ORDERS[idx] = data.donHang;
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
  const order = ORDERS.find(o => o.maDonHang === orderId);
  if (!order) return;
  let bankCfg = { maNganHang: 'TPB', tenNganHang: 'TPBank', soTaiKhoan: '93171828888', tenChuTaiKhoan: 'TRAN NGOC QUI', daCauHinhSepay: true };
  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/payments/config`);
      if (res.ok) bankCfg = await res.json();
    } catch (e) {}
  }
  const digits = String(order.maDonHang).replace(/\D/g, '');
  const transferContent = digits ? `HOANONG DH${digits}` : `HOANONG ${order.maDonHang}`;
  const qrUrl = `https://img.vietqr.io/image/${bankCfg.maNganHang}-${bankCfg.soTaiKhoan}-compact2.png?amount=${Math.max(0, Number(order.tongTien || 0))}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(bankCfg.tenChuTaiKhoan)}`;
  closeRoleModal();
  openVietQrPaymentModal(order, {
    maDonHang: order.maDonHang,
    soTien: order.tongTien,
    noiDungChuyenKhoan: transferContent,
    maNganHang: bankCfg.maNganHang,
    tenNganHang: bankCfg.tenNganHang,
    soTaiKhoan: bankCfg.soTaiKhoan,
    tenChuTaiKhoan: bankCfg.tenChuTaiKhoan,
    duongDanQr: qrUrl,
    daCauHinhSepay: bankCfg.daCauHinhSepay
  }, order.chiTietDonHang || []);
}

function openVietQrPaymentModal(orderObj, paymentInfo, orderedItems, opts = {}) {
  stopVietQrTimers();
  activeVietQrSession = {
    order: orderObj,
    payment: paymentInfo,
    amount: paymentInfo.soTien,
    orderedItems: orderedItems || orderObj.chiTietDonHang || [],
    skipCartRemoval: Boolean(opts && opts.skipCartRemoval),
    remainingSeconds: 600
  };

  document.getElementById('vietqrOrderId').innerText = '#' + paymentInfo.maDonHang;
  document.getElementById('vietqrModalImg').src = paymentInfo.duongDanQr;
  document.getElementById('vietqrBankName').innerText = paymentInfo.tenNganHang || 'TPBank';
  document.getElementById('vietqrAccountNo').innerText = paymentInfo.soTaiKhoan;
  document.getElementById('vietqrAccountName').innerText = paymentInfo.tenChuTaiKhoan;
  document.getElementById('vietqrAmountText').innerText = formatVND(paymentInfo.soTien);
  document.getElementById('vietqrTransferContent').innerText = paymentInfo.noiDungChuyenKhoan;
  document.getElementById('vietqrCountdown').innerText = '10:00';

  const statusBanner = document.getElementById('vietqrStatusBanner');
  if (statusBanner) {
    statusBanner.className = 'mt-4 p-3 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-xs flex items-center justify-center gap-2.5 font-semibold';
    statusBanner.innerHTML = `<span id="vietqrStatusText">Đang tự động kiểm tra giao dịch từ ${paymentInfo.tenNganHang} / MoMo...</span>`;
  }

  document.getElementById('vietqrPaymentModalBackdrop').classList.remove('hidden');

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

  vietQrPollInterval = setInterval(() => {
    checkVietQrPaymentNow(false);
  }, 4000);
}

async function checkVietQrPaymentNow(isManualClick = false) {
  if (!activeVietQrSession || !isApiConnected) return;
  const orderId = activeVietQrSession.payment.maDonHang;
  const statusTextEl = document.getElementById('vietqrStatusText');

  if (isManualClick && statusTextEl) {
    statusTextEl.innerText = 'Đang kiểm tra giao dịch mới nhất từ SePay (TPBank)...';
  }

  try {
    const res = await fetch(`${API_BASE}/api/payments/${encodeURIComponent(orderId)}/check`);
    if (!res.ok) return;
    const data = await res.json();

    // Nếu người dùng đã đóng hoặc hủy modal QR trong lúc chờ phản hồi thì bỏ qua
    if (!activeVietQrSession || activeVietQrSession.payment.maDonHang !== orderId) return;

    if (data.daThanhToan) {
      stopVietQrTimers();
      const paidOrder = data.donHang || activeVietQrSession.order;
      const orderedItems = activeVietQrSession.orderedItems;
      const txInfo = data.giaoDich || null;

      const idx = ORDERS.findIndex(o => o.maDonHang === paidOrder.maDonHang);
      if (idx > -1) {
        ORDERS[idx] = paidOrder;
      } else {
        ORDERS.unshift(paidOrder);
      }

      // Chỉ xóa khỏi giỏ hàng nếu đơn được đặt từ giỏ hàng (không xóa khi đặt lại từ đơn cũ)
      if (!activeVietQrSession.skipCartRemoval) {
        removePurchasedItemsFromCart(orderedItems);
      }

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
  const finalOrderId = orderObj.maDonHang;
  document.getElementById('successOrderId').innerText = '#' + finalOrderId;
  document.getElementById('successName').innerText = orderObj.tenNguoiNhan;
  document.getElementById('successPhone').innerText = orderObj.soDienThoai;
  document.getElementById('successAddress').innerText = orderObj.diaChi;

  const titleEl = document.getElementById('successModalTitle');
  const paidBadge = document.getElementById('successPaidBadge');
  const paidText = document.getElementById('successPaidText');
  if (isPaidOnline) {
    if (titleEl) titleEl.innerText = 'Thanh Toán Thành Công!';
    if (paidBadge) paidBadge.classList.remove('hidden');
    if (paidText) {
      const amountLabel = txInfo?.soTienVao ? formatVND(txInfo.soTienVao) : formatVND(orderObj.tongTien);
      paidText.innerText = `Đã nhận ${amountLabel} qua VietQR / TPBank`;
    }
  } else {
    if (titleEl) titleEl.innerText = 'Đặt Hàng Thành Công!';
    if (paidBadge) paidBadge.classList.add('hidden');
  }

  const itemsList = orderedItems && orderedItems.length > 0 ? orderedItems : (orderObj.chiTietDonHang || []);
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
                  <p class="text-xs font-bold text-slate-800">${item.tenGiongCay}</p>
                  <p class="text-[10px] text-slate-400">SL: x${item.soLuong}</p>
                </div>
                <button onclick="closeSuccessModal(); viewOrderPlantGuide(${item.maGiongCay}, '${finalOrderId}')" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded shadow-xs transition flex items-center gap-1">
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
            Sau khi đơn hàng <strong>#${finalOrderId}</strong> được giao thành công và bạn bấm nút <strong>"Xác nhận đã nhận hàng"</strong> trong mục <em>Trạng thái đơn hàng</em>, cẩm nang kỹ thuật canh tác và mục đánh giá sản phẩm sẽ <strong>tự động mở khóa</strong>.
          </p>
        </div>
      `;
    }
  }

  document.getElementById('successModalBackdrop').classList.remove('hidden');
}

async function handlePlaceOrder(e) {
  e.preventDefault();

  const addrMode = document.querySelector('input[name="checkoutAddressMode"]:checked')?.value || 'default';
  const name = addrMode === 'other'
    ? document.getElementById('orderName').value.trim()
    : (currentUser?.hoTen || document.getElementById('orderName').value || '').trim();
  const phone = addrMode === 'other'
    ? document.getElementById('orderPhone').value.trim()
    : (currentUser?.soDienThoai || document.getElementById('orderPhone').value || '').trim();
  const address = addrMode === 'other'
    ? document.getElementById('orderAddress').value.trim()
    : (currentUser?.diaChi || document.getElementById('orderAddress').value || '').trim();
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
  const subtotal = orderedItems.reduce((sum, item) => sum + item.donGia * item.soLuong, 0);
  let discount = 0;
  if (appliedCoupon && COUPONS[appliedCoupon]) {
    const c = COUPONS[appliedCoupon];
    const minReq = Math.max(0, Number(c.donToiThieu || 0));
    if (c.dangHoatDong && subtotal >= minReq) {
      discount = c.phanTramGiam > 0
        ? Math.min(Math.round(subtotal * c.phanTramGiam / 100), c.giamToiDa || subtotal)
        : Math.min(c.khuyenMai || c.giamToiDa || 0, subtotal);
    }
  }
  const shipping = subtotal >= 300000 || (appliedCoupon && appliedCoupon.includes('FREESHIP')) ? 0 : 30000;
  const finalTotal = Math.max(0, subtotal - discount + shipping);

  const orderPayload = {
    maNguoiDung: currentUser?.maNguoiDung || 3,
    tenNguoiNhan: name,
    soDienThoai: phone,
    diaChi: address,
    ghiChu: note || null,
    phuongThucThanhToan: paymentMethod,
    maGiamGia: appliedCoupon || null,
    chiTietDonHang: orderedItems.map(i => ({
      maGiongCay: i.maGiongCay,
      tenGiongCay: i.tenGiongCay,
      donGia: i.donGia,
      donVi: i.donVi,
      soLuong: i.soLuong,
      hinhAnh: i.hinhAnh
    }))
  };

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
      const createdOrder = data.donHang;
      const paymentInfo = data.thanhToan;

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
        finalOrderId = serverOrder.maDonHang;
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
    maDonHang: finalOrderId,
    maNguoiDung: currentUser?.maNguoiDung || 3,
    tenNguoiNhan: name,
    soDienThoai: phone,
    diaChi: address,
    ghiChu: note || 'Đóng thùng bảo đảm giống cây F1',
    phuongThucThanhToan: paymentMethod,
    tamTinh: subtotal,
    soTienGiam: discount,
    phiVanChuyen: shipping,
    tongTien: finalTotal,
    trangThai: "Chờ xử lý",
    ngayDat: new Date().toLocaleDateString('vi-VN') + " " + new Date().toLocaleTimeString('vi-VN'),
    chiTietDonHang: orderedItems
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

