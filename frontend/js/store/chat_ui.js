let _custChatOpen = false;
let _custChatOrderTag = null;
let _custChatMessages = [];
let _custChatPollTimer = null;

let _salesChatThreads = [];
let _salesChatActiveCustomerId = null;
let _salesChatActiveCustomerInfo = null;
let _salesChatOrderTag = null;
let _salesChatMessages = [];
let _salesChatPollTimer = null;

function _chatEsc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function _isSalesChatTabVisible() {
  const roleModal = document.getElementById('roleCenterModalBackdrop');
  const salesView = document.getElementById('view_sales');
  const chatTab = document.getElementById('subTab_sales_chat');
  return Boolean(
    roleModal && !roleModal.classList.contains('hidden') &&
    salesView && !salesView.classList.contains('hidden') &&
    chatTab && !chatTab.classList.contains('hidden')
  );
}

function _stopChatPolls() {
  if (_custChatPollTimer) { clearInterval(_custChatPollTimer); _custChatPollTimer = null; }
  if (_salesChatPollTimer) { clearInterval(_salesChatPollTimer); _salesChatPollTimer = null; }
}

function syncChatFloatingVisibility() {
  const fabBtn = document.getElementById('customerChatFabBtn');
  const widget = document.getElementById('customerChatWidget');
  if (!fabBtn) return;

  const role = currentUser?.vaiTro || 'guest';
  const showForCustomerOrGuest = role === 'guest' || role === 'customer';
  fabBtn.classList.toggle('hidden', !showForCustomerOrGuest);

  if (!showForCustomerOrGuest && widget) {
    widget.classList.add('hidden');
    _custChatOpen = false;
    if (_custChatPollTimer) { clearInterval(_custChatPollTimer); _custChatPollTimer = null; }
  }

  refreshChatUnreadBadges();
}

async function refreshChatUnreadBadges() {
  if (!isApiConnected || !currentUser) {
    const b = document.getElementById('customerChatUnreadBadge');
    if (b) b.classList.add('hidden');
    return;
  }
  try {
    const role = currentUser.vaiTro || 'customer';
    if (role === 'customer') {
      const res = await fetch(`${API_BASE}/api/chat/unread-count?vaiTroXem=KhachHang&maKhachHang=${currentUser.maNguoiDung}`);
      if (!res.ok) return;
      const data = await res.json();
      const cnt = Number(data.soTinChuaDoc || 0);
      const badge = document.getElementById('customerChatUnreadBadge');
      if (badge) {
        badge.textContent = cnt > 99 ? '99+' : String(cnt);
        badge.classList.toggle('hidden', cnt <= 0 || _custChatOpen);
      }
    }
  } catch (e) {}
}

function _renderCustomerChatOrderTag() {
  const wrap = document.getElementById('customerChatOrderTagWrap');
  const textEl = document.getElementById('customerChatOrderTagText');
  if (!wrap || !textEl) return;
  if (_custChatOrderTag) {
    textEl.textContent = `Đang hỏi về đơn #${_custChatOrderTag}`;
    wrap.classList.remove('hidden');
  } else {
    wrap.classList.add('hidden');
  }
}

function clearCustomerChatOrderTag() {
  _custChatOrderTag = null;
  _renderCustomerChatOrderTag();
}

function toggleCustomerChatWidget() {
  if (_custChatOpen) {
    closeCustomerChatWidget();
  } else {
    openCustomerChatWidget(null);
  }
}

