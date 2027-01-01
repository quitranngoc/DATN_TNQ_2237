const ROLE_CONFIG = {
  admin: {
    title: "Bảng Quản Trị Hệ Thống",
    icon: '',
    desc: "Quản lý tài khoản người dùng, cập nhật danh mục giống cây, đăng tin và xem báo cáo doanh thu.",
    badgeClass: "bg-amber-500 text-slate-950 font-extrabold"
  },
  customer: {
    title: "Đơn Hàng & Tài Khoản",
    icon: '',
    desc: "Cập nhật hồ sơ cá nhân, xem sản phẩm, đặt hàng, xem lịch sử mua hàng, tracking đơn & đánh giá.",
    badgeClass: "bg-brand-600 text-white font-bold"
  },
  sales: {
    title: "Bán Hàng",
    icon: '',
    desc: "Cập nhật trạng thái đơn hàng, quản lý thẻ giảm giá (vouchers) & phản hồi đánh giá khách hàng.",
    badgeClass: "bg-sky-600 text-white font-bold"
  },
  guide: {
    title: "Nhân Viên Canh Tác",
    icon: '',
    desc: "Quản lý giống cây, biên soạn cẩm nang kỹ thuật và cập nhật các đợt cây trồng.",
    badgeClass: "bg-brand-600 text-white font-bold"
  },
  guest: {
    title: "Cổng Thông Tin Khách Vãng Lai",
    icon: '',
    desc: "Đăng ký tài khoản thành viên mới, xem bài viết tin tức, xem đánh giá và tra cứu giống cây trồng.",
    badgeClass: "bg-slate-700 text-white font-bold"
  }
};

const WORKSPACE_MENUS = {
  admin: {
    accentIconBg: "bg-amber-500 text-slate-950",
    activeItemCls: "bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20",
    items: [
      { tab: "users", label: "Quản lý người dùng", icon: "fa-users" },
      { tab: "categories", label: "Cập nhật danh mục", icon: "fa-folder-tree" },
      { tab: "articles", label: "Đăng tin & Tin RSS", icon: "fa-newspaper", onSelect: () => loadAdminRssAndArticles() },
      { tab: "revenue", label: "Báo cáo & Doanh thu", icon: "fa-chart-line", onSelect: () => renderAdminRevenue(false) },
      { tab: "sepay", label: "Lịch sử giao dịch SePay", icon: "fa-building-columns", onSelect: () => loadAdminSepayTransactions() }
    ]
  },
  customer: {
    accentIconBg: "bg-brand-600 text-white",
    activeItemCls: "bg-brand-600 text-white shadow-lg shadow-brand-600/25",
    items: [
      { tab: "tracking", label: "Trạng thái đơn hàng", icon: "fa-truck-fast", onSelect: () => renderCustomerOrders() },
      { tab: "orders", label: "Lịch sử mua hàng", icon: "fa-receipt", onSelect: () => renderCustomerOrders() },
      { tab: "review", label: "Đánh giá & Phản hồi", icon: "fa-star", onSelect: () => renderCustomerReviewOrders() }
    ]
  },
  sales: {
    accentIconBg: "bg-sky-600 text-white",
    activeItemCls: "bg-sky-600 text-white shadow-lg shadow-sky-600/25",
    items: [
      { tab: "orders", label: "Cập nhật đơn hàng", icon: "fa-clipboard-list" },
      { tab: "coupons", label: "Thẻ giảm giá (Vouchers)", icon: "fa-ticket" },
      { tab: "flashsale", label: "Ưu đãi mùa giống", icon: "fa-bolt", onSelect: () => loadSalesFlashSale(false) },
      { tab: "reviews", label: "Thống kê & Đánh giá", icon: "fa-chart-pie" },
      { tab: "chat", label: "Chat khách hàng", icon: "fa-comment-dots", onSelect: () => loadSalesChatThreads(false) }
    ]
  },
  guide: {
    accentIconBg: "bg-brand-600 text-white",
    activeItemCls: "bg-brand-600 text-white shadow-lg shadow-brand-600/25",
    items: [
      { tab: "plants", label: "Giống cây & Cẩm nang", icon: "fa-seedling", onSelect: () => renderGuidePlants() },
      { tab: "batches", label: "Giống trồng", icon: "fa-tractor", onSelect: () => renderCultivationBatches() },
      { tab: "stats", label: "Thống kê canh tác", icon: "fa-chart-column", onSelect: () => loadGuideAnalytics() }
    ]
  },
  guest: {
    accentIconBg: "bg-slate-700 text-white",
    activeItemCls: "bg-slate-700 text-white",
    items: [
      { tab: "overview", label: "Tiện ích Khách vãng lai", icon: "fa-compass" }
    ]
  }
};

const WORKSPACE_ACTIVE_TABS = {
  admin: "users",
  customer: "tracking",
  sales: "orders",
  guide: "plants",
  guest: "overview"
};

function handleWorkspaceSidebarClick(role, tab) {
  switchSubTab(role, tab);
  const menu = WORKSPACE_MENUS[role];
  const item = menu?.items?.find(i => i.tab === tab);
  if (item && typeof item.onSelect === "function") {
    item.onSelect();
  }
}

function renderWorkspaceSidebar(role) {
  const navEl = document.getElementById("workspaceSidebarNav");
  const mobileBarEl = document.getElementById("workspaceMobileTabBar");
  const menu = WORKSPACE_MENUS[role] || WORKSPACE_MENUS.guest;
  const activeTab = WORKSPACE_ACTIVE_TABS[role] || (menu.items[0]?.tab || "");

  if (navEl) {
    navEl.innerHTML = menu.items.map(item => {
      const isActive = item.tab === activeTab;
      const cls = isActive
        ? `${menu.activeItemCls} font-extrabold`
        : "text-slate-300 hover:bg-slate-800/80 hover:text-white font-semibold";
      return `
        <button type="button" onclick="handleWorkspaceSidebarClick('${role}', '${item.tab}')"
          class="w-full flex items-center gap-2 px-3 py-2 rounded text-xs transition text-left ${cls}">
          
          <span class="truncate flex-1">${item.label}</span>
          ${isActive ? `<span class="text-slate-300">/</span>` : ""}
        </button>
      `;
    }).join("");
  }

  if (mobileBarEl) {
    if (!menu.items || menu.items.length <= 1) {
      mobileBarEl.innerHTML = "";
      mobileBarEl.classList.add("hidden");
    } else {
      mobileBarEl.classList.remove("hidden");
      mobileBarEl.innerHTML = menu.items.map(item => {
        const isActive = item.tab === activeTab;
        const cls = isActive
          ? `${menu.activeItemCls} font-extrabold`
          : "bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white font-semibold border border-slate-700/80";
        return `
          <button type="button" data-ws-mobile-tab="${item.tab}" onclick="handleWorkspaceSidebarClick('${role}', '${item.tab}')"
            class="px-3 py-1.5 rounded text-[11.5px] whitespace-nowrap shrink-0 transition ${cls}">
            ${item.label}
          </button>
        `;
      }).join("");
      const activeMobileBtn = mobileBarEl.querySelector(`[data-ws-mobile-tab="${activeTab}"]`);
      if (activeMobileBtn && typeof activeMobileBtn.scrollIntoView === "function") {
        activeMobileBtn.scrollIntoView({ inline: "nearest", block: "nearest" });
      }
    }
  }
}

