// ============================================================================
// SHOPPING CART: Lưu/Tải giỏ hàng localStorage & Thao tác ngăn kéo giỏ hàng
// ============================================================================

// Load & Save Cart riêng cho từng tài khoản người dùng (tương thích dữ liệu cũ trong localStorage)
function loadUserCart() {
  appliedCoupon = null;
  if (!currentUser) {
    cart = [];
    updateCartUI();
    return;
  }
  try {
    const userCartKey = `hoanong_cart_${currentUser.maNguoiDung}`;
    const saved = localStorage.getItem(userCartKey);
    const parsed = saved ? JSON.parse(saved) : [];
    if (Array.isArray(parsed)) {
      let migrated = false;
      cart = parsed.map(item => {
        if (item && item.maGiongCay === undefined && item.id !== undefined) {
          migrated = true;
          return {
            maGiongCay: item.id,
            tenGiongCay: item.name || '',
            donGia: Number(item.price || 0),
            donVi: item.unit || 'Bầu cây chuẩn F1',
            hinhAnh: item.image || '/static/images/hoanong-placeholder.svg',
            soLuong: Number(item.qty || 1),
            daChon: item.selected !== false
          };
        }
        return item;
      });
      if (migrated) persistCart();
    } else {
      cart = [];
    }
  } catch (e) {
    cart = [];
  }
  updateCartUI();
}

function persistCart() {
  if (!currentUser) return;
  try {
    const userCartKey = `hoanong_cart_${currentUser.maNguoiDung}`;
    localStorage.setItem(userCartKey, JSON.stringify(cart));
  } catch (e) {}
}


// ================= CART OPERATIONS =================
function addToCart(productId, quantity = 1) {
  if (!currentUser) {
    showToast('Bạn đang duyệt với tư cách Khách Vãng Lai. Vui lòng Đăng nhập tài khoản để đặt mua giống cây!', 'error');
    openLoginModal('customer');
    return;
  }
  const product = PRODUCTS.find(p => Number(p.maGiongCay) === Number(productId));
  if (!product) return;

  const availStock = Number(product.soLuongTon ?? INVENTORY[product.maGiongCay] ?? 0);
  if (availStock <= 0) {
    showToast(`Giống '${product.tenGiongCay}' đã hết hàng đợt thu hoạch hiện tại, vui lòng chờ đợt thu hoạch mới!`, 'error');
    return;
  }

  const existingIndex = cart.findIndex(item => Number(item.maGiongCay) === Number(productId));
  const currentInCart = existingIndex > -1 ? cart[existingIndex].soLuong : 0;
  if (currentInCart + quantity > availStock) {
    showToast(`Đợt thu hoạch hiện tại của '${product.tenGiongCay}' chỉ còn tối đa ${availStock} sản phẩm!`, 'error');
    return;
  }

  if (existingIndex > -1) {
    cart[existingIndex].soLuong += quantity;
    cart[existingIndex].daChon = true;
  } else {
    cart.push({
      maGiongCay: product.maGiongCay,
      tenGiongCay: product.tenGiongCay,
      donGia: product.donGia,
      donVi: product.donVi,
      hinhAnh: product.hinhAnh,
      soLuong: quantity,
      daChon: true
    });
  }

  persistCart();
  updateCartUI();
  showToast(`Đã thêm ${product.tenGiongCay} vào giỏ hàng!`, 'success');
}

function getSelectedCartItems() {
  return cart.filter(item => item.daChon !== false);
}

function toggleCartItemSelection(productId) {
  const item = cart.find(i => Number(i.maGiongCay) === Number(productId));
  if (!item) return;
  item.daChon = item.daChon === false ? true : false;
  persistCart();
  updateCartUI();
}

function toggleSelectAllCart(checked) {
  cart.forEach(item => { item.daChon = Boolean(checked); });
  persistCart();
  updateCartUI();
}

function removeSelectedCartItems() {
  const selectedCount = getSelectedCartItems().length;
  if (selectedCount === 0) {
    showToast('Chưa có sản phẩm nào được tích chọn!', 'info');
    return;
  }
  cart = cart.filter(item => item.daChon === false);
  persistCart();
  updateCartUI();
  showToast(`Đã xóa ${selectedCount} sản phẩm đã chọn khỏi giỏ hàng`, 'info');
}

function removePurchasedItemsFromCart(purchasedItems) {
  if (!Array.isArray(purchasedItems) || purchasedItems.length === 0) return;
  const purchasedIds = new Set(purchasedItems.map(i => String(i.maGiongCay)));
  cart = cart.filter(item => !purchasedIds.has(String(item.maGiongCay)));
  appliedCoupon = null;
  persistCart();
  updateCartUI();
}