async function openCustomerChatWidget(orderCode = null) {
  if (!currentUser) {
    showToast('Vui lòng đăng nhập tài khoản Khách hàng để chat với người bán!', 'info');
    if (typeof openLoginModal === 'function') openLoginModal('customer');
    return;
  }
  if (currentUser.vaiTro === 'sales' || currentUser.vaiTro === 'admin') {
    if (typeof openRoleModal === 'function') openRoleModal('sales');
    if (typeof handleWorkspaceSidebarClick === 'function') handleWorkspaceSidebarClick('sales', 'chat');
    return;
  }
  if (orderCode) _custChatOrderTag = String(orderCode).trim();
  _renderCustomerChatOrderTag();

  const widget = document.getElementById('customerChatWidget');
  if (widget) widget.classList.remove('hidden');
  _custChatOpen = true;
  const badge = document.getElementById('customerChatUnreadBadge');
  if (badge) badge.classList.add('hidden');

  await loadCustomerChatMessages(false);
  document.getElementById('customerChatInput')?.focus();

  if (_custChatPollTimer) clearInterval(_custChatPollTimer);
  _custChatPollTimer = setInterval(() => {
    if (_custChatOpen && currentUser && currentUser.vaiTro === 'customer') {
      loadCustomerChatMessages(true);
    } else if (_custChatPollTimer) {
      clearInterval(_custChatPollTimer);
      _custChatPollTimer = null;
    }
  }, 4000);
}

function closeCustomerChatWidget() {
  _custChatOpen = false;
  document.getElementById('customerChatWidget')?.classList.add('hidden');
  if (_custChatPollTimer) {
    clearInterval(_custChatPollTimer);
    _custChatPollTimer = null;
  }
}

function _renderMessageBubbles(listEl, messages, viewerIsCustomer) {
  if (!listEl) return;
  if (!Array.isArray(messages) || messages.length === 0) {
    listEl.innerHTML = `
      <div class="h-full flex flex-col items-center justify-center text-center text-slate-400 p-6 space-y-1.5">
        <i class="fa-regular fa-comments text-2xl text-emerald-500/70"></i>
        <p class="text-xs font-semibold text-slate-500">Chưa có tin nhắn nào</p>
        <p class="text-[11px]">Hãy gửi tin nhắn để trao đổi trực tiếp về cây giống, đơn hàng hoặc trả hàng!</p>
      </div>
    `;
    return;
  }

  const prevScrollBottom = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight;
  const shouldStickBottom = prevScrollBottom < 60 || listEl.dataset.firstLoad === '1';
  listEl.dataset.firstLoad = '0';

  listEl.innerHTML = messages.map(m => {
    const isCustomerMsg = m.vaiTroGui === 'KhachHang' || m.vaiTroGui === 'customer';
    const isMine = viewerIsCustomer ? isCustomerMsg : !isCustomerMsg;
    const senderLabel = isCustomerMsg
      ? (m.tenNguoiGui || 'Khách hàng')
      : `${m.tenNguoiGui || 'Người bán'} (Shop)`;
    return `
      <div class="flex flex-col ${isMine ? 'items-end' : 'items-start'}">
        <span class="text-[10px] text-slate-400 mb-0.5 px-1">${_chatEsc(senderLabel)} • ${_chatEsc(m.ngayGui || '')}</span>
        <div class="max-w-[82%] rounded-lg px-3 py-2 text-xs leading-relaxed shadow-2xs ${
          isMine
            ? 'bg-brand-600 text-white rounded-br-none'
            : 'bg-white text-slate-800 border border-slate-200 rounded-bl-none'
        }">
          ${m.maDonHang ? `<div class="text-[10px] font-mono font-bold mb-1 ${isMine ? 'text-emerald-100' : 'text-brand-700'}">Đơn #${_chatEsc(m.maDonHang)}</div>` : ''}
          <div class="whitespace-pre-wrap break-words">${_chatEsc(m.noiDung)}</div>
        </div>
      </div>
    `;
  }).join('');

  if (shouldStickBottom) {
    listEl.scrollTop = listEl.scrollHeight;
  }
}

async function loadCustomerChatMessages(silent = false) {
  const listEl = document.getElementById('customerChatMessages');
  if (!listEl || !currentUser || !isApiConnected) return;
  if (!silent && _custChatMessages.length === 0) {
    listEl.dataset.firstLoad = '1';
    listEl.innerHTML = `<p class="text-center text-xs text-slate-400 py-8">Đang tải cuộc trò chuyện...</p>`;
  }
  try {
    const res = await fetch(`${API_BASE}/api/chat/messages?maKhachHang=${currentUser.maNguoiDung}&vaiTroXem=KhachHang`);
    if (!res.ok) return;
    const data = await res.json();
    const msgs = Array.isArray(data.tinNhan) ? data.tinNhan : [];
    const changed = msgs.length !== _custChatMessages.length ||
      (msgs.length > 0 && msgs[msgs.length - 1].maTinNhan !== _custChatMessages[_custChatMessages.length - 1]?.maTinNhan);
    if (!silent || changed) {
      if (!silent) listEl.dataset.firstLoad = '1';
      _custChatMessages = msgs;
      _renderMessageBubbles(listEl, _custChatMessages, true);
    }
  } catch (e) {}
}

async function sendCustomerChatMessage(ev) {
  if (ev) ev.preventDefault();
  if (!currentUser || !isApiConnected) {
    showToast('Vui lòng đăng nhập và kết nối máy chủ để gửi tin nhắn!', 'error');
    return;
  }
  const input = document.getElementById('customerChatInput');
  const text = (input?.value || '').trim();
  if (!text) return;

  const btn = document.getElementById('customerChatSendBtn');
  if (btn) btn.disabled = true;
  try {
    const res = await fetch(`${API_BASE}/api/chat/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        maKhachHang: currentUser.maNguoiDung,
        maNguoiGui: currentUser.maNguoiDung,
        vaiTroGui: 'KhachHang',
        maDonHang: _custChatOrderTag || null,
        noiDung: text
      })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.detail || 'Không thể gửi tin nhắn!', 'error');
      return;
    }
    if (input) input.value = '';
    if (_custChatOrderTag) {
      _custChatOrderTag = null;
      _renderCustomerChatOrderTag();
    }
    if (data.tinNhan) {
      _custChatMessages.push(data.tinNhan);
      const listEl = document.getElementById('customerChatMessages');
      if (listEl) listEl.dataset.firstLoad = '1';
      _renderMessageBubbles(listEl, _custChatMessages, true);
    } else {
      await loadCustomerChatMessages(false);
    }
  } catch (e) {
    showToast('Lỗi kết nối khi gửi tin nhắn', 'error');
  } finally {
    if (btn) btn.disabled = false;
    input?.focus();
  }
}