function updateWorkspaceHeader(role, tab = null) {
  const cfg = ROLE_CONFIG[role] || ROLE_CONFIG.guest;
  const menu = WORKSPACE_MENUS[role] || WORKSPACE_MENUS.guest;
  const activeTab = tab || WORKSPACE_ACTIVE_TABS[role] || (menu.items[0]?.tab || "");
  const activeItem = menu.items.find(i => i.tab === activeTab) || menu.items[0];

  const bcRole = document.getElementById("workspaceBreadcrumbRole");
  const bcTab = document.getElementById("workspaceBreadcrumbTab");
  const heading = document.getElementById("workspaceActiveHeading");
  if (bcRole) bcRole.textContent = cfg.title;
  if (bcTab) bcTab.textContent = activeItem ? activeItem.label : "Tổng quan";
  if (heading) heading.textContent = activeItem ? activeItem.label : cfg.title;

  const toolbarKey = `${role}:${activeTab}`;
  document.querySelectorAll('#workspaceHeaderToolbar [data-ws-toolbar]').forEach(el => {
    if (el.getAttribute('data-ws-toolbar') === toolbarKey) {
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  });
}

function openRoleModal(requiredRole = null) {
  if (!currentUser) {
    if (requiredRole && requiredRole !== 'guest') {
      showToast(`Vui lòng đăng nhập tài khoản phù hợp (${ROLE_CONFIG[requiredRole]?.title || requiredRole}) để sử dụng chức năng này!`, 'info');
      openLoginModal(requiredRole);
      return;
    }
    currentActiveRole = 'guest';
  } else {
    // Mọi tài khoản đã đăng nhập đều được xem Đơn hàng & Hồ sơ cá nhân ('customer')
    const isPersonalPortal = requiredRole === 'customer';
    if (requiredRole && !isPersonalPortal && requiredRole !== currentUser.vaiTro && currentUser.vaiTro !== 'admin') {
      showToast(`Chức năng này dành riêng cho ${ROLE_CONFIG[requiredRole]?.title || requiredRole}! Bạn đang đăng nhập là ${currentUser.hoTen}.`, 'warning');
      return;
    }
    currentActiveRole = isPersonalPortal ? 'customer' : (requiredRole && currentUser.vaiTro === 'admin' ? requiredRole : currentUser.vaiTro);
  }

  closeAllFullPageViews('roleCenterModalBackdrop');
  syncSiteTopShellOffset();
  if (currentActiveRole === 'customer') {
    WORKSPACE_ACTIVE_TABS.customer = 'tracking';
  }
  switchRoleView(currentActiveRole);
  if (currentActiveRole === 'customer') {
    switchSubTab('customer', 'tracking');
  }
  document.getElementById('roleCenterModalBackdrop').classList.remove('hidden');
  syncBodyScrollLock();
  if (typeof pushAppRoute === 'function') {
    const activeTab = WORKSPACE_ACTIVE_TABS[currentActiveRole] || (WORKSPACE_MENUS[currentActiveRole]?.items?.[0]?.tab) || '';
    pushAppRoute(activeTab ? `/phan-he/${currentActiveRole}/${activeTab}` : `/phan-he/${currentActiveRole}`);
  }
  const scrollEl = document.getElementById('workspaceMainScroll');
  if (scrollEl) scrollEl.scrollTop = 0;
}

function closeRoleModal() {
  if (typeof closeGuideDetailModal === 'function') closeGuideDetailModal(true);
  const el = document.getElementById('roleCenterModalBackdrop');
  const wasOpen = el && !el.classList.contains('hidden');
  el?.classList.add('hidden');
  syncBodyScrollLock();
  if (wasOpen && typeof pushAppRoute === 'function') pushAppRoute('/');
}

function switchRoleView(role) {
  currentActiveRole = role;

  ['admin', 'customer', 'sales', 'guide', 'guest'].forEach(r => {
    const viewEl = document.getElementById(`view_${r}`);
    if (viewEl) {
      if (r === role) viewEl.classList.remove('hidden');
      else viewEl.classList.add('hidden');
    }
  });

  if (role === 'admin') {
    renderAdminUsers();
    renderAdminCategories();
    loadAdminRssAndArticles();
    renderAdminRevenue();
    loadAdminSepayTransactions(false);
  } else if (role === 'customer') {
    loadCustomerProfile();
    renderCustomerOrders();
    populateReviewProductSelect();
  } else if (role === 'sales') {
    renderSalesOrders();
    renderSalesCoupons();
    renderSalesReviews();
  } else if (role === 'guide') {
    populateVarietyCategorySelects();
    renderGuidePlants();
    populateBatchProductSelects();
    renderCultivationBatches();
  }

  renderWorkspaceSidebar(role);
  updateWorkspaceHeader(role);
}

function switchSubTab(role, tab) {
  if (typeof closeGuideDetailModal === 'function') closeGuideDetailModal(true);
  WORKSPACE_ACTIVE_TABS[role] = tab;

  const container = document.getElementById(`view_${role}`);
  if (!container) return;
  const buttons = container.querySelectorAll('.subtab-btn');
  buttons.forEach(btn => {
    btn.className = "subtab-btn px-3.5 py-1.5 rounded text-xs font-bold bg-white text-slate-600 border border-slate-200 whitespace-nowrap";
  });

  const contents = container.querySelectorAll('.subtab-content');
  contents.forEach(content => content.classList.add('hidden'));

  const activeBtn = document.getElementById(`subTabBtn_${role}_${tab}`);
  if (activeBtn) {
    let activeColor = "bg-slate-900 text-white";
    if (role === 'customer') activeColor = "bg-brand-600 text-white";
    if (role === 'sales') activeColor = "bg-sky-600 text-white";
    if (role === 'guide') activeColor = "bg-brand-600 text-white";
    activeBtn.className = `subtab-btn active px-3.5 py-1.5 rounded text-xs font-bold ${activeColor} whitespace-nowrap`;
  }
  const activeContent = document.getElementById(`subTab_${role}_${tab}`);
  if (activeContent) activeContent.classList.remove('hidden');

  renderWorkspaceSidebar(role);
  updateWorkspaceHeader(role, tab);
  if (typeof pushAppRoute === 'function') {
    const roleOpen = !document.getElementById('roleCenterModalBackdrop')?.classList.contains('hidden');
    if (roleOpen) pushAppRoute(`/phan-he/${role}/${tab}`);
  }

  const scrollEl = document.getElementById('workspaceMainScroll');
  if (scrollEl) scrollEl.scrollTop = 0;
}

function renderAdminUsers() {
  const tbody = document.getElementById('adminUsersTableBody');
  const countEl = document.getElementById('adminUserCount');
  if (!tbody) return;

  const q = (document.getElementById('adminUserSearch')?.value || '').trim().toLowerCase();
  const roleFilter = document.getElementById('adminUserFilterRole')?.value || 'all';
  const statusFilter = document.getElementById('adminUserFilterStatus')?.value || 'all';

  const filtered = USERS.filter(u => {
    const okRole = roleFilter === 'all' || u.vaiTro === roleFilter;
    const okStatus = statusFilter === 'all' || u.trangThai === statusFilter;
    const hay = `${u.maNguoiDung} ${u.tenDangNhap || ''} ${u.hoTen || ''} ${u.email || ''} ${u.soDienThoai || ''}`.toLowerCase();
    const okSearch = !q || hay.includes(q);
    return okRole && okStatus && okSearch;
  });

  if (countEl) countEl.innerText = `(${filtered.length}/${USERS.length} tài khoản)`;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-slate-400 text-xs">Không tìm thấy tài khoản nào khớp bộ lọc.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(u => {
    const isBlocked = u.trangThai === 'BiKhoa';
    const isAdmin = u.vaiTro === 'admin';

    return `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="p-3 font-mono font-bold text-slate-600 whitespace-nowrap">#${u.maNguoiDung}</td>
        <td class="p-3 font-bold text-slate-900">${escGuideHtml(u.tenDangNhap)}</td>
        <td class="p-3 font-semibold text-slate-800">${escGuideHtml(u.hoTen)}</td>
        <td class="p-3 text-slate-600">${escGuideHtml(u.email)}<br><span class="text-slate-400">${escGuideHtml(u.soDienThoai || '—')}</span></td>
        <td class="p-3">
          ${isAdmin ? `
            <span class="inline-flex items-center gap-1 bg-amber-100 text-amber-900 border border-amber-200 px-2.5 py-1 rounded font-bold text-[11px]">
              Quản trị viên
            </span>
          ` : `
            <select onchange="handleAdminChangeUserRole(${u.maNguoiDung}, this.value)" class="px-2.5 py-1.5 rounded border text-[11px] font-bold bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none ${
              u.vaiTro === 'sales' ? 'border-sky-300 text-sky-800 bg-sky-50/40' :
              u.vaiTro === 'guide' ? 'border-brand-300 text-brand-800 bg-brand-50/40' :
              'border-slate-200 text-slate-700'
            }">
              <option value="customer" ${u.vaiTro === 'customer' ? 'selected' : ''}>Khách hàng</option>
              <option value="sales" ${u.vaiTro === 'sales' ? 'selected' : ''}>Nhân viên bán hàng</option>
              <option value="guide" ${u.vaiTro === 'guide' ? 'selected' : ''}>Nhân viên canh tác</option>
            </select>
          `}
        </td>
        <td class="p-3">
          <span class="${isBlocked ? 'bg-rose-100 text-rose-700 border border-rose-200' : 'bg-brand-100 text-brand-700 border border-brand-200'} px-2.5 py-1 rounded font-bold text-[10px] whitespace-nowrap">
            ${isBlocked ? 'Đã khóa' : '● Hoạt động'}
          </span>
        </td>
        <td class="p-3 text-right">
          ${!isAdmin ? `
            <div class="inline-flex items-center gap-1.5">
              <button type="button" onclick="toggleUserStatus(${u.maNguoiDung})" class="px-2.5 py-1.5 rounded text-[11px] font-bold whitespace-nowrap ${isBlocked ? 'bg-brand-600 hover:bg-brand-700 text-white' : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'} transition">
                ${isBlocked ? ' Mở khóa' : ' Khóa'}
              </button>
              <button type="button" onclick="handleAdminDeleteUser(${u.maNguoiDung})" class="px-2.5 py-1.5 rounded text-[11px] font-bold whitespace-nowrap bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition" title="Xóa tài khoản">
                <i class="fa-solid fa-trash-can mr-1"></i> Xóa
              </button>
            </div>
          ` : '<span class="text-slate-400 italic text-[11px]">Quản trị tối cao</span>'}
        </td>
      </tr>
    `;
  }).join('');
}

async function handleAdminChangeUserRole(userId, newRole) {
  const user = USERS.find(u => Number(u.maNguoiDung) === Number(userId));
  if (!user) return;
  const oldRole = user.vaiTro;
  if (oldRole === newRole) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/admin/users/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaiTro: newRole })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể phân quyền tài khoản này!', 'error');
        renderAdminUsers();
        return;
      }
      user.vaiTro = data.user?.vaiTro || newRole;
      user.vaiTroDb = data.user?.vaiTroDb || user.vaiTroDb;
      renderAdminUsers();
      showToast(data.message || `Đã cập nhật vai trò cho ${user.hoTen}!`, 'success');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi phân quyền!', 'error');
      renderAdminUsers();
      return;
    }
  }

  user.vaiTro = newRole;
  renderAdminUsers();
  showToast(`Đã đổi vai trò tài khoản ${user.tenDangNhap} thành ${newRole}`, 'success');
}

async function toggleUserStatus(userId) {
  const user = USERS.find(u => Number(u.maNguoiDung) === Number(userId));
  if (!user) return;
  const newStatus = user.trangThai === 'BiKhoa' ? 'HoatDong' : 'BiKhoa';

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/admin/users/${userId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trangThai: newStatus })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể cập nhật trạng thái tài khoản!', 'error');
        return;
      }
      user.trangThai = newStatus;
      renderAdminUsers();
      showToast(data.message || `Đã ${newStatus === 'BiKhoa' ? 'khóa' : 'mở khóa'} tài khoản ${user.tenDangNhap}`, 'success');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi khóa/mở khóa tài khoản!', 'error');
      return;
    }
  }

  user.trangThai = newStatus;
  renderAdminUsers();
  showToast(`Đã ${newStatus === 'BiKhoa' ? 'khóa' : 'mở khóa'} tài khoản ${user.tenDangNhap}`, 'info');
}