function updateCartItemQty(productId, delta) {
  const index = cart.findIndex(item => Number(item.maGiongCay) === Number(productId));
  if (index === -1) return;

  if (delta > 0) {
    const product = PRODUCTS.find(p => Number(p.maGiongCay) === Number(productId));
    const availStock = Number(product?.soLuongTon ?? INVENTORY[productId] ?? 0);
    if (availStock <= 0) {
      showToast(`Giống '${cart[index].tenGiongCay}' đã hết hàng đợt thu hoạch hiện tại, vui lòng chờ đợt mới!`, 'error');
      return;
    }
    if (cart[index].soLuong + delta > availStock) {
      showToast(`Đợt thu hoạch hiện tại của '${cart[index].tenGiongCay}' chỉ còn tối đa ${availStock} sản phẩm!`, 'error');
      return;
    }
  }

  cart[index].soLuong += delta;
  if (cart[index].soLuong <= 0) {
    cart.splice(index, 1);
  }

  persistCart();
  updateCartUI();
}

function removeCartItem(productId) {
  cart = cart.filter(item => Number(item.maGiongCay) !== Number(productId));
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

  // Chuẩn hóa mặc định daChon = true
  cart.forEach(item => {
    if (typeof item.daChon === 'undefined') item.daChon = true;
  });

  const totalItemsInCart = cart.reduce((sum, item) => sum + item.soLuong, 0);
  const selectedItems = getSelectedCartItems();
  const selectedQtyTotal = selectedItems.reduce((sum, item) => sum + item.soLuong, 0);
  const subtotal = selectedItems.reduce((sum, item) => sum + item.donGia * item.soLuong, 0);

  const isReorderCheckout = Array.isArray(checkoutOverrideItems) && checkoutOverrideItems.length > 0;
  const activeCkItems = isReorderCheckout ? checkoutOverrideItems : selectedItems;
  const ckSubtotalVal = activeCkItems.reduce((sum, item) => sum + item.donGia * item.soLuong, 0);
  const couponBaseSubtotal = isReorderCheckout ? ckSubtotalVal : subtotal;

  const computeDiscountFor = (subVal) => {
    if (subVal <= 0 || !appliedCoupon || !COUPONS[appliedCoupon]) return 0;
    const c = COUPONS[appliedCoupon];
    const minReq = Math.max(0, Number(c.donToiThieu || 0));
    if (!c.dangHoatDong || (minReq > 0 && subVal < minReq)) return 0;
    return c.phanTramGiam > 0
      ? Math.min(Math.round(subVal * c.phanTramGiam / 100), c.giamToiDa || subVal)
      : Math.min(c.khuyenMai || c.giamToiDa || 0, subVal);
  };

  if (couponBaseSubtotal > 0 && appliedCoupon && COUPONS[appliedCoupon]) {
    const c = COUPONS[appliedCoupon];
    const minReq = Math.max(0, Number(c.donToiThieu || 0));
    if (!c.dangHoatDong || (minReq > 0 && couponBaseSubtotal < minReq)) {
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
    const isChecked = item.daChon !== false;
    return `
      <div class="flex items-center gap-2.5 p-3 rounded-md bg-white border ${isChecked ? 'border-emerald-200 shadow-sm' : 'border-slate-100 opacity-65'} transition">
        <input 
          type="checkbox" 
          ${isChecked ? 'checked' : ''} 
          onchange="toggleCartItemSelection(${item.maGiongCay})"
          class="w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
          title="Chọn sản phẩm này để mua"
        >
        <img src="${item.hinhAnh}" alt="${item.tenGiongCay}" class="w-14 h-14 rounded object-cover flex-shrink-0" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
        <div class="flex-1 min-w-0">
          <h4 class="font-heading font-bold text-xs text-slate-800 truncate">${item.tenGiongCay}</h4>
          <p class="text-[11px] text-slate-500 truncate">${item.donVi}</p>
          <p class="font-extrabold text-xs text-brand-700 mt-1">${formatVND(item.donGia)}</p>
        </div>
        <div class="flex items-center gap-1.5">
          <div class="flex items-center border border-slate-200 rounded bg-slate-50">
            <button onclick="updateCartItemQty(${item.maGiongCay}, -1)" class="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-slate-200 rounded-l-lg text-xs font-bold">-</button>
            <span class="w-6 text-center text-xs font-bold text-slate-800">${item.soLuong}</span>
            <button onclick="updateCartItemQty(${item.maGiongCay}, 1)" class="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-slate-200 rounded-r-lg text-xs font-bold">+</button>
          </div>
          <button onclick="removeCartItem(${item.maGiongCay})" class="p-1 text-slate-300 hover:text-rose-500 transition" title="Xóa">
            <i class="fa-solid fa-trash-can text-xs"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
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