function _renderSalesChatOrderTag() {
  const wrap = document.getElementById('salesChatOrderTagWrap');
  const textEl = document.getElementById('salesChatOrderTagText');
  if (!wrap || !textEl) return;
  if (_salesChatOrderTag) {
    textEl.textContent = `Đính kèm đơn #${_salesChatOrderTag}`;
    wrap.classList.remove('hidden');
  } else {
    wrap.classList.add('hidden');
  }
}

function clearSalesChatOrderTag() {
  _salesChatOrderTag = null;
  _renderSalesChatOrderTag();
}

function renderSalesChatThreadsList() {
  const listEl = document.getElementById('salesChatThreadsList');
  const countEl = document.getElementById('salesChatUnreadSummary');
  if (!listEl) return;

  const totalUnread = _salesChatThreads.reduce((s, t) => s + Number(t.soTinChuaDoc || 0), 0);
  if (countEl) {
    countEl.textContent = totalUnread > 0 ? `${totalUnread} tin chưa đọc` : `${_salesChatThreads.length} hội thoại`;
  }

  if (_salesChatThreads.length === 0) {
    listEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">Chưa có khách hàng nào nhắn tin. Bạn có thể bấm <strong>Nhắn khách</strong> từ danh sách đơn hàng để bắt đầu.</div>`;
    return;
  }

  listEl.innerHTML = _salesChatThreads.map(t => {
    const isActive = Number(_salesChatActiveCustomerId) === Number(t.maKhachHang);
    const unread = Number(t.soTinChuaDoc || 0);
    const initial = String(t.tenKhachHang || 'K').trim().charAt(0).toUpperCase();
    return `
      <button type="button" onclick="selectSalesChatCustomer(${t.maKhachHang})" class="w-full text-left p-3 border-b border-slate-100 transition flex items-start gap-2.5 ${
        isActive ? 'bg-emerald-50/95 border-l-4 border-l-brand-600' : 'bg-white hover:bg-emerald-50/40'
      }">
        <span class="w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
          isActive ? 'bg-brand-600 text-white' : 'bg-emerald-100 text-brand-800'
        }">${_chatEsc(initial)}</span>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-1">
            <p class="text-xs font-bold ${isActive ? 'text-brand-900' : 'text-slate-900'} truncate">${_chatEsc(t.tenKhachHang)}</p>
            <span class="text-[10px] text-slate-400 shrink-0">${_chatEsc((t.ngayGuiCuoi || '').slice(0, 16))}</span>
          </div>
          ${t.soDienThoai ? `<p class="text-[10px] text-slate-400">${_chatEsc(t.soDienThoai)}</p>` : ''}
          <p class="text-[11px] text-slate-600 truncate mt-0.5">${(t.vaiTroGuiCuoi !== 'KhachHang' && t.vaiTroGuiCuoi !== 'customer') ? '<span class="text-brand-700 font-semibold">Shop:</span> ' : ''}${_chatEsc(t.tinNhanCuoi)}</p>
        </div>
        ${unread > 0 ? `<span class="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold shrink-0">${unread}</span>` : ''}
      </button>
    `;
  }).join('');
}