async function handleAdminDeleteUser(userId) {
  const user = USERS.find(u => Number(u.maNguoiDung) === Number(userId));
  if (!user) return;
  const roleLabels = { sales: 'Nhân viên bán hàng', guide: 'Nhân viên canh tác', customer: 'Khách hàng', admin: 'Quản trị viên' };
  const confirmed = await showDeleteConfirmModal({
    title: 'Xác nhận xóa tài khoản?',
    targetLabel: `${user.hoTen} (@${user.tenDangNhap})`,
    targetMeta: `Email: ${user.email} • Vai trò: ${roleLabels[user.vaiTro] || user.vaiTro}`,
    warnings: [
      'Hành động này sẽ xóa vĩnh viễn tài khoản khỏi bảng NguoiDung trong MySQL và không thể khôi phục.',
      'Nếu tài khoản này đã phát sinh đơn hàng, đánh giá hoặc bài viết, hệ thống sẽ tự động chặn xóa để bảo vệ lịch sử dữ liệu (bạn có thể dùng nút Khóa để vô hiệu hóa thay thế).'
    ],
    confirmText: 'Xóa tài khoản'
  });
  if (!confirmed) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/admin/users/${userId}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể xóa tài khoản này!', 'error');
        return;
      }
      USERS = USERS.filter(u => Number(u.maNguoiDung) !== Number(userId));
      renderAdminUsers();
      showToast(data.message || `Đã xóa tài khoản ${user.tenDangNhap}!`, 'success');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi xóa tài khoản!', 'error');
      return;
    }
  }

  USERS = USERS.filter(u => Number(u.maNguoiDung) !== Number(userId));
  renderAdminUsers();
  showToast(`Đã xóa tài khoản ${user.tenDangNhap}`, 'info');
}

function resetAdminUserForm(hideCard = true) {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('adminNewUserName', '');
  setVal('adminNewUserEmail', '');
  setVal('adminNewUserPassword', '');
  setVal('adminNewUserPhone', '');
  setVal('adminNewUserAddress', '');
  setVal('adminNewUserRole', 'sales');
  if (hideCard) {
    document.getElementById('adminUserFormCard')?.classList.add('hidden');
  }
}

function openAdminUserFormForCreate() {
  resetAdminUserForm(false);
  const card = document.getElementById('adminUserFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  setTimeout(() => document.getElementById('adminNewUserName')?.focus(), 100);
}

async function handleAdminCreateUser() {
  const hoTen = (document.getElementById('adminNewUserName')?.value || '').trim();
  const email = (document.getElementById('adminNewUserEmail')?.value || '').trim().toLowerCase();
  const matKhau = document.getElementById('adminNewUserPassword')?.value || '';
  const soDienThoai = (document.getElementById('adminNewUserPhone')?.value || '').trim();
  const diaChi = (document.getElementById('adminNewUserAddress')?.value || '').trim();
  const vaiTro = document.getElementById('adminNewUserRole')?.value || 'sales';

  if (hoTen.length < 2) {
    showToast('Vui lòng nhập họ và tên (tối thiểu 2 ký tự)!', 'error');
    document.getElementById('adminNewUserName')?.focus();
    return;
  }
  if (!email.includes('@') || !email.split('@')[1]?.includes('.')) {
    showToast('Vui lòng nhập địa chỉ email hợp lệ!', 'error');
    document.getElementById('adminNewUserEmail')?.focus();
    return;
  }
  if (matKhau.length < 6) {
    showToast('Mật khẩu phải có tối thiểu 6 ký tự!', 'error');
    document.getElementById('adminNewUserPassword')?.focus();
    return;
  }

  const btn = document.getElementById('adminNewUserSubmitBtn');
  if (btn) btn.disabled = true;
  try {
    if (isApiConnected) {
      const res = await fetch(`${API_BASE}/api/admin/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hoTen, email, matKhau, soDienThoai, diaChi, vaiTro })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể tạo tài khoản mới!', 'error');
        return;
      }
      if (data.user) {
        USERS.push(data.user);
      } else {
        await syncActorsDataFromApi();
      }
      resetAdminUserForm(true);
      renderAdminUsers();
      showToast(data.message || `Đã tạo tài khoản ${hoTen} thành công!`, 'success');
      return;
    }

    const nextId = Math.max(0, ...USERS.map(u => Number(u.maNguoiDung) || 0)) + 1;
    USERS.push({
      maNguoiDung: nextId,
      tenDangNhap: email.split('@')[0],
      hoTen,
      email,
      soDienThoai,
      diaChi,
      vaiTro,
      trangThai: 'HoatDong'
    });
    resetAdminUserForm(true);
    renderAdminUsers();
    showToast(`Đã tạo tài khoản ${hoTen}!`, 'success');
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi tạo tài khoản!', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function resetAdminCategoryForm(hideCard = true) {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('adminCatEditId', '');
  setVal('adminCatName', '');
  setVal('adminCatSubName', '');
  setVal('adminCatDesc', '');
  const titleEl = document.getElementById('adminCatFormTitle');
  if (titleEl) titleEl.innerHTML = ` Thêm Danh Mục Mới`;
  const btnEl = document.getElementById('adminCatSubmitBtn');
  if (btnEl) btnEl.innerHTML = ` Lưu Danh Mục`;
  if (hideCard) {
    document.getElementById('adminCategoryFormCard')?.classList.add('hidden');
  }
}

function openAdminCategoryFormForCreate() {
  resetAdminCategoryForm(false);
  const card = document.getElementById('adminCategoryFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  setTimeout(() => document.getElementById('adminCatName')?.focus(), 100);
}

function loadAdminCategoryIntoForm(catId) {
  const c = CATEGORIES.find(item => String(item.maDanhMuc) === String(catId));
  if (!c) return;
  document.getElementById('adminCatEditId').value = String(c.maDanhMuc);
  document.getElementById('adminCatName').value = c.tenDanhMuc || '';
  document.getElementById('adminCatSubName').value = c.tenDanhMucCayGiong || '';
  document.getElementById('adminCatDesc').value = c.moTa || '';
  const titleEl = document.getElementById('adminCatFormTitle');
  const catCode = `#DM-${String(c.maDanhMuc).padStart(2, '0')}`;
  if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square text-amber-600"></i> Đang Cập Nhật Danh Mục ${escGuideHtml(catCode)} (${escGuideHtml(c.tenDanhMuc)})`;
  const btnEl = document.getElementById('adminCatSubmitBtn');
  if (btnEl) btnEl.innerHTML = ` Cập Nhật Danh Mục`;
  const card = document.getElementById('adminCategoryFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function renderAdminCategories() {
  const listEl = document.getElementById('adminCategoriesList');
  if (!listEl) return;

  const realCats = CATEGORIES.filter(c => String(c.maDanhMuc) !== 'all');
  const q = (document.getElementById('adminCatSearch')?.value || '').trim().toLowerCase();
  const filtered = realCats.filter(c => {
    const hay = `${c.maDanhMuc} ${c.tenDanhMuc || ''} ${c.tenDanhMucCayGiong || ''} ${c.moTa || ''}`.toLowerCase();
    return !q || hay.includes(q);
  });

  const badgeEl = document.getElementById('adminCatCountBadge');
  if (badgeEl) badgeEl.textContent = `(${filtered.length}/${realCats.length} danh mục)`;

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <tr>
        <td colspan="5" class="p-8 text-center text-xs text-slate-400">
          Chưa có danh mục nào khớp từ khóa tìm kiếm.
        </td>
      </tr>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(c => {
    const cid = c.maDanhMuc;
    const catCode = `#DM-${String(cid).padStart(2, '0')}`;
    const pCount = Number(c.soLuongGiong || 0);
    return `
      <tr class="hover:bg-slate-50/80 transition align-middle">
        <td class="px-3 py-2.5 font-mono font-bold text-slate-600 whitespace-nowrap">${escGuideHtml(catCode)}</td>
        <td class="px-3 py-2.5">
          <div class="font-heading font-bold text-slate-900">${escGuideHtml(c.tenDanhMuc)}</div>
          ${c.tenDanhMucCayGiong && c.tenDanhMucCayGiong !== c.tenDanhMuc ? `<div class="text-[11px] font-semibold text-brand-700">${escGuideHtml(c.tenDanhMucCayGiong)}</div>` : ''}
        </td>
        <td class="px-3 py-2.5 text-slate-500 max-w-md">
          <p class="line-clamp-2">${escGuideHtml(c.moTa || '—')}</p>
        </td>
        <td class="px-3 py-2.5 text-center whitespace-nowrap">
          <span class="px-2 py-0.5 rounded text-[11px] font-bold ${pCount > 0 ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'bg-slate-100 text-slate-500'}">
            ${pCount} giống
          </span>
        </td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <div class="inline-flex items-center gap-1.5">
            <button type="button" onclick="loadAdminCategoryIntoForm('${cid}')" class="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition">
              <i class="fa-solid fa-pen-to-square mr-1"></i>Sửa
            </button>
            <button type="button" onclick="handleAdminDeleteCategory('${cid}')" class="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition">
              <i class="fa-solid fa-trash-can mr-1"></i>Xóa
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function handleAdminSaveCategory() {
  const editId = (document.getElementById('adminCatEditId')?.value || '').trim();
  const tenDanhMuc = (document.getElementById('adminCatName')?.value || '').trim();
  const tenDanhMucCayGiong = (document.getElementById('adminCatSubName')?.value || '').trim();
  const moTa = (document.getElementById('adminCatDesc')?.value || '').trim();

  if (tenDanhMuc.length < 2) {
    showToast('Vui lòng nhập tên danh mục (tối thiểu 2 ký tự)!', 'error');
    return;
  }

  if (isApiConnected) {
    try {
      const url = editId
        ? `${API_BASE}/api/admin/categories/${encodeURIComponent(editId)}`
        : `${API_BASE}/api/admin/categories`;
      const method = editId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenDanhMuc, tenDanhMucCayGiong: tenDanhMucCayGiong || tenDanhMuc, moTa })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể lưu danh mục!', 'error');
        return;
      }
      resetAdminCategoryForm();
      await syncActorsDataFromApi();
      renderAdminCategories();
      showToast(data.message || (editId ? `Đã cập nhật danh mục '${tenDanhMuc}'!` : `Đã thêm danh mục '${tenDanhMuc}'!`), 'success');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi lưu danh mục!', 'error');
      return;
    }
  }

  showToast('Vui lòng chạy Backend API để lưu danh mục vào MySQL!', 'error');
}

async function handleAdminDeleteCategory(catId) {
  const c = CATEGORIES.find(item => String(item.maDanhMuc) === String(catId));
  const catCode = `#DM-${String(catId).padStart(2, '0')}`;
  const label = c ? `${c.tenDanhMuc} (${catCode})` : `#${catId}`;
  const pCount = Number(c?.soLuongGiong || 0);
  const warnings = [
    'Hành động này sẽ xóa vĩnh viễn danh mục khỏi bảng DanhMucGiongCay trong MySQL và không thể hoàn tác.'
  ];
  if (pCount > 0) {
    warnings.unshift(`Cảnh báo: Danh mục này hiện đang chứa ${pCount} cây giống — hệ thống sẽ chặn xóa cho đến khi bạn chuyển hoặc xóa các cây giống liên quan trước.`);
  }

  const confirmed = await showDeleteConfirmModal({
    title: 'Xác nhận xóa danh mục?',
    targetLabel: label,
    targetMeta: c?.moTa || '',
    warnings,
    confirmText: 'Xóa danh mục'
  });
  if (!confirmed) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/admin/categories/${encodeURIComponent(catId)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể xóa danh mục này!', 'error');
        return;
      }
      if (String(document.getElementById('adminCatEditId')?.value || '') === String(catId)) {
        resetAdminCategoryForm();
      }
      await syncActorsDataFromApi();
      renderAdminCategories();
      showToast(data.message || `Đã xóa danh mục ${label}!`, 'success');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi xóa danh mục!', 'error');
      return;
    }
  }

  showToast('Vui lòng kết nối Backend API để xóa danh mục!', 'error');
}

function resolveUploadedImageUrl(rawUrl) {
  const u = (rawUrl || '').trim();
  if (!u) return '';
  if (u.startsWith('/uploads/') && window.location.protocol === 'file:') {
    return `${API_BASE}${u}`;
  }
  return u;
}

function updateImageFieldPreview(targetInputId, previewBoxId) {
  const inputEl = document.getElementById(targetInputId);
  const boxEl = document.getElementById(previewBoxId);
  if (!inputEl || !boxEl) return;
  const val = (inputEl.value || '').trim();
  const alwaysVisible = boxEl.getAttribute('data-always-visible') === 'true';
  const clearBtn = document.getElementById(`${targetInputId}ClearBtn`);

  if (!val) {
    if (clearBtn) clearBtn.classList.add('hidden');
    if (alwaysVisible) {
      const imgEl = boxEl.querySelector('img');
      const textEl = boxEl.querySelector('span');
      if (imgEl) imgEl.src = '/static/images/hoanong-placeholder.svg';
      if (textEl) { textEl.textContent = ''; textEl.classList.add('hidden'); }
      boxEl.classList.remove('hidden');
    } else {
      boxEl.classList.add('hidden');
    }
    return;
  }

  if (clearBtn) clearBtn.classList.remove('hidden');
  const imgEl = boxEl.querySelector('img');
  const textEl = boxEl.querySelector('span');
  if (imgEl) {
    imgEl.src = resolveUploadedImageUrl(val);
    imgEl.onerror = () => {
      imgEl.src = '/static/images/hoanong-placeholder.svg';
    };
  }
  if (textEl) {
    textEl.textContent = val;
    if (alwaysVisible) textEl.classList.remove('hidden');
  }
  boxEl.classList.remove('hidden');
}

function clearImageField(targetInputId, previewBoxId) {
  const inputEl = document.getElementById(targetInputId);
  if (inputEl) inputEl.value = '';
  updateImageFieldPreview(targetInputId, previewBoxId);
}

async function handleUploadImageToField(fileInput, targetInputId, previewBoxId, btnId) {
  const file = fileInput?.files?.[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP, GIF)!', 'error');
    fileInput.value = '';
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    showToast('Ảnh vượt quá 10MB, vui lòng chọn ảnh dung lượng nhỏ hơn!', 'error');
    fileInput.value = '';
    return;
  }

  const btn = document.getElementById(btnId);
  const originalHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Đang tải...`;
  }

  try {
    if (!isApiConnected) {
      showToast('Vui lòng chạy máy chủ FastAPI để tải ảnh lên hệ thống!', 'error');
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/api/uploads/image`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) {
      showToast(data.detail || 'Không thể tải ảnh lên máy chủ!', 'error');
      return;
    }
    const finalUrl = resolveUploadedImageUrl(data.url);
    const targetEl = document.getElementById(targetInputId);
    if (targetEl) targetEl.value = finalUrl;
    updateImageFieldPreview(targetInputId, previewBoxId);
    showToast(data.message || 'Đã tải ảnh lên thành công!', 'success');
  } catch (err) {
    showToast('Lỗi kết nối máy chủ khi tải ảnh lên!', 'error');
  } finally {
    fileInput.value = '';
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
    }
  }
}

let ADMIN_ARTICLES = [];
let RSS_SOURCES = [];
let RSS_CONFIG = null;
let RSS_LOGS = [];
let adminArticleStatusFilter = 'all';

async function loadAdminRssAndArticles() {
  if (!isApiConnected) {
    ADMIN_ARTICLES = ARTICLES.slice();
    renderAdminArticles();
    return;
  }
  try {
    const [artRes, cfgRes, srcRes, logRes] = await Promise.all([
      fetch(`${API_BASE}/api/admin/articles?status_filter=all`),
      fetch(`${API_BASE}/api/admin/automation/rss/config`),
      fetch(`${API_BASE}/api/admin/automation/rss/sources`),
      fetch(`${API_BASE}/api/admin/automation/logs?limit=15`)
    ]);
    if (artRes.ok) ADMIN_ARTICLES = await artRes.json();
    if (cfgRes.ok) RSS_CONFIG = await cfgRes.json();
    if (srcRes.ok) RSS_SOURCES = await srcRes.json();
    if (logRes.ok) RSS_LOGS = await logRes.json();
  } catch (e) {
    console.warn('Could not load admin RSS & articles:', e);
  }
  renderRssControlPanel();
  renderAdminArticles();
}

async function loadAdminRssData() {
  await loadAdminRssAndArticles();
  showToast('Đã làm mới dữ liệu nguồn RSS & nhật ký!', 'info');
}

function toggleRssSettingsDrawer() {
  const el = document.getElementById('rssSettingsDrawer');
  if (el) el.classList.toggle('hidden');
  if (RSS_SOURCES.length === 0 && isApiConnected) {
    loadAdminRssAndArticles();
  }
}

function renderRssControlPanel() {
  if (RSS_CONFIG) {
    const modeSel = document.getElementById('rssPublishModeSelect');
    if (modeSel) modeSel.value = RSS_CONFIG.cheDoXuatBanTin || 'ChoDuyet';
    const maxSel = document.getElementById('rssMaxPerRunSelect');
    if (maxSel && Array.from(maxSel.options).some(o => Number(o.value) === Number(RSS_CONFIG.soBaiToiDaMoiLuot))) {
      maxSel.value = String(RSS_CONFIG.soBaiToiDaMoiLuot);
    }
  }

  const srcEl = document.getElementById('rssSourcesList');
  if (srcEl) {
    if (RSS_SOURCES.length === 0) {
      srcEl.innerHTML = `<p class="text-[11px] text-slate-400 py-2">Chưa có nguồn RSS nào.</p>`;
    } else {
      srcEl.innerHTML = RSS_SOURCES.map(s => `
        <div class="p-2 rounded bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <p class="font-bold text-slate-800 truncate">${escGuideHtml(s.tenNguon)}</p>
            <p class="text-[10px] text-slate-400 truncate font-mono">${escGuideHtml(s.duongDanRss)}</p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="handleToggleRssSource(${s.maNguon}, ${!s.dangBat})" class="px-2 py-1 rounded text-[10px] font-bold ${s.dangBat ? 'bg-brand-100 text-brand-800' : 'bg-slate-200 text-slate-600'} transition">
              ${s.dangBat ? 'Đang bật' : 'Đã tắt'}
            </button>
            <button type="button" onclick="handleDeleteRssSource(${s.maNguon})" class="p-1 text-rose-500 hover:text-rose-700" title="Xóa nguồn RSS">
              <i class="fa-solid fa-trash-can text-[11px]"></i>
            </button>
          </div>
        </div>
      `).join('');
    }
  }

  const logEl = document.getElementById('rssLogsList');
  if (logEl) {
    if (RSS_LOGS.length === 0) {
      logEl.innerHTML = `<p class="text-[11px] text-slate-400 py-4 text-center">Chưa có phiên quét RSS nào được ghi nhận.</p>`;
    } else {
      logEl.innerHTML = RSS_LOGS.map(l => `
        <div class="p-2.5 rounded bg-slate-50 border border-slate-200/80 space-y-1">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="font-bold text-[11px] text-slate-800">
              ${(l.kichHoat === 'TuDong' || l.kichHoat === 'scheduled') ? 'Chạy tự động' : 'Quét thủ công'} •
              <span class="${l.cheDoXuatBan === 'HienThi' ? 'text-brand-700' : 'text-amber-700'}">${l.cheDoXuatBan === 'HienThi' ? 'Công khai' : 'Chờ duyệt'}</span>
            </span>
            <span class="text-[10px] text-slate-400">${escGuideHtml(l.thoiGian)}</span>
          </div>
          <div class="flex flex-wrap gap-2 text-[10px] font-bold">
            <span class="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">Quét: ${l.soLuongQuet}</span>
            <span class="px-1.5 py-0.5 rounded bg-brand-50 border border-brand-200 text-brand-700">Tạo mới: ${l.soLuongTaoMoi}</span>
            <span class="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-700">Trùng GUID: ${l.soLuongTrung}</span>
            <span class="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700">Lọc bỏ: ${l.soLuongLocBo}</span>
          </div>
        </div>
      `).join('');
    }
  }
}

async function handleSaveRssConfig() {
  if (!isApiConnected) return;
  const cheDoXuatBanTin = document.getElementById('rssPublishModeSelect')?.value || 'ChoDuyet';
  const soBaiToiDaMoiLuot = parseInt(document.getElementById('rssMaxPerRunSelect')?.value || '3', 10);

  try {
    const res = await fetch(`${API_BASE}/api/admin/automation/rss/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cheDoXuatBanTin, soBaiToiDaMoiLuot })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Không thể lưu cấu hình RSS!', 'error');
      return;
    }
    RSS_CONFIG = data.config;
    renderRssControlPanel();
    showToast(data.message || 'Đã cập nhật cấu hình RSS!', 'success');
  } catch (e) {
    showToast('Lỗi kết nối khi lưu cấu hình RSS!', 'error');
  }
}

async function handleAddRssSource() {
  const tenNguon = (document.getElementById('newRssName')?.value || '').trim();
  const duongDanRss = (document.getElementById('newRssUrl')?.value || '').trim();
  if (!tenNguon || !duongDanRss) {
    showToast('Vui lòng nhập tên nguồn và đường dẫn RSS!', 'error');
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/api/admin/automation/rss/sources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenNguon, duongDanRss, chuyenMuc: 'Kỹ thuật canh tác', dangBat: true })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Không thể thêm nguồn RSS!', 'error');
      return;
    }
    document.getElementById('newRssName').value = '';
    document.getElementById('newRssUrl').value = '';
    await loadAdminRssAndArticles();
    showToast(data.message || 'Đã thêm nguồn RSS!', 'success');
  } catch (e) {
    showToast('Lỗi kết nối khi thêm nguồn RSS!', 'error');
  }
}

async function handleToggleRssSource(sourceId, dangBat) {
  try {
    const res = await fetch(`${API_BASE}/api/admin/automation/rss/sources/${sourceId}/toggle`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dangBat })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await loadAdminRssAndArticles();
      showToast(data.message || 'Đã cập nhật trạng thái nguồn RSS!', 'info');
    }
  } catch (e) {}
}

async function handleDeleteRssSource(sourceId) {
  try {
    const res = await fetch(`${API_BASE}/api/admin/automation/rss/sources/${sourceId}`, { method: 'DELETE' });
    if (res.ok) {
      await loadAdminRssAndArticles();
      showToast('Đã xóa nguồn RSS!', 'info');
    }
  } catch (e) {}
}

async function handleRunRssNow() {
  if (!isApiConnected) {
    showToast('Vui lòng chạy Backend FastAPI để quét tin RSS!', 'error');
    return;
  }
  const btn = document.getElementById('rssRunNowBtn');
  const resultBox = document.getElementById('rssLastRunResult');
  const cheDoXuatBan = document.getElementById('rssPublishModeSelect')?.value || 'ChoDuyet';
  const soBaiToiDa = parseInt(document.getElementById('rssMaxPerRunSelect')?.value || '3', 10);

  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Đang quét & trích xuất 1-1...`;
  }
  if (resultBox) {
    resultBox.classList.remove('hidden');
    resultBox.innerHTML = `Đang đọc nguồn RSS trồng trọt, lọc chủ đề, trích xuất toàn văn 1-1 nguyên bản và tải ảnh đại diện...`;
  }

  try {
    const res = await fetch(`${API_BASE}/api/admin/automation/rss/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cheDoXuatBan, soBaiToiDa })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Lỗi khi quét tin RSS!', 'error');
      if (resultBox) resultBox.innerHTML = `<span class="text-rose-600 font-bold">Lỗi: ${escGuideHtml(data.detail || 'Không thể chạy quét RSS')}</span>`;
      return;
    }

    if (resultBox) {
      const cleanSummary = String(data.message || '').split(' | ')[0].trim();
      resultBox.innerHTML = `<p class="font-bold text-brand-800">${escGuideHtml(cleanSummary)}</p>`;
    }

    await syncActorsDataFromApi();
    await loadAdminRssAndArticles();
    if (data.soLuongTaoMoi > 0 && cheDoXuatBan === 'ChoDuyet') {
      setAdminArticleStatusFilter('ChoDuyet');
    }
    showToast(data.soLuongTaoMoi > 0 ? `Đã lưu ${data.soLuongTaoMoi} bài tin tức mới (nguyên bản 1-1)!` : 'Không có tin mới (các tin đều đã tồn tại hoặc ngoài chủ đề).', data.soLuongTaoMoi > 0 ? 'success' : 'info');
  } catch (e) {
    showToast('Lỗi kết nối máy chủ khi chạy quét tin RSS!', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

function setAdminArticleStatusFilter(st) {
  adminArticleStatusFilter = st;
  ['all', 'ChoDuyet', 'HienThi', 'TuChoi'].forEach(key => {
    const b = document.getElementById(`adminArtFilter_${key}`);
    if (!b) return;
    if (key === st) {
      b.className = 'px-3 py-1 rounded text-[11px] font-bold bg-slate-900 text-white transition';
    } else if (key === 'ChoDuyet') {
      b.className = 'px-3 py-1 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition';
    } else {
      b.className = 'px-3 py-1 rounded text-[11px] font-bold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition';
    }
  });
  renderAdminArticles();
}

async function handleAdminChangeArticleStatus(articleId, newStatus) {
  if (!isApiConnected) return;
  try {
    const res = await fetch(`${API_BASE}/api/admin/articles/${articleId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trangThai: newStatus })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Không thể đổi trạng thái bài viết!', 'error');
      return;
    }
    await syncActorsDataFromApi();
    await loadAdminRssAndArticles();
    renderArticles();
    showToast(data.message || 'Đã cập nhật trạng thái bài viết!', 'success');
  } catch (e) {
    showToast('Lỗi kết nối máy chủ!', 'error');
  }
}

function resetAdminArticleForm(hideCard = true) {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('adminPostEditId', '');
  setVal('adminPostTitle', '');
  setVal('adminPostThumb', '');
  setVal('adminPostSummary', '');
  setVal('adminPostContent', '');
  updateImageFieldPreview('adminPostThumb', 'adminPostThumbPreview');
  const titleEl = document.getElementById('adminArticleFormTitle');
  if (titleEl) titleEl.innerHTML = ` Soạn Thảo Bài Viết &amp; Đăng Tin Mới`;
  const btnEl = document.getElementById('adminPostSubmitBtn');
  if (btnEl) btnEl.innerHTML = ` Xuất Bản Bài Viết`;
  if (hideCard) {
    document.getElementById('adminArticleFormCard')?.classList.add('hidden');
  }
}

function openAdminArticleFormForCreate() {
  resetAdminArticleForm(false);
  const card = document.getElementById('adminArticleFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  setTimeout(() => document.getElementById('adminPostTitle')?.focus(), 100);
}

function loadAdminArticleIntoForm(articleId) {
  const pool = ADMIN_ARTICLES.length > 0 ? ADMIN_ARTICLES : ARTICLES;
  const a = pool.find(item => Number(item.maBaiViet) === Number(articleId));
  if (!a) return;
  document.getElementById('adminPostEditId').value = a.maBaiViet;
  document.getElementById('adminPostTitle').value = a.tieuDe || '';
  const catSel = document.getElementById('adminPostCategory');
  if (catSel) {
    if (!Array.from(catSel.options).some(o => o.value === a.loaiBaiViet)) {
      const opt = document.createElement('option');
      opt.value = a.loaiBaiViet || 'Tin tức';
      opt.textContent = a.loaiBaiViet || 'Tin tức';
      catSel.appendChild(opt);
    }
    catSel.value = a.loaiBaiViet || 'Tin tức';
  }
  document.getElementById('adminPostThumb').value = a.hinhAnh || '';
  updateImageFieldPreview('adminPostThumb', 'adminPostThumbPreview');
  document.getElementById('adminPostSummary').value = a.moTaTomTat || '';
  document.getElementById('adminPostContent').value = a.noiDung || '';

  const titleEl = document.getElementById('adminArticleFormTitle');
  const artCode = `#BV-${a.maBaiViet}`;
  if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square text-amber-600"></i> Đang Chỉnh Sửa Bài Viết ${escGuideHtml(artCode)}`;
  const btnEl = document.getElementById('adminPostSubmitBtn');
  if (btnEl) btnEl.innerHTML = ` Lưu Chỉnh Sửa Bài Viết`;

  const card = document.getElementById('adminArticleFormCard');
  if (card) {
    card.classList.remove('hidden');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function renderAdminArticles() {
  const listEl = document.getElementById('adminArticlesManageList');
  if (!listEl) return;

  const sourceList = ADMIN_ARTICLES.length > 0 ? ADMIN_ARTICLES : ARTICLES;
  const pendingCount = sourceList.filter(a => a.trangThai === 'ChoDuyet').length;
  const pendingBadge = document.getElementById('adminPendingArtCount');
  if (pendingBadge) pendingBadge.textContent = `(${pendingCount})`;

  const q = (document.getElementById('adminArticleSearch')?.value || '').trim().toLowerCase();
  const filtered = sourceList.filter(a => {
    const st = a.trangThai || 'HienThi';
    const okStatus = adminArticleStatusFilter === 'all' || st === adminArticleStatusFilter;
    const hay = `${a.maBaiViet} #bv-${a.maBaiViet} ${a.tieuDe || ''} ${a.loaiBaiViet || ''} ${a.moTaTomTat || ''} ${a.tacGia || ''} ${a.tenNguonTin || ''}`.toLowerCase();
    return okStatus && (!q || hay.includes(q));
  });

  const badgeEl = document.getElementById('adminArticleCountBadge');
  if (badgeEl) badgeEl.textContent = `(${filtered.length}/${sourceList.length} bài viết)`;

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <tr>
        <td colspan="6" class="p-8 text-center text-xs text-slate-400">
          Chưa có bài viết nào khớp trạng thái hoặc từ khóa tìm kiếm.
        </td>
      </tr>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(a => {
    const st = a.trangThai || 'HienThi';
    const statusBadge = st === 'ChoDuyet'
      ? `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold whitespace-nowrap">Chờ duyệt</span>`
      : st === 'TuChoi'
        ? `<span class="px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold whitespace-nowrap">Đã từ chối</span>`
        : `<span class="px-2 py-0.5 rounded bg-brand-100 text-brand-800 border border-brand-200 text-[10px] font-bold whitespace-nowrap">Công khai</span>`;
    const relCount = Array.isArray(a.giongLienQuan) && a.giongLienQuan.length > 0
      ? a.giongLienQuan.length
      : (Array.isArray(a.danhSachMaGiong) ? a.danhSachMaGiong.length : 0);

    return `
      <tr class="transition align-middle">
        <td class="px-3 py-2.5 max-w-md">
          <div class="inline-flex items-center gap-2.5 min-w-0 text-left max-w-full">
            <img src="${escGuideHtml(resolveUploadedImageUrl(a.hinhAnh))}" alt="${escGuideHtml(a.tieuDe)}" class="w-10 h-10 rounded object-cover flex-shrink-0 border border-slate-200 bg-slate-50" onerror="this.onerror=null; this.src='/static/images/hoanong-placeholder.svg';">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="font-mono text-[10px] font-bold text-slate-400 shrink-0">#BV-${String(a.maBaiViet).padStart(2, '0')}</span>
                <span class="font-heading font-bold text-slate-900 truncate" title="${escGuideHtml(a.tieuDe)}">${escGuideHtml(a.tieuDe)}</span>
              </div>
              <p class="text-[11px] text-slate-500 line-clamp-1 mt-0.5">${escGuideHtml(a.moTaTomTat || '')}</p>
            </div>
          </div>
        </td>
        <td class="px-3 py-2.5 whitespace-nowrap">
          <span class="inline-block px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">${escGuideHtml(a.loaiBaiViet || 'Tin tức')}</span>
        </td>
        <td class="px-3 py-2.5 text-center whitespace-nowrap">
          ${relCount > 0 ? `<span class="px-2 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200 text-[10px] font-bold">${relCount} SP</span>` : `<span class="text-slate-400">—</span>`}
        </td>
        <td class="px-3 py-2.5 whitespace-nowrap">${statusBadge}</td>
        <td class="px-3 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">${escGuideHtml(a.ngayDang || '—')}</td>
        <td class="px-3 py-2.5 text-right whitespace-nowrap">
          <div class="inline-flex items-center gap-1">
            ${st !== 'HienThi' ? `
              <button type="button" onclick="handleAdminChangeArticleStatus(${a.maBaiViet}, 'HienThi')" class="px-2 py-1 rounded bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold transition">Duyệt</button>
            ` : ''}
            ${st === 'ChoDuyet' ? `
              <button type="button" onclick="handleAdminChangeArticleStatus(${a.maBaiViet}, 'TuChoi')" class="px-2 py-1 rounded bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-rose-700 border border-slate-200 text-[11px] font-bold transition">Từ chối</button>
            ` : ''}
            <button type="button" onclick="openArticleModal(${a.maBaiViet}, true)" class="px-2 py-1 rounded bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-[11px] font-bold transition" title="Xem bài viết">
              <i class="fa-regular fa-eye"></i>
            </button>
            <button type="button" onclick="loadAdminArticleIntoForm(${a.maBaiViet})" class="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition" title="Sửa bài viết">
              <i class="fa-solid fa-pen-to-square"></i>
            </button>
            <button type="button" onclick="handleAdminDeleteArticle(${a.maBaiViet})" class="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition" title="Xóa bài viết">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function handleAdminPublishArticle() {
  const editId = (document.getElementById('adminPostEditId')?.value || '').trim();
  const tieuDe = (document.getElementById('adminPostTitle')?.value || '').trim();
  const loaiBaiViet = document.getElementById('adminPostCategory')?.value || 'Tin tức';
  const hinhAnh = (document.getElementById('adminPostThumb')?.value || '').trim() || '/static/images/hoanong-placeholder.svg';
  const moTaTomTat = (document.getElementById('adminPostSummary')?.value || '').trim();
  const noiDung = (document.getElementById('adminPostContent')?.value || '').trim();

  if (!tieuDe || !noiDung) {
    showToast('Vui lòng điền đủ tiêu đề và nội dung chi tiết bài viết!', 'error');
    return;
  }

  if (isApiConnected) {
    try {
      const url = editId
        ? `${API_BASE}/api/admin/articles/${editId}`
        : `${API_BASE}/api/admin/articles`;
      const method = editId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tieuDe, loaiBaiViet, moTaTomTat: moTaTomTat || noiDung.slice(0, 150), noiDung, hinhAnh })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể lưu bài viết!', 'error');
        return;
      }
      resetAdminArticleForm();
      await syncActorsDataFromApi();
      await loadAdminRssAndArticles();
      renderArticles();
      showToast(editId ? `Đã cập nhật bài viết "${tieuDe}" thành công!` : `Đã đăng bài viết "${tieuDe}" thành công!`, 'success');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi lưu bài viết!', 'error');
      return;
    }
  }

  showToast('Vui lòng kết nối Backend API để lưu bài viết vào MySQL!', 'error');
}

async function handleAdminDeleteArticle(articleId) {
  const pool = ADMIN_ARTICLES.length > 0 ? ADMIN_ARTICLES : ARTICLES;
  const a = pool.find(item => Number(item.maBaiViet) === Number(articleId));
  const confirmed = await showDeleteConfirmModal({
    title: 'Xác nhận xóa bài viết?',
    targetLabel: a ? `${a.tieuDe} (#BV-${String(a.maBaiViet).padStart(2, '0')})` : `#${articleId}`,
    targetMeta: a ? `Chuyên mục: ${a.loaiBaiViet} • Ngày đăng: ${a.ngayDang}` : '',
    warnings: [
      'Bài viết sẽ bị xóa vĩnh viễn khỏi bảng BaiViet trong MySQL và không còn hiển thị trên trang chủ.'
    ],
    confirmText: 'Xóa bài viết'
  });
  if (!confirmed) return;

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/admin/articles/${articleId}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể xóa bài viết!', 'error');
        return;
      }
      if (String(document.getElementById('adminPostEditId')?.value || '') === String(articleId)) {
        resetAdminArticleForm();
      }
      await syncActorsDataFromApi();
      await loadAdminRssAndArticles();
      renderArticles();
      showToast(data.message || 'Đã xóa bài viết thành công!', 'success');
      return;
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi xóa bài viết!', 'error');
      return;
    }
  }

  ARTICLES = ARTICLES.filter(item => Number(item.maBaiViet) !== Number(articleId));
  renderAdminArticles();
  renderArticles();
  showToast('Đã xóa bài viết', 'info');
}

function _getOrderStatusBadgeClass(status) {
  if (status === 'Giao thành công') return 'bg-brand-100 text-brand-800 border-brand-200';
  if (status === 'Đang vận chuyển') return 'bg-sky-100 text-sky-800 border-sky-200';
  if (status === 'Đã hủy') return 'bg-rose-100 text-rose-700 border-rose-200';
  return 'bg-amber-100 text-amber-800 border-amber-200';
}

async function renderAdminRevenue(showFeedback = false) {
  const cardsContainer = document.getElementById('adminRevenueCards');
  const statusBreakEl = document.getElementById('adminOrderStatusBreakdown');
  const pmBreakEl = document.getElementById('adminPaymentMethodBreakdown');
  const topProdContainer = document.getElementById('adminTopProductsList');
  const recentOrdersContainer = document.getElementById('adminRecentOrdersList');

  let report = null;
  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/admin/reports/revenue`);
      if (res.ok) {
        report = await res.json();
      }
    } catch (e) {
      console.warn('Could not load revenue report from API:', e);
    }
  }

  // Fallback tính chuẩn từ dữ liệu hiện có nếu chưa kết nối API
  if (!report) {
    const validOrders = ORDERS.filter(o => o.trangThai !== 'Đã hủy');
    const completed = ORDERS.filter(o => o.trangThai === 'Giao thành công');
    const cancelled = ORDERS.filter(o => o.trangThai === 'Đã hủy');
    const totalRev = validOrders.reduce((s, o) => s + (o.tongTien || 0), 0);
    const confirmedRev = validOrders
      .filter(o => o.trangThai === 'Giao thành công' || o.daThanhToan)
      .reduce((s, o) => s + (o.tongTien || 0), 0);
    const soldMap = {};
    let totalSoldQty = 0;
    validOrders.forEach(o => {
      (o.chiTietDonHang || []).forEach(it => {
        const qty = Number(it.soLuong || 0);
        const rev = qty * Number(it.donGia || 0);
        totalSoldQty += qty;
        if (!soldMap[it.tenGiongCay]) soldMap[it.tenGiongCay] = { tenGiongCay: it.tenGiongCay, soLuongBan: 0, doanhThu: 0 };
        soldMap[it.tenGiongCay].soLuongBan += qty;
        soldMap[it.tenGiongCay].doanhThu += rev;
      });
    });
    report = {
      tongDoanhThu: totalRev,
      doanhThuThucNhan: confirmedRev,
      doanhThuChoThu: Math.max(0, totalRev - confirmedRev),
      doanhThuDaHuy: cancelled.reduce((s, o) => s + (o.tongTien || 0), 0),
      tongDonHang: ORDERS.length,
      donHoanThanh: completed.length,
      donDangXuLy: validOrders.length - completed.length,
      donDaHuy: cancelled.length,
      tongKhachHang: USERS.filter(u => u.vaiTro === 'customer').length,
      tongNguoiDung: USERS.length,
      tongSoLuongDaBan: totalSoldQty,
      sanPhamBanChay: Object.values(soldMap).sort((a, b) => b.soLuongBan - a.soLuongBan).slice(0, 5),
      thongKeTrangThai: [],
      thongKeThanhToan: [],
      donHangGanDay: ORDERS.slice(0, 8)
    };
  }

  if (cardsContainer) {
    const completeRate = report.tongDonHang > 0 ? Math.round((report.donHoanThanh / report.tongDonHang) * 100) : 0;
    cardsContainer.innerHTML = `
      <div class="ws-kpi-card is-brand">
        <div class="ws-kpi-label">Doanh Thu Thực Nhận</div>
        <div class="ws-kpi-val text-brand-800">${formatVND(report.doanhThuThucNhan)}</div>
        <div class="ws-kpi-sub">Hợp lệ: <strong class="text-slate-700">${formatVND(report.tongDoanhThu)}</strong> • Chờ thu: <strong class="text-amber-700">${formatVND(report.doanhThuChoThu)}</strong></div>
      </div>

      <div class="ws-kpi-card is-amber">
        <div class="ws-kpi-label">Tổng Đơn Hàng</div>
        <div class="ws-kpi-val text-slate-900">${report.tongDonHang} đơn <span class="text-xs font-bold text-brand-700">(${completeRate}% xong)</span></div>
        <div class="ws-kpi-sub">Đang xử lý: <strong class="text-slate-700">${report.donDangXuLy}</strong> • Hủy: <strong class="text-rose-600">${report.donDaHuy}</strong></div>
      </div>

      <div class="ws-kpi-card is-brand">
        <div class="ws-kpi-label">Cây Giống Đã Bán</div>
        <div class="ws-kpi-val text-brand-700">${(report.tongSoLuongDaBan || 0).toLocaleString('vi-VN')} bầu</div>
        <div class="ws-kpi-sub">Trên ${report.tongDonHang - report.donDaHuy} đơn hợp lệ • Hủy: ${formatVND(report.doanhThuDaHuy || 0)}</div>
      </div>

      <div class="ws-kpi-card is-sky">
        <div class="ws-kpi-label">Khách Hàng Hệ Thống</div>
        <div class="ws-kpi-val text-sky-700">${report.tongKhachHang} khách</div>
        <div class="ws-kpi-sub">Tổng tài khoản: <strong class="text-slate-700">${report.tongNguoiDung || USERS.length}</strong></div>
      </div>
    `;
  }

  if (statusBreakEl) {
    const sb = report.thongKeTrangThai || [];
    if (sb.length === 0) {
      statusBreakEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Chưa có dữ liệu đơn hàng.</p>`;
    } else {
      statusBreakEl.innerHTML = sb.map(item => `
        <div class="flex items-center justify-between px-3 py-2 rounded bg-slate-50 border border-slate-300 text-xs">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded border text-[10px] font-bold ${_getOrderStatusBadgeClass(item.trangThai)}">${escGuideHtml(item.trangThai)}</span>
            <span class="font-bold text-slate-700">${item.soDon} đơn</span>
          </div>
          <span class="font-extrabold ${item.trangThai === 'Đã hủy' ? 'text-rose-600 line-through' : 'text-slate-900'}">${formatVND(item.doanhThu)}</span>
        </div>
      `).join('');
    }
  }

  if (pmBreakEl) {
    const pb = report.thongKeThanhToan || [];
    const totalPmRev = pb.reduce((s, p) => s + (p.doanhThu || 0), 0) || 1;
    if (pb.length === 0) {
      pmBreakEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Chưa có giao dịch hợp lệ.</p>`;
    } else {
      pmBreakEl.innerHTML = pb.map(item => {
        const pct = Math.round(((item.doanhThu || 0) / totalPmRev) * 100);
        const isQr = (item.phuongThuc || '').includes('VietQR');
        return `
          <div class="p-2.5 rounded bg-slate-50 border border-slate-300 space-y-1.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-slate-800">${escGuideHtml(item.phuongThuc)}</span>
              <span class="font-extrabold text-brand-700">${formatVND(item.doanhThu)} <span class="text-slate-500 font-semibold">(${item.soDon} đơn • ${pct}%)</span></span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div class="h-1.5 rounded-full ${isQr ? 'bg-sky-600' : 'bg-brand-600'}" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  if (topProdContainer) {
    const topList = report.sanPhamBanChay || [];
    if (topList.length === 0) {
      topProdContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-6">Chưa có sản phẩm nào được bán trong các đơn hàng hợp lệ.</p>`;
    } else {
      const maxSold = Math.max(...topList.map(p => p.soLuongBan || 0), 1);
      topProdContainer.innerHTML = `
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="whitespace-nowrap">
              <tr>
                <th class="px-2.5 py-1.5 w-[36px]">#</th>
                <th class="px-2.5 py-1.5">Giống cây</th>
                <th class="px-2.5 py-1.5 w-[80px]">Đã bán</th>
                <th class="px-2.5 py-1.5 w-[105px]">Doanh thu</th>
              </tr>
            </thead>
            <tbody>
              ${topList.map((p, idx) => {
                const pct = Math.round(((p.soLuongBan || 0) / maxSold) * 100);
                return `
                  <tr>
                    <td class="px-2.5 py-1.5 font-mono font-bold text-slate-500">${idx + 1}</td>
                    <td class="px-2.5 py-1.5">
                      <div class="font-bold text-slate-800 truncate max-w-[200px]">${escGuideHtml(p.tenGiongCay)}</div>
                      <div class="w-full h-1 rounded-full bg-slate-200 overflow-hidden mt-1">
                        <div class="h-1 rounded-full bg-brand-600" style="width: ${pct}%"></div>
                      </div>
                    </td>
                    <td class="px-2.5 py-1.5 font-bold text-slate-700 whitespace-nowrap">${p.soLuongBan} bầu</td>
                    <td class="px-2.5 py-1.5 font-extrabold text-brand-700 whitespace-nowrap">${formatVND(p.doanhThu)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
  }

  if (recentOrdersContainer) {
    const recent = report.donHangGanDay || [];
    if (recent.length === 0) {
      recentOrdersContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-6">Chưa có đơn hàng nào.</p>`;
    } else {
      recentOrdersContainer.innerHTML = `
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="whitespace-nowrap">
              <tr>
                <th class="px-2.5 py-1.5 w-[80px]">Mã đơn</th>
                <th class="px-2.5 py-1.5">Khách hàng</th>
                <th class="px-2.5 py-1.5 w-[95px]">Tổng tiền</th>
                <th class="px-2.5 py-1.5 w-[125px]">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              ${recent.map(o => `
                <tr class="hover:bg-slate-50/70">
                  <td class="px-2.5 py-2 whitespace-nowrap">
                    <div class="font-mono font-bold text-slate-900">${escGuideHtml(o.maDonHang)}</div>
                    <div class="text-[10px] text-slate-400">${escGuideHtml(o.ngayDat || '')}</div>
                  </td>
                  <td class="px-2.5 py-2">
                    <div class="font-semibold text-slate-800 truncate max-w-[140px]">${escGuideHtml(o.tenNguoiNhan)}</div>
                    <div class="text-[10px] text-slate-400">${escGuideHtml(o.phuongThucThanhToan || 'COD')}</div>
                  </td>
                  <td class="px-2.5 py-2 text-right font-bold whitespace-nowrap ${o.trangThai === 'Đã hủy' ? 'text-rose-600 line-through' : 'text-brand-700'}">${formatVND(o.tongTien)}</td>
                  <td class="px-2.5 py-2 text-right whitespace-nowrap">
                    <span class="inline-block text-[10px] px-2 py-0.5 rounded border font-bold ${_getOrderStatusBadgeClass(o.trangThai)}">${escGuideHtml(o.trangThai)}</span>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
  }

  if (showFeedback) {
    showToast('Đã cập nhật số liệu báo cáo & doanh thu mới nhất từ MySQL!', 'success');
  }
}

let SEPAY_TRANSACTIONS_DATA = null;

async function loadAdminSepayTransactions(showFeedback = false) {
  const tbody = document.getElementById('adminSepayTableBody');
  const badgeEl = document.getElementById('adminSepayConnBadge');
  const infoEl = document.getElementById('adminSepayAccountInfo');
  const limitVal = document.getElementById('adminSepayLimit')?.value || 50;

  if (!isApiConnected) {
    if (badgeEl) {
      badgeEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200';
      badgeEl.innerText = 'Chưa chạy Backend';
    }
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-slate-500">Vui lòng chạy <code>python run_server.py</code> để kết nối SePay API.</td></tr>`;
    }
    return;
  }

  if (tbody && showFeedback) {
    tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-slate-400">Đang tải lịch sử giao dịch mới nhất từ SePay...</td></tr>`;
  }

  try {
    const res = await fetch(`${API_BASE}/api/payments/sepay-transactions?limit=${encodeURIComponent(limitVal)}`);
    const data = await res.json();
    SEPAY_TRANSACTIONS_DATA = data;

    if (infoEl && data.tenNganHang) {
      infoEl.innerText = `Tài khoản nhận tiền: ${data.tenNganHang} • STK: ${data.soTaiKhoan} • ${data.tenChuTaiKhoan}`;
    }

    if (data.daKetNoi) {
      if (badgeEl) {
        badgeEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-brand-100 text-brand-800 border border-brand-200';
        badgeEl.innerText = '✓ Đã kết nối SePay Live';
      }
      renderAdminSepayTransactions();
      if (showFeedback) {
        showToast(`Đã tải ${(data.giaoDich || []).length} giao dịch mới nhất từ SePay!`, 'success');
      }
    } else {
      if (badgeEl) {
        badgeEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200';
        badgeEl.innerText = 'Lỗi kết nối SePay';
      }
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-rose-600 font-semibold">${data.loi || 'Không thể tải dữ liệu từ SePay API'}</td></tr>`;
      }
      if (showFeedback) showToast(data.loi || 'Lỗi tải giao dịch SePay', 'error');
    }
  } catch (err) {
    console.warn('Failed to fetch SePay transactions:', err);
    if (badgeEl) {
      badgeEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200';
      badgeEl.innerText = 'Mất kết nối';
    }
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-rose-600">Không thể kết nối máy chủ để lấy dữ liệu SePay.</td></tr>`;
    }
  }
}

function renderAdminSepayPendingOrders() {
  const box = document.getElementById('adminSepayPendingOrdersBox');
  if (!box || !SEPAY_TRANSACTIONS_DATA) return;
  const pending = SEPAY_TRANSACTIONS_DATA.donChoQr || [];
  if (pending.length === 0) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h5 class="font-heading font-bold text-xs text-amber-900">Đơn chuyển khoản QR đang chờ SePay / Admin đối soát (${pending.length} đơn)</h5>
    </div>
    <div class="space-y-2">
      ${pending.map(o => `
        <div class="p-3 rounded bg-white border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono font-extrabold text-xs text-brand-800">#${o.maDonHang}</span>
              <span class="text-xs font-bold text-slate-900">${escGuideHtml(o.tenNguoiNhan)} (${escGuideHtml(o.soDienThoai)})</span>
              <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">${escGuideHtml(o.noiDungChuyenKhoan)}</span>
            </div>
            <p class="text-[11px] text-slate-500">Tổng cần nhận: <strong class="text-brand-700">${formatVND(o.tongTien)}</strong> • Tạo lúc ${o.ngayDat || '-'}</p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button type="button" onclick="const el=document.getElementById('adminSepaySearch'); if(el){el.value='${o.maDonHang.replace('-', '')}'; renderAdminSepayTransactions();}" class="px-2.5 py-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition">
              Tìm trên SePay
            </button>
            <button type="button" onclick="handleAdminConfirmOrderFromSepay('${o.maDonHang}')" class="px-3 py-1.5 rounded bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold transition shadow-2xs">
              ✓ Xác nhận đã nhận tiền
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderAdminSepayTransactions() {
  const summaryEl = document.getElementById('adminSepaySummaryCards');
  const tbody = document.getElementById('adminSepayTableBody');
  if (!tbody || !SEPAY_TRANSACTIONS_DATA) return;

  renderAdminSepayPendingOrders();

  const allTxs = SEPAY_TRANSACTIONS_DATA.giaoDich || [];
  const searchVal = (document.getElementById('adminSepaySearch')?.value || '').trim().toLowerCase();
  const typeVal = document.getElementById('adminSepayType')?.value || 'all';

  const filtered = allTxs.filter(tx => {
    if (typeVal === 'in' && tx.loaiGiaoDich !== 'in') return false;
    if (typeVal === 'out' && tx.loaiGiaoDich !== 'out') return false;
    if (searchVal) {
      const hay = `${tx.noiDung || ''} ${tx.maThamChieu || ''} ${tx.maDonKhop || ''} ${tx.ngayGiaoDich || ''}`.toLowerCase();
      if (!hay.includes(searchVal)) return false;
    }
    return true;
  });

  const totalIn = filtered.reduce((s, t) => s + (t.soTienVao || 0), 0);
  const totalOut = filtered.reduce((s, t) => s + (t.soTienRa || 0), 0);
  const matchedCount = filtered.filter(t => t.maDonKhop).length;

  if (summaryEl) {
    summaryEl.innerHTML = `
      <div class="bg-white p-3.5 rounded-md border border-slate-200 shadow-2xs text-center">
        <p class="text-[10px] font-bold text-slate-500 uppercase">Số Giao Dịch</p>
        <p class="font-heading font-extrabold text-lg text-slate-900 mt-0.5">${filtered.length}</p>
      </div>
      <div class="bg-brand-50 p-3.5 rounded-md border border-brand-200 text-center">
        <p class="text-[10px] font-bold text-brand-700 uppercase">Tổng Tiền Vào (+)</p>
        <p class="font-heading font-extrabold text-lg text-brand-800 mt-0.5">+${formatVND(totalIn)}</p>
      </div>
      <div class="bg-rose-50 p-3.5 rounded-md border border-rose-200 text-center">
        <p class="text-[10px] font-bold text-rose-700 uppercase">Tổng Tiền Ra (-)</p>
        <p class="font-heading font-extrabold text-lg text-rose-700 mt-0.5">-${formatVND(totalOut)}</p>
      </div>
      <div class="bg-sky-50 p-3.5 rounded-md border border-sky-200 text-center">
        <p class="text-[10px] font-bold text-sky-700 uppercase">Khớp Đơn Hoa Nông</p>
        <p class="font-heading font-extrabold text-lg text-sky-800 mt-0.5">${matchedCount} đơn</p>
      </div>
    `;
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-slate-400">Không có giao dịch nào phù hợp bộ lọc.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(tx => {
    const isIn = tx.loaiGiaoDich === 'in';
    const amountHtml = isIn
      ? `<span class="font-extrabold text-brand-700">+${formatVND(tx.soTienVao)}</span>`
      : `<span class="font-extrabold text-rose-600">-${formatVND(tx.soTienRa)}</span>`;

    let matchHtml = `<span class="text-[11px] text-slate-400 italic">Giao dịch khác</span>`;
    if (tx.maDonKhop) {
      const canAdminConfirm = isIn && !tx.daThanhToanDonKhop && tx.trangThaiDonKhop !== 'Đã hủy';
      if (canAdminConfirm) {
        const safeRef = String(tx.maThamChieu || '').replace(/'/g, '');
        matchHtml = `
          <div class="flex flex-col items-center gap-1">
            <span class="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded w-fit">${tx.maDonKhop} (Chờ đối soát QR)</span>
            <button type="button" onclick="handleAdminConfirmOrderFromSepay('${tx.maDonKhop}', '${safeRef}')" class="px-2.5 py-1 rounded bg-brand-600 hover:bg-brand-700 text-white text-[10px] font-bold transition w-fit">
              ✓ Admin xác nhận đã nhận tiền
            </button>
          </div>
        `;
      } else {
        const displayMatchStatus = (tx.daThanhToanDonKhop && tx.trangThaiDonKhop === 'Chờ xử lý')
          ? 'Đã thanh toán - Chờ xử lý'
          : (tx.trangThaiDonKhop || '');
        matchHtml = `
          <div class="space-y-0.5">
            <span class="inline-flex items-center gap-1 text-[10px] font-bold text-brand-800 bg-brand-100 border border-brand-200 px-2 py-0.5 rounded">
              ${tx.maDonKhop}
            </span>
            <p class="text-[10px] text-slate-500">${displayMatchStatus} • ${tx.tenKhachDonKhop || ''}</p>
          </div>
        `;
      }
    }

    return `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="p-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">${tx.ngayGiaoDich || '-'}</td>
        <td class="p-3 whitespace-nowrap font-mono text-[11px] text-slate-500">${tx.maThamChieu || '-'}</td>
        <td class="p-3 whitespace-nowrap text-right">${amountHtml}</td>
        <td class="p-3 text-slate-800 max-w-xs break-words leading-relaxed">${tx.noiDung || '-'}</td>
        <td class="p-3 whitespace-nowrap">${matchHtml}</td>
      </tr>
    `;
  }).join('');
}

async function handleAdminConfirmOrderFromSepay(orderId, txRef = '') {
  if (!currentUser || currentUser.vaiTro !== 'admin') {
    showToast('Chỉ Quản trị viên mới có quyền đối soát và xác nhận giao dịch chuyển khoản SePay!', 'error');
    return;
  }
  const ok = await showDeleteConfirmModal({
    title: 'Xác nhận đối soát giao dịch SePay?',
    targetLabel: `Đơn hàng #${orderId}`,
    targetMeta: txRef ? `Mã tham chiếu SePay: ${txRef}` : 'Đối soát sao kê chuyển khoản VietQR',
    warnings: [
      'Chỉ xác nhận sau khi đã kiểm tra đúng giao dịch tiền vào trên sao kê SePay.',
      'Đơn hàng sẽ chuyển sang trạng thái "Đã thanh toán - Chờ xử lý".'
    ],
    confirmText: 'Xác nhận đã nhận tiền'
  });
  if (!ok) return;
  try {
    const params = new URLSearchParams();
    params.set('actor_id', String(currentUser.maNguoiDung));
    if (txRef) params.set('tx_ref', String(txRef));
    const res = await fetch(`${API_BASE}/api/payments/${encodeURIComponent(orderId)}/confirm-manual?${params.toString()}`, {
      method: 'POST'
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.detail || 'Không thể xác nhận thanh toán!', 'error');
      return;
    }
    showToast(data.message || `Đã xác nhận thanh toán #${orderId}!`, 'success');
    await syncActorsDataFromApi();
    renderAdminRevenue();
    if (typeof renderSalesOrders === 'function') renderSalesOrders();
    if (typeof renderCustomerOrders === 'function') renderCustomerOrders();
    await loadAdminSepayTransactions(false);
  } catch (err) {
    showToast('Lỗi kết nối khi xác nhận đơn hàng', 'error');
  }
}