async function loadSalesChatThreads(silent = false) {
  if (!isApiConnected) return;
  try {
    const res = await fetch(`${API_BASE}/api/chat/threads`);
    if (!res.ok) return;
    const data = await res.json();
    _salesChatThreads = Array.isArray(data.danhSachHoiThoai) ? data.danhSachHoiThoai : [];
    renderSalesChatThreadsList();

    if (!_salesChatActiveCustomerId && _salesChatThreads.length > 0 && !silent) {
      await selectSalesChatCustomer(_salesChatThreads[0].maKhachHang);
    } else if (_salesChatActiveCustomerId) {
      await loadSalesChatMessages(true);
    }
  } catch (e) {}

  if (!_salesChatPollTimer) {
    _salesChatPollTimer = setInterval(() => {
      if (_isSalesChatTabVisible()) {
        loadSalesChatThreads(true);
      } else {
        clearInterval(_salesChatPollTimer);
        _salesChatPollTimer = null;
      }
    }, 4000);
  }
}

async function selectSalesChatCustomer(maKhachHang, orderCode = null) {
  _salesChatActiveCustomerId = Number(maKhachHang);
  if (orderCode) _salesChatOrderTag = String(orderCode).trim();
  _renderSalesChatOrderTag();

  const thread = _salesChatThreads.find(t => Number(t.maKhachHang) === _salesChatActiveCustomerId);
  const orderFallback = ORDERS.find(o => Number(o.maNguoiDung) === _salesChatActiveCustomerId);
  _salesChatActiveCustomerInfo = {
    maKhachHang: _salesChatActiveCustomerId,
    tenKhachHang: thread?.tenKhachHang || orderFallback?.tenNguoiNhan || `Khách hàng #${_salesChatActiveCustomerId}`,
    soDienThoai: thread?.soDienThoai || orderFallback?.soDienThoai || ''
  };

  const titleEl = document.getElementById('salesChatActiveCustomerName');
  const subEl = document.getElementById('salesChatActiveCustomerSub');
  const formEl = document.getElementById('salesChatForm');
  if (titleEl) titleEl.textContent = _salesChatActiveCustomerInfo.tenKhachHang;
  if (subEl) subEl.textContent = _salesChatActiveCustomerInfo.soDienThoai ? `SĐT: ${_salesChatActiveCustomerInfo.soDienThoai}` : `Mã KH #${_salesChatActiveCustomerId}`;
  if (formEl) formEl.classList.remove('hidden');

  if (thread) thread.soTinChuaDoc = 0;
  renderSalesChatThreadsList();
  await loadSalesChatMessages(false);
  document.getElementById('salesChatInput')?.focus();
}

async function openSalesChatWithCustomer(maKhachHang, orderCode = null) {
  if (typeof switchSubTab === 'function') switchSubTab('sales', 'chat');
  await loadSalesChatThreads(true);
  await selectSalesChatCustomer(maKhachHang, orderCode);
}

async function loadSalesChatMessages(silent = false) {
  const listEl = document.getElementById('salesChatMessages');
  if (!listEl || !_salesChatActiveCustomerId || !isApiConnected) return;
  if (!silent) {
    listEl.dataset.firstLoad = '1';
    listEl.innerHTML = `<p class="text-center text-xs text-slate-400 py-8">Đang tải tin nhắn...</p>`;
  }
  try {
    const viewerRole = currentUser?.vaiTro === 'admin' ? 'QuanTriVien' : 'NhanVienBanHang';
    const res = await fetch(`${API_BASE}/api/chat/messages?maKhachHang=${_salesChatActiveCustomerId}&vaiTroXem=${viewerRole}`);
    if (!res.ok) return;
    const data = await res.json();
    const msgs = Array.isArray(data.tinNhan) ? data.tinNhan : [];
    const changed = msgs.length !== _salesChatMessages.length ||
      (msgs.length > 0 && msgs[msgs.length - 1].maTinNhan !== _salesChatMessages[_salesChatMessages.length - 1]?.maTinNhan);
    if (!silent || changed) {
      if (!silent) listEl.dataset.firstLoad = '1';
      _salesChatMessages = msgs;
      _renderMessageBubbles(listEl, _salesChatMessages, false);
    }
  } catch (e) {}
}

async function sendSalesChatMessage(ev) {
  if (ev) ev.preventDefault();
  if (!_salesChatActiveCustomerId || !currentUser || !isApiConnected) {
    showToast('Vui lòng chọn một khách hàng trước khi gửi tin nhắn!', 'warning');
    return;
  }
  const input = document.getElementById('salesChatInput');
  const text = (input?.value || '').trim();
  if (!text) return;

  const btn = document.getElementById('salesChatSendBtn');
  if (btn) btn.disabled = true;
  try {
    const senderRole = currentUser.vaiTro === 'admin' ? 'QuanTriVien' : 'NhanVienBanHang';
    const res = await fetch(`${API_BASE}/api/chat/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        maKhachHang: _salesChatActiveCustomerId,
        maNguoiGui: currentUser.maNguoiDung,
        vaiTroGui: senderRole,
        maDonHang: _salesChatOrderTag || null,
        noiDung: text
      })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.detail || 'Không thể gửi tin nhắn!', 'error');
      return;
    }
    if (input) input.value = '';
    if (_salesChatOrderTag) {
      _salesChatOrderTag = null;
      _renderSalesChatOrderTag();
    }
    if (data.tinNhan) {
      _salesChatMessages.push(data.tinNhan);
      const listEl = document.getElementById('salesChatMessages');
      if (listEl) listEl.dataset.firstLoad = '1';
      _renderMessageBubbles(listEl, _salesChatMessages, false);
    }
    await loadSalesChatThreads(true);
  } catch (e) {
    showToast('Lỗi kết nối khi gửi tin nhắn cho khách hàng', 'error');
  } finally {
    if (btn) btn.disabled = false;
    input?.focus();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => syncChatFloatingVisibility(), 500);
});
