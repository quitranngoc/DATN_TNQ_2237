// =========================================================================
// ================= 5 ACTORS CORE LOGIC & CONTROLS ========================
// =========================================================================

// Role Configuration Metadata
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
    badgeClass: "bg-blue-600 text-white font-bold"
  },
  guide: {
    title: "Nhân Viên Canh Tác",
    icon: '',
    desc: "Quản lý giống cây, biên soạn cẩm nang kỹ thuật và cập nhật cây trồng (GiongTrong).",
    badgeClass: "bg-emerald-600 text-white font-bold"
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
      { tab: "articles", label: "Đăng tin & RSS AI", icon: "fa-newspaper", onSelect: () => loadAdminRssAndArticles() },
      { tab: "revenue", label: "Báo cáo & Doanh thu", icon: "fa-chart-line", onSelect: () => renderAdminRevenue(false) },
      { tab: "sepay", label: "Lịch sử giao dịch SePay", icon: "fa-building-columns", onSelect: () => loadAdminSepayTransactions() }
    ]
  },
  customer: {
    accentIconBg: "bg-brand-600 text-white",
    activeItemCls: "bg-brand-600 text-white shadow-lg shadow-brand-600/25",
    items: [
      { tab: "orders", label: "Lịch sử mua hàng", icon: "fa-receipt", onSelect: () => renderCustomerOrders() },
      { tab: "tracking", label: "Trạng thái đơn hàng", icon: "fa-truck-fast", onSelect: () => renderCustomerOrders() },
      { tab: "review", label: "Đánh giá & Phản hồi", icon: "fa-star", onSelect: () => renderCustomerReviewOrders() }
    ]
  },
  sales: {
    accentIconBg: "bg-blue-600 text-white",
    activeItemCls: "bg-blue-600 text-white shadow-lg shadow-blue-600/25",
    items: [
      { tab: "orders", label: "Cập nhật đơn hàng", icon: "fa-clipboard-list" },
      { tab: "coupons", label: "Thẻ giảm giá (Vouchers)", icon: "fa-ticket" },
      { tab: "flashsale", label: "Ưu đãi mùa giống", icon: "fa-bolt", onSelect: () => loadSalesFlashSale(false) },
      { tab: "reviews", label: "Phản hồi đánh giá", icon: "fa-comments" }
    ]
  },
  guide: {
    accentIconBg: "bg-emerald-600 text-white",
    activeItemCls: "bg-emerald-600 text-white shadow-lg shadow-emerald-600/25",
    items: [
      { tab: "plants", label: "Giống cây & Cẩm nang", icon: "fa-seedling", onSelect: () => renderGuidePlants() },
      { tab: "batches", label: "Giống trồng", icon: "fa-tractor", onSelect: () => renderCultivationBatches() }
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
  customer: "orders",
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
  switchRoleView(currentActiveRole);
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
  const cfg = ROLE_CONFIG[role] || ROLE_CONFIG.guest;
  const menu = WORKSPACE_MENUS[role] || WORKSPACE_MENUS.guest;

  // Update Sidebar & Top Header Identity
  const titleEl = document.getElementById('modalRoleTitle');
  const descEl = document.getElementById('modalRoleDesc');
  const iconEl = document.getElementById('modalRoleIcon');
  const topUserEl = document.getElementById('workspaceTopUserName');

  const actorAvatarImgHtml = '<img src="/static/images/actor-avatar.png" alt="Avatar" class="w-full h-full object-cover">';
  if (titleEl) titleEl.innerText = cfg.title;
  if (descEl) descEl.innerText = cfg.desc;
  if (iconEl) {
    iconEl.innerHTML = actorAvatarImgHtml;
    iconEl.className = 'w-10 h-10 rounded-full overflow-hidden ring-2 ring-white/20 shadow-md shrink-0';
  }

  if (currentUser) {
    if (topUserEl) topUserEl.innerText = `${currentUser.hoTen} (@${currentUser.tenDangNhap})`;
  } else {
    if (topUserEl) topUserEl.innerText = "Khách Vãng Lai";
  }

  // Show ONLY the active role view and strictly hide others
  ['admin', 'customer', 'sales', 'guide', 'guest'].forEach(r => {
    const viewEl = document.getElementById(`view_${r}`);
    if (viewEl) {
      if (r === role) viewEl.classList.remove('hidden');
      else viewEl.classList.add('hidden');
    }
  });

  // Trigger renders for the role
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

  // Deactivate all mobile subtab buttons for this role
  const container = document.getElementById(`view_${role}`);
  if (!container) return;
  const buttons = container.querySelectorAll('.subtab-btn');
  buttons.forEach(btn => {
    btn.className = "subtab-btn px-3.5 py-1.5 rounded text-xs font-bold bg-white text-slate-600 border border-slate-200 whitespace-nowrap";
  });

  // Hide all subtab contents for this role
  const contents = container.querySelectorAll('.subtab-content');
  contents.forEach(content => content.classList.add('hidden'));

  // Activate clicked button and content
  const activeBtn = document.getElementById(`subTabBtn_${role}_${tab}`);
  if (activeBtn) {
    let activeColor = "bg-slate-900 text-white";
    if (role === 'customer') activeColor = "bg-brand-600 text-white";
    if (role === 'sales') activeColor = "bg-blue-600 text-white";
    if (role === 'guide') activeColor = "bg-emerald-600 text-white";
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

// ================= 1. CHỨC NĂNG TÁC NHÂN A) QUẢN TRỊ VIÊN =================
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
        <td class="p-3 font-mono font-bold text-slate-500">#${u.maNguoiDung}</td>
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
              u.vaiTro === 'sales' ? 'border-blue-300 text-blue-800 bg-blue-50/40' :
              u.vaiTro === 'guide' ? 'border-emerald-300 text-emerald-800 bg-emerald-50/40' :
              'border-slate-200 text-slate-700'
            }">
              <option value="customer" ${u.vaiTro === 'customer' ? 'selected' : ''}>Khách hàng</option>
              <option value="sales" ${u.vaiTro === 'sales' ? 'selected' : ''}>Nhân viên bán hàng</option>
              <option value="guide" ${u.vaiTro === 'guide' ? 'selected' : ''}>Nhân viên canh tác</option>
            </select>
          `}
        </td>
        <td class="p-3">
          <span class="${isBlocked ? 'bg-rose-100 text-rose-700 border border-rose-200' : 'bg-emerald-100 text-emerald-700 border border-emerald-200'} px-2.5 py-1 rounded font-bold text-[10px] whitespace-nowrap">
            ${isBlocked ? 'Đã khóa' : '● Hoạt động'}
          </span>
        </td>
        <td class="p-3 text-right">
          ${!isAdmin ? `
            <div class="inline-flex items-center gap-1.5">
              <button type="button" onclick="toggleUserStatus(${u.maNguoiDung})" class="px-2.5 py-1.5 rounded text-[11px] font-bold whitespace-nowrap ${isBlocked ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'} transition">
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

// ================= 1B. QUẢN LÝ DANH MỤC (DanhMucGiongCay: THÊM / SỬA / XÓA) =================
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
  if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square text-amber-600"></i> Đang Cập Nhật Danh Mục #DM-${String(c.maDanhMuc).padStart(2, '0')} (${escGuideHtml(c.tenDanhMuc)})`;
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
      <div class="sm:col-span-2 p-8 text-center rounded-md bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
        Chưa có danh mục nào khớp từ khóa tìm kiếm.
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(c => {
    const cid = c.maDanhMuc;
    const pCount = Number(c.soLuongGiong || 0);
    return `
      <div class="p-4 rounded-md bg-white border border-slate-200 hover:border-brand-300 shadow-2xs flex flex-col justify-between gap-3 transition">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">#DM-${String(cid).padStart(2, '0')}</span>
              <h5 class="font-heading font-bold text-sm text-slate-900 truncate">${escGuideHtml(c.tenDanhMuc)}</h5>
            </div>
            ${c.tenDanhMucCayGiong && c.tenDanhMucCayGiong !== c.tenDanhMuc ? `<p class="text-[11px] font-semibold text-brand-700 mt-0.5">${escGuideHtml(c.tenDanhMucCayGiong)}</p>` : ''}
            ${c.moTa ? `<p class="text-xs text-slate-500 mt-1 line-clamp-2">${escGuideHtml(c.moTa)}</p>` : ''}
          </div>
          <span class="px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${pCount > 0 ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'bg-slate-100 text-slate-500'}">
            ${pCount} cây giống
          </span>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onclick="loadAdminCategoryIntoForm('${cid}')" class="px-3 py-1.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition">
            <i class="fa-solid fa-pen-to-square mr-1"></i> Sửa
          </button>
          <button type="button" onclick="handleAdminDeleteCategory('${cid}')" class="px-3 py-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition">
            <i class="fa-solid fa-trash-can mr-1"></i> Xóa
          </button>
        </div>
      </div>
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
  const label = c ? `${c.tenDanhMuc} (#DM-${String(catId).padStart(2, '0')})` : `#${catId}`;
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

// ================= TIỆN ÍCH UPLOAD ẢNH TỪ FILE EXPLORER =================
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

// ================= 1C. QUẢN LÝ TIN TỨC, KIỂM DUYỆT & TỰ ĐỘNG HÓA RSS + GEMINI AI =================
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
    const badge = document.getElementById('rssAiStatusBadge');
    if (badge) {
      badge.textContent = RSS_CONFIG.aiConfigured
        ? `✓ Gemini AI (${RSS_CONFIG.aiModel})`
        : 'Chế độ dự phòng (chưa có Gemini Key)';
      badge.className = RSS_CONFIG.aiConfigured
        ? 'text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200'
        : 'text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200';
    }
    const hours = (RSS_CONFIG.scheduleHours || [7, 12, 17]).map(h => `${String(h).padStart(2, '0')}:00`).join(' • ');
    const schedSummary = document.getElementById('rssScheduleSummary');
    if (schedSummary) {
      schedSummary.textContent = RSS_CONFIG.autoEnabled ? hours : `Đang tắt tự động (${hours})`;
    }
    const modeSel = document.getElementById('rssPublishModeSelect');
    if (modeSel) modeSel.value = RSS_CONFIG.publishMode || 'ChoDuyet';
    const maxSel = document.getElementById('rssMaxPerRunSelect');
    if (maxSel && Array.from(maxSel.options).some(o => Number(o.value) === Number(RSS_CONFIG.maxPerRun))) {
      maxSel.value = String(RSS_CONFIG.maxPerRun);
    }
    const autoChk = document.getElementById('rssAutoEnabledCheck');
    if (autoChk) autoChk.checked = Boolean(RSS_CONFIG.autoEnabled);
    const hoursInp = document.getElementById('rssScheduleHoursInput');
    if (hoursInp) hoursInp.value = (RSS_CONFIG.scheduleHours || [7, 12, 17]).join(',');
  }

  const srcEl = document.getElementById('rssSourcesList');
  if (srcEl) {
    if (RSS_SOURCES.length === 0) {
      srcEl.innerHTML = `<p class="text-[11px] text-slate-400 py-2">Chưa có nguồn RSS nào.</p>`;
    } else {
      srcEl.innerHTML = RSS_SOURCES.map(s => `
        <div class="p-2 rounded bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <p class="font-bold text-slate-800 truncate">${escGuideHtml(s.name)}</p>
            <p class="text-[10px] text-slate-400 truncate font-mono">${escGuideHtml(s.url)}</p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="handleToggleRssSource(${s.id}, ${!s.enabled})" class="px-2 py-1 rounded text-[10px] font-bold ${s.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'} transition">
              ${s.enabled ? 'Đang bật' : 'Đã tắt'}
            </button>
            <button type="button" onclick="handleDeleteRssSource(${s.id})" class="p-1 text-rose-500 hover:text-rose-700" title="Xóa nguồn RSS">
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
              ${l.trigger === 'scheduled' ? 'Chạy tự động' : 'Quét thủ công'} •
              <span class="${l.publishMode === 'HienThi' ? 'text-emerald-700' : 'text-amber-700'}">${l.publishMode === 'HienThi' ? 'Công khai' : 'Chờ duyệt'}</span>
            </span>
            <span class="text-[10px] text-slate-400">${escGuideHtml(l.createdAt)}</span>
          </div>
          <div class="flex flex-wrap gap-2 text-[10px] font-bold">
            <span class="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">Quét: ${l.scanned}</span>
            <span class="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700">Tạo mới: ${l.created}</span>
            <span class="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-700">Trùng GUID: ${l.duplicates}</span>
            <span class="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700">Lọc bỏ: ${l.filteredOut}</span>
          </div>
        </div>
      `).join('');
    }
  }
}

async function handleSaveRssConfig() {
  if (!isApiConnected) return;
  const publishMode = document.getElementById('rssPublishModeSelect')?.value || 'ChoDuyet';
  const maxPerRun = parseInt(document.getElementById('rssMaxPerRunSelect')?.value || '3', 10);
  const autoEnabled = Boolean(document.getElementById('rssAutoEnabledCheck')?.checked);
  const hoursStr = (document.getElementById('rssScheduleHoursInput')?.value || '7,12,17').trim();
  const scheduleHours = hoursStr.split(',').map(x => parseInt(x.trim(), 10)).filter(n => !isNaN(n) && n >= 0 && n <= 23);

  try {
    const res = await fetch(`${API_BASE}/api/admin/automation/rss/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ autoEnabled, scheduleHours: scheduleHours.length ? scheduleHours : [7, 12, 17], publishMode, maxPerRun })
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
  const name = (document.getElementById('newRssName')?.value || '').trim();
  const url = (document.getElementById('newRssUrl')?.value || '').trim();
  if (!name || !url) {
    showToast('Vui lòng nhập tên nguồn và đường dẫn RSS!', 'error');
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/api/admin/automation/rss/sources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, url, category: 'Kỹ thuật canh tác', enabled: true })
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

async function handleToggleRssSource(sourceId, enabled) {
  try {
    const res = await fetch(`${API_BASE}/api/admin/automation/rss/sources/${sourceId}/toggle`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled })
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
    showToast('Vui lòng chạy Backend FastAPI để quét tin RSS + Gemini AI!', 'error');
    return;
  }
  const btn = document.getElementById('rssRunNowBtn');
  const resultBox = document.getElementById('rssLastRunResult');
  const publishMode = document.getElementById('rssPublishModeSelect')?.value || 'ChoDuyet';
  const maxArticles = parseInt(document.getElementById('rssMaxPerRunSelect')?.value || '3', 10);

  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Đang quét & biên tập AI...`;
  }
  if (resultBox) {
    resultBox.classList.remove('hidden');
    resultBox.innerHTML = ` Đang đọc các nguồn RSS nông nghiệp, chạy bộ lọc 3 lớp, biên tập SEO bằng Gemini AI và gắn thẻ sản phẩm liên quan...`;
  }

  try {
    const res = await fetch(`${API_BASE}/api/admin/automation/rss/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publishMode, maxArticles })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.detail || 'Lỗi khi quét tin RSS!', 'error');
      if (resultBox) resultBox.innerHTML = `<span class="text-rose-600 font-bold">Lỗi: ${escGuideHtml(data.detail || 'Không thể chạy quét RSS')}</span>`;
      return;
    }

    if (resultBox) {
      const artsHtml = (data.articles || []).map(a => `
        <li class="flex items-center justify-between gap-2">
          <span class="truncate">• <strong>${escGuideHtml(a.title)}</strong> <span class="text-slate-400">(${escGuideHtml(a.sourceName)})</span></span>
          <span class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded ${a.publishStatus === 'HienThi' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
            ${a.usedAI ? 'Gemini AI' : 'Fallback'} • ${a.relatedProductIds?.length || 0} SP liên kết
          </span>
        </li>
      `).join('');
      resultBox.innerHTML = `
        <div class="space-y-1.5">
          <p class="font-bold text-emerald-800">${escGuideHtml(data.message)}</p>
          ${artsHtml ? `<ul class="space-y-1 text-[11px] text-slate-600">${artsHtml}</ul>` : ''}
        </div>
      `;
    }

    await syncActorsDataFromApi();
    await loadAdminRssAndArticles();
    if (data.created > 0 && publishMode === 'ChoDuyet') {
      setAdminArticleStatusFilter('ChoDuyet');
    }
    showToast(data.created > 0 ? `Đã tạo ${data.created} bài tin tức mới bằng Gemini AI!` : 'Không có tin mới (các tin đều đã tồn tại hoặc ngoài chủ đề).', data.created > 0 ? 'success' : 'info');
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
      body: JSON.stringify({ status: newStatus })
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
  const a = pool.find(item => Number(item.id) === Number(articleId));
  if (!a) return;
  document.getElementById('adminPostEditId').value = a.id;
  document.getElementById('adminPostTitle').value = a.title || '';
  const catSel = document.getElementById('adminPostCategory');
  if (catSel) {
    if (!Array.from(catSel.options).some(o => o.value === a.category)) {
      const opt = document.createElement('option');
      opt.value = a.category || 'Tin tức';
      opt.textContent = a.category || 'Tin tức';
      catSel.appendChild(opt);
    }
    catSel.value = a.category || 'Tin tức';
  }
  document.getElementById('adminPostThumb').value = a.thumbnail || '';
  updateImageFieldPreview('adminPostThumb', 'adminPostThumbPreview');
  document.getElementById('adminPostSummary').value = a.summary || '';
  document.getElementById('adminPostContent').value = a.content || '';

  const titleEl = document.getElementById('adminArticleFormTitle');
  if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square text-amber-600"></i> Đang Chỉnh Sửa Bài Viết #${a.id}`;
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
  const pendingCount = sourceList.filter(a => a.status === 'ChoDuyet').length;
  const pendingBadge = document.getElementById('adminPendingArtCount');
  if (pendingBadge) pendingBadge.textContent = `(${pendingCount})`;

  const q = (document.getElementById('adminArticleSearch')?.value || '').trim().toLowerCase();
  const filtered = sourceList.filter(a => {
    const st = a.status || 'HienThi';
    const okStatus = adminArticleStatusFilter === 'all' || st === adminArticleStatusFilter;
    const hay = `${a.id} ${a.title || ''} ${a.category || ''} ${a.summary || ''} ${a.author || ''} ${a.sourceName || ''}`.toLowerCase();
    return okStatus && (!q || hay.includes(q));
  });

  const badgeEl = document.getElementById('adminArticleCountBadge');
  if (badgeEl) badgeEl.textContent = `(${filtered.length}/${sourceList.length} bài viết)`;

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="p-8 text-center rounded-md bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
        Chưa có bài viết nào khớp trạng thái hoặc từ khóa tìm kiếm.
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(a => {
    const st = a.status || 'HienThi';
    const statusBadge = st === 'ChoDuyet'
      ? `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">Chờ duyệt</span>`
      : st === 'TuChoi'
        ? `<span class="px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold">Đã từ chối</span>`
        : `<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">Công khai</span>`;
    const relCount = Array.isArray(a.relatedProducts) && a.relatedProducts.length > 0
      ? a.relatedProducts.length
      : (Array.isArray(a.relatedProductIds) ? a.relatedProductIds.length : 0);

    return `
      <div class="p-4 rounded-md bg-white border ${st === 'ChoDuyet' ? 'border-amber-300 ring-1 ring-amber-100' : 'border-slate-200 hover:border-slate-300'} shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition">
        <div class="flex items-start gap-3.5 min-w-0">
          <img src="${escGuideHtml(resolveUploadedImageUrl(a.thumbnail))}" alt="${escGuideHtml(a.title)}" class="w-16 h-16 rounded object-cover flex-shrink-0 border border-slate-100" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=600&q=80';">
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[10px] font-bold">#BV-${String(a.id).padStart(2, '0')}</span>
              ${statusBadge}
              <span class="px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">${escGuideHtml(a.category || 'Tin tức')}</span>
              ${a.sourceName ? `<span class="px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">${escGuideHtml(a.sourceName)}</span>` : ''}
              ${relCount > 0 ? `<span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">${relCount} SP liên kết</span>` : ''}
              <span class="text-[11px] text-slate-400">${escGuideHtml(a.publishedAt || '')}</span>
            </div>
            <h5 class="font-heading font-bold text-sm text-slate-900 line-clamp-1">${escGuideHtml(a.title)}</h5>
            <p class="text-xs text-slate-500 line-clamp-2">${escGuideHtml(a.summary || '')}</p>
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
          ${st !== 'HienThi' ? `
            <button type="button" onclick="handleAdminChangeArticleStatus(${a.id}, 'HienThi')" class="px-3 py-1.5 rounded bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-xs transition whitespace-nowrap">
              Duyệt đăng
            </button>
          ` : ''}
          ${st === 'ChoDuyet' ? `
            <button type="button" onclick="handleAdminChangeArticleStatus(${a.id}, 'TuChoi')" class="px-3 py-1.5 rounded bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-rose-700 border border-slate-200 text-xs font-bold transition whitespace-nowrap">
              Từ chối
            </button>
          ` : ''}
          <button type="button" onclick="openArticleModal(${a.id}, true)" class="px-3 py-1.5 rounded bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold transition whitespace-nowrap" title="Xem trước nội dung & sản phẩm liên kết">
            <i class="fa-regular fa-eye mr-1"></i> Xem
          </button>
          <button type="button" onclick="loadAdminArticleIntoForm(${a.id})" class="px-3 py-1.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition whitespace-nowrap">
            <i class="fa-solid fa-pen-to-square mr-1"></i> Sửa
          </button>
          <button type="button" onclick="handleAdminDeleteArticle(${a.id})" class="px-3 py-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition whitespace-nowrap">
            <i class="fa-solid fa-trash-can mr-1"></i> Xóa
          </button>
        </div>
      </div>
    `;
  }).join('');
}

async function handleAdminPublishArticle() {
  const editId = (document.getElementById('adminPostEditId')?.value || '').trim();
  const title = (document.getElementById('adminPostTitle')?.value || '').trim();
  const category = document.getElementById('adminPostCategory')?.value || 'Tin tức';
  const thumbnail = (document.getElementById('adminPostThumb')?.value || '').trim() || 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=600&q=80';
  const summary = (document.getElementById('adminPostSummary')?.value || '').trim();
  const content = (document.getElementById('adminPostContent')?.value || '').trim();

  if (!title || !content) {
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
        body: JSON.stringify({ title, category, summary: summary || content.slice(0, 150), content, thumbnail })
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
      showToast(editId ? `Đã cập nhật bài viết "${title}" thành công!` : `Đã đăng bài viết "${title}" thành công!`, 'success');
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
  const a = pool.find(item => Number(item.id) === Number(articleId));
  const confirmed = await showDeleteConfirmModal({
    title: 'Xác nhận xóa bài viết?',
    targetLabel: a ? `${a.title} (#BV-${String(a.id).padStart(2, '0')})` : `#${articleId}`,
    targetMeta: a ? `Chuyên mục: ${a.category} • Ngày đăng: ${a.publishedAt}` : '',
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

  ARTICLES = ARTICLES.filter(item => Number(item.id) !== Number(articleId));
  renderAdminArticles();
  renderArticles();
  showToast('Đã xóa bài viết', 'info');
}

// ================= 1D. BÁO CÁO & DOANH THU CHUẨN XÁC TỪ MYSQL =================
function _getOrderStatusBadgeClass(status) {
  if (status === 'Giao thành công') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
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
  const refreshIcon = document.getElementById('adminRevRefreshIcon');

  if (refreshIcon) refreshIcon.classList.add('fa-spin');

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

  if (refreshIcon) refreshIcon.classList.remove('fa-spin');

  // Fallback tính chuẩn từ dữ liệu hiện có nếu chưa kết nối API
  if (!report) {
    const validOrders = ORDERS.filter(o => o.status !== 'Đã hủy');
    const completed = ORDERS.filter(o => o.status === 'Giao thành công');
    const cancelled = ORDERS.filter(o => o.status === 'Đã hủy');
    const totalRev = validOrders.reduce((s, o) => s + (o.finalTotal || 0), 0);
    const confirmedRev = validOrders
      .filter(o => o.status === 'Giao thành công' || o.isPaid)
      .reduce((s, o) => s + (o.finalTotal || 0), 0);
    const soldMap = {};
    let totalSoldQty = 0;
    validOrders.forEach(o => {
      (o.items || []).forEach(it => {
        const qty = Number(it.quantity || 0);
        const rev = qty * Number(it.price || 0);
        totalSoldQty += qty;
        if (!soldMap[it.name]) soldMap[it.name] = { name: it.name, sold: 0, revenue: 0 };
        soldMap[it.name].sold += qty;
        soldMap[it.name].revenue += rev;
      });
    });
    report = {
      totalRevenue: totalRev,
      confirmedRevenue: confirmedRev,
      pendingRevenue: Math.max(0, totalRev - confirmedRev),
      cancelledRevenue: cancelled.reduce((s, o) => s + (o.finalTotal || 0), 0),
      totalOrders: ORDERS.length,
      completedOrders: completed.length,
      processingOrders: validOrders.length - completed.length,
      cancelledOrders: cancelled.length,
      totalCustomers: USERS.filter(u => u.vaiTro === 'customer').length,
      totalUsers: USERS.length,
      totalSoldQuantity: totalSoldQty,
      topSellingProducts: Object.values(soldMap).sort((a, b) => b.sold - a.sold).slice(0, 5),
      statusBreakdown: [],
      paymentBreakdown: [],
      recentOrders: ORDERS.slice(0, 8)
    };
  }

  if (cardsContainer) {
    const completeRate = report.totalOrders > 0 ? Math.round((report.completedOrders / report.totalOrders) * 100) : 0;
    cardsContainer.innerHTML = `
      <div class="bg-white p-4 rounded-md border border-emerald-200 shadow-sm space-y-1">
        <p class="text-[11px] font-bold text-emerald-700 uppercase">Doanh Thu Thực Nhận</p>
        <p class="font-heading font-extrabold text-xl text-emerald-800">${formatVND(report.confirmedRevenue)}</p>
        <p class="text-[11px] text-slate-500">Tổng đơn hợp lệ: <strong class="text-slate-700">${formatVND(report.totalRevenue)}</strong></p>
        <p class="text-[10px] text-amber-700">Chờ thu / đang giao: <strong>${formatVND(report.pendingRevenue)}</strong></p>
      </div>
      <div class="bg-white p-4 rounded-md border border-slate-200 shadow-sm space-y-1">
        <p class="text-[11px] font-bold text-slate-500 uppercase">Tổng Đơn Hàng</p>
        <p class="font-heading font-extrabold text-xl text-slate-900">${report.totalOrders} đơn</p>
        <p class="text-[11px] text-emerald-700">Hoàn thành: <strong>${report.completedOrders}</strong> (${completeRate}%)</p>
        <p class="text-[10px] text-slate-500">Đang xử lý: <strong>${report.processingOrders}</strong> • Hủy: <strong class="text-rose-600">${report.cancelledOrders}</strong></p>
      </div>
      <div class="bg-white p-4 rounded-md border border-slate-200 shadow-sm space-y-1">
        <p class="text-[11px] font-bold text-slate-500 uppercase">Cây Giống Đã Bán</p>
        <p class="font-heading font-extrabold text-xl text-brand-700">${(report.totalSoldQuantity || 0).toLocaleString('vi-VN')} cây</p>
        <p class="text-[11px] text-slate-500">Tính trên ${report.totalOrders - report.cancelledOrders} đơn hợp lệ</p>
        <p class="text-[10px] text-rose-600">Đơn đã hủy: ${formatVND(report.cancelledRevenue || 0)}</p>
      </div>
      <div class="bg-white p-4 rounded-md border border-slate-200 shadow-sm space-y-1">
        <p class="text-[11px] font-bold text-slate-500 uppercase">Khách Hàng Hệ Thống</p>
        <p class="font-heading font-extrabold text-xl text-sky-700">${report.totalCustomers} khách</p>
        <p class="text-[11px] text-slate-500">Tổng tài khoản: <strong class="text-slate-700">${report.totalUsers || USERS.length}</strong></p>
        <p class="text-[10px] text-slate-400">Dữ liệu đồng bộ từ MySQL</p>
      </div>
    `;
  }

  if (statusBreakEl) {
    const sb = report.statusBreakdown || [];
    if (sb.length === 0) {
      statusBreakEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Chưa có dữ liệu đơn hàng.</p>`;
    } else {
      statusBreakEl.innerHTML = sb.map(item => `
        <div class="flex items-center justify-between p-2.5 rounded bg-slate-50 border border-slate-100 text-xs">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded-md border text-[10px] font-bold ${_getOrderStatusBadgeClass(item.status)}">${escGuideHtml(item.status)}</span>
            <span class="font-bold text-slate-700">${item.count} đơn</span>
          </div>
          <span class="font-extrabold ${item.status === 'Đã hủy' ? 'text-rose-600 line-through' : 'text-slate-900'}">${formatVND(item.revenue)}</span>
        </div>
      `).join('');
    }
  }

  if (pmBreakEl) {
    const pb = report.paymentBreakdown || [];
    const totalPmRev = pb.reduce((s, p) => s + (p.revenue || 0), 0) || 1;
    if (pb.length === 0) {
      pmBreakEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Chưa có giao dịch hợp lệ.</p>`;
    } else {
      pmBreakEl.innerHTML = pb.map(item => {
        const pct = Math.round(((item.revenue || 0) / totalPmRev) * 100);
        const isQr = (item.method || '').includes('VietQR');
        return `
          <div class="p-3 rounded bg-slate-50 border border-slate-100 space-y-1.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-slate-800">${escGuideHtml(item.method)}</span>
              <span class="font-extrabold text-brand-700">${formatVND(item.revenue)} <span class="text-slate-400 font-semibold">(${item.count} đơn • ${pct}%)</span></span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div class="h-1.5 rounded-full ${isQr ? 'bg-sky-600' : 'bg-emerald-600'}" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  if (topProdContainer) {
    const topList = report.topSellingProducts || [];
    if (topList.length === 0) {
      topProdContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-6">Chưa có sản phẩm nào được bán trong các đơn hàng hợp lệ.</p>`;
    } else {
      const maxSold = Math.max(...topList.map(p => p.sold || 0), 1);
      topProdContainer.innerHTML = topList.map((p, idx) => {
        const pct = Math.round(((p.sold || 0) / maxSold) * 100);
        return `
          <div class="p-3 rounded bg-slate-50 border border-slate-100 space-y-1.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-slate-800 truncate">${idx + 1}. ${escGuideHtml(p.name)}</span>
              <span class="font-extrabold text-brand-700 whitespace-nowrap">${p.sold} cây <span class="text-slate-500 font-semibold">(${formatVND(p.revenue)})</span></span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div class="h-1.5 rounded-full bg-brand-600" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  if (recentOrdersContainer) {
    const recent = report.recentOrders || [];
    if (recent.length === 0) {
      recentOrdersContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-6">Chưa có đơn hàng nào.</p>`;
    } else {
      recentOrdersContainer.innerHTML = recent.map(o => `
        <div class="flex items-center justify-between gap-2 p-2.5 rounded bg-slate-50 border border-slate-100">
          <div class="min-w-0">
            <span class="font-mono font-bold text-slate-900">${escGuideHtml(o.orderId)}</span>
            <span class="text-slate-600"> — ${escGuideHtml(o.customerName)}</span>
            <span class="block text-[10px] text-slate-400">${escGuideHtml(o.createdAt || '')} • ${escGuideHtml(o.paymentMethod || 'COD')}</span>
          </div>
          <div class="text-right shrink-0">
            <span class="font-bold ${o.status === 'Đã hủy' ? 'text-rose-600 line-through' : 'text-brand-700'} block">${formatVND(o.finalTotal)}</span>
            <span class="inline-block mt-0.5 text-[10px] px-2 py-0.5 rounded-md border font-bold ${_getOrderStatusBadgeClass(o.status)}">${escGuideHtml(o.status)}</span>
          </div>
        </div>
      `).join('');
    }
  }

  if (showFeedback) {
    showToast('Đã cập nhật số liệu báo cáo & doanh thu mới nhất từ MySQL!', 'success');
  }
}

// ================= 1B. LỊCH SỬ GIAO DỊCH SEPAY (ADMIN) =================
let SEPAY_TRANSACTIONS_DATA = null;

async function loadAdminSepayTransactions(showFeedback = false) {
  const tbody = document.getElementById('adminSepayTableBody');
  const badgeEl = document.getElementById('adminSepayConnBadge');
  const infoEl = document.getElementById('adminSepayAccountInfo');
  const refreshIcon = document.getElementById('adminSepayRefreshIcon');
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

  if (refreshIcon) refreshIcon.classList.add('fa-spin');
  if (tbody && showFeedback) {
    tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-slate-400">Đang tải lịch sử giao dịch mới nhất từ SePay...</td></tr>`;
  }

  try {
    const res = await fetch(`${API_BASE}/api/payments/sepay-transactions?limit=${encodeURIComponent(limitVal)}`);
    const data = await res.json();
    SEPAY_TRANSACTIONS_DATA = data;

    if (infoEl && data.bankName) {
      infoEl.innerText = `Tài khoản nhận tiền: ${data.bankName} • STK: ${data.accountNo} • ${data.accountName}`;
    }

    if (data.connected) {
      if (badgeEl) {
        badgeEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200';
        badgeEl.innerText = '✓ Đã kết nối SePay Live';
      }
      renderAdminSepayTransactions();
      if (showFeedback) {
        showToast(`Đã tải ${(data.transactions || []).length} giao dịch mới nhất từ SePay!`, 'success');
      }
    } else {
      if (badgeEl) {
        badgeEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200';
        badgeEl.innerText = 'Lỗi kết nối SePay';
      }
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-rose-600 font-semibold">${data.error || 'Không thể tải dữ liệu từ SePay API'}</td></tr>`;
      }
      if (showFeedback) showToast(data.error || 'Lỗi tải giao dịch SePay', 'error');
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
  } finally {
    if (refreshIcon) refreshIcon.classList.remove('fa-spin');
  }
}

function renderAdminSepayPendingOrders() {
  const box = document.getElementById('adminSepayPendingOrdersBox');
  if (!box || !SEPAY_TRANSACTIONS_DATA) return;
  const pending = SEPAY_TRANSACTIONS_DATA.pendingQrOrders || [];
  if (pending.length === 0) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h5 class="font-heading font-bold text-xs text-amber-900">Đơn chuyển khoản QR đang chờ SePay / Admin đối soát (${pending.length} đơn)</h5>
        <p class="text-[11px] text-amber-800/90 mt-0.5">Chỉ Quản trị viên sau khi kiểm tra sao kê SePay bên dưới mới được bấm xác nhận đã nhận tiền để chuyển đơn sang <strong>Đã thanh toán - Chờ xử lý</strong>.</p>
      </div>
    </div>
    <div class="space-y-2">
      ${pending.map(o => `
        <div class="p-3 rounded bg-white border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono font-extrabold text-xs text-brand-800">#${o.orderId}</span>
              <span class="text-xs font-bold text-slate-900">${escGuideHtml(o.customerName)} (${escGuideHtml(o.customerPhone)})</span>
              <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">${escGuideHtml(o.transferContent)}</span>
            </div>
            <p class="text-[11px] text-slate-500">Tổng cần nhận: <strong class="text-brand-700">${formatVND(o.finalTotal)}</strong> • Tạo lúc ${o.createdAt || '-'}</p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button type="button" onclick="const el=document.getElementById('adminSepaySearch'); if(el){el.value='${o.orderId.replace('-', '')}'; renderAdminSepayTransactions();}" class="px-2.5 py-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition">
              Tìm trên SePay
            </button>
            <button type="button" onclick="handleAdminConfirmOrderFromSepay('${o.orderId}')" class="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition shadow-2xs">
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

  const allTxs = SEPAY_TRANSACTIONS_DATA.transactions || [];
  const searchVal = (document.getElementById('adminSepaySearch')?.value || '').trim().toLowerCase();
  const typeVal = document.getElementById('adminSepayType')?.value || 'all';

  const filtered = allTxs.filter(tx => {
    if (typeVal === 'in' && tx.direction !== 'in') return false;
    if (typeVal === 'out' && tx.direction !== 'out') return false;
    if (searchVal) {
      const hay = `${tx.content || ''} ${tx.referenceNumber || ''} ${tx.matchedOrderId || ''} ${tx.transactionDate || ''}`.toLowerCase();
      if (!hay.includes(searchVal)) return false;
    }
    return true;
  });

  const totalIn = filtered.reduce((s, t) => s + (t.amountIn || 0), 0);
  const totalOut = filtered.reduce((s, t) => s + (t.amountOut || 0), 0);
  const matchedCount = filtered.filter(t => t.matchedOrderId).length;

  if (summaryEl) {
    summaryEl.innerHTML = `
      <div class="bg-white p-3.5 rounded-md border border-slate-200 shadow-2xs text-center">
        <p class="text-[10px] font-bold text-slate-500 uppercase">Số Giao Dịch</p>
        <p class="font-heading font-extrabold text-lg text-slate-900 mt-0.5">${filtered.length}</p>
      </div>
      <div class="bg-emerald-50 p-3.5 rounded-md border border-emerald-200 text-center">
        <p class="text-[10px] font-bold text-emerald-700 uppercase">Tổng Tiền Vào (+)</p>
        <p class="font-heading font-extrabold text-lg text-emerald-800 mt-0.5">+${formatVND(totalIn)}</p>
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
    const isIn = tx.direction === 'in';
    const amountHtml = isIn
      ? `<span class="font-extrabold text-emerald-700">+${formatVND(tx.amountIn)}</span>`
      : `<span class="font-extrabold text-rose-600">-${formatVND(tx.amountOut)}</span>`;

    let matchHtml = `<span class="text-[11px] text-slate-400 italic">Giao dịch khác</span>`;
    if (tx.matchedOrderId) {
      const canAdminConfirm = isIn && !tx.matchedOrderPaid && tx.matchedOrderStatus !== 'Đã hủy';
      if (canAdminConfirm) {
        const safeRef = String(tx.referenceNumber || '').replace(/'/g, '');
        matchHtml = `
          <div class="flex flex-col gap-1">
            <span class="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded w-fit">${tx.matchedOrderId} (Chờ đối soát QR)</span>
            <button type="button" onclick="handleAdminConfirmOrderFromSepay('${tx.matchedOrderId}', '${safeRef}')" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition w-fit">
              ✓ Admin xác nhận đã nhận tiền
            </button>
          </div>
        `;
      } else {
        const displayMatchStatus = (tx.matchedOrderPaid && tx.matchedOrderStatus === 'Chờ xử lý')
          ? 'Đã thanh toán - Chờ xử lý'
          : (tx.matchedOrderStatus || '');
        matchHtml = `
          <div class="space-y-0.5">
            <span class="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded">
              ${tx.matchedOrderId}
            </span>
            <p class="text-[10px] text-slate-500">${displayMatchStatus} • ${tx.matchedCustomerName || ''}</p>
          </div>
        `;
      }
    }

    return `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="p-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">${tx.transactionDate || '-'}</td>
        <td class="p-3 whitespace-nowrap font-mono text-[11px] text-slate-500">${tx.referenceNumber || '-'}</td>
        <td class="p-3 whitespace-nowrap text-right">${amountHtml}</td>
        <td class="p-3 text-slate-800 max-w-xs break-words leading-relaxed">${tx.content || '-'}</td>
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
  const refNote = txRef ? `\nMã tham chiếu SePay: ${txRef}` : '';
  if (!confirm(`Bạn đã đối soát lịch sử giao dịch SePay và xác nhận đã nhận tiền chuyển khoản cho đơn hàng #${orderId}?${refNote}\n\nĐơn sẽ chuyển sang "Đã thanh toán - Chờ xử lý".`)) return;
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

// ================= CẬP NHẬT THÔNG TIN CÁ NHÂN (DÙNG CHUNG CHO TẤT CẢ TÀI KHOẢN) =================
function openAccountProfileModal() {
  if (!currentUser) {
    showToast('Vui lòng đăng nhập để cập nhật thông tin cá nhân!', 'info');
    openLoginModal();
    return;
  }
  const roleLabels = {
    admin: 'Quản Trị Viên',
    sales: 'Nhân Viên Bán Hàng',
    guide: 'Nhân Viên Canh Tác',
    customer: 'Khách Hàng'
  };
  const avatarEl = document.getElementById('accountProfileAvatar');
  const badgeEl = document.getElementById('accountProfileRoleBadge');
  if (avatarEl) avatarEl.innerHTML = '<img src="/static/images/actor-avatar.png" alt="Avatar" class="w-full h-full object-cover">';
  if (badgeEl) badgeEl.textContent = `${roleLabels[currentUser.vaiTro] || currentUser.vaiTro} • @${currentUser.tenDangNhap}`;

  document.getElementById('accountProfileName').value = currentUser.hoTen || '';
  document.getElementById('accountProfilePhone').value = currentUser.soDienThoai || '';
  document.getElementById('accountProfileEmail').value = currentUser.email || '';
  document.getElementById('accountProfileAddress').value = currentUser.diaChi || '';

  // Reset tab mật khẩu về trạng thái sạch
  document.getElementById('accountProfilePasswordPanel')?.reset();
  setInlineFormAlert('changePwErrorBox', '');
  updateChangePasswordStrength();
  switchAccountProfileTab('info');

  document.getElementById('accountProfileModalBackdrop')?.classList.remove('hidden');
}

function closeAccountProfileModal() {
  document.getElementById('accountProfileModalBackdrop')?.classList.add('hidden');
}

function switchAccountProfileTab(tab = 'info') {
  const infoPanel = document.getElementById('accountProfileInfoPanel');
  const pwPanel = document.getElementById('accountProfilePasswordPanel');
  const infoBtn = document.getElementById('accountTabInfoBtn');
  const pwBtn = document.getElementById('accountTabPasswordBtn');

  setInlineFormAlert('changePwErrorBox', '');

  if (tab === 'password') {
    infoPanel?.classList.add('hidden');
    pwPanel?.classList.remove('hidden');
    if (infoBtn) infoBtn.className = 'px-4 py-2.5 text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-slate-700 flex items-center gap-1.5 transition';
    if (pwBtn) pwBtn.className = 'px-4 py-2.5 text-xs font-bold border-b-2 border-brand-600 text-brand-700 flex items-center gap-1.5 transition';
    setTimeout(() => document.getElementById('cpCurrentPassword')?.focus(), 50);
  } else {
    pwPanel?.classList.add('hidden');
    infoPanel?.classList.remove('hidden');
    if (infoBtn) infoBtn.className = 'px-4 py-2.5 text-xs font-bold border-b-2 border-brand-600 text-brand-700 flex items-center gap-1.5 transition';
    if (pwBtn) pwBtn.className = 'px-4 py-2.5 text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-slate-700 flex items-center gap-1.5 transition';
  }
}

function updateChangePasswordStrength() {
  const pw = document.getElementById('cpNewPassword')?.value || '';
  const bar = document.getElementById('cpStrengthBar');
  const text = document.getElementById('cpStrengthText');
  if (!bar || !text || typeof evaluatePasswordStrength !== 'function') return;
  const st = evaluatePasswordStrength(pw);
  bar.style.width = `${st.percent}%`;
  bar.className = `h-full rounded transition-all duration-200 ${st.barClass}`;
  text.textContent = st.label;
  text.className = `text-[10px] font-semibold whitespace-nowrap ${st.textClass}`;
}

async function handleChangeAccountPassword(e) {
  e.preventDefault();
  setInlineFormAlert('changePwErrorBox', '');

  const currentPassword = document.getElementById('cpCurrentPassword')?.value || '';
  const newPassword = document.getElementById('cpNewPassword')?.value || '';
  const confirmPassword = document.getElementById('cpConfirmPassword')?.value || '';
  const btn = document.getElementById('cpSubmitBtn');

  if (!currentPassword) {
    setInlineFormAlert('changePwErrorBox', 'Vui lòng nhập mật khẩu hiện tại.');
    return;
  }
  if (newPassword.length < 6) {
    setInlineFormAlert('changePwErrorBox', 'Mật khẩu mới phải có tối thiểu 6 ký tự.');
    return;
  }
  if (newPassword !== confirmPassword) {
    setInlineFormAlert('changePwErrorBox', 'Xác nhận mật khẩu mới không khớp.');
    return;
  }
  if (newPassword === currentPassword) {
    setInlineFormAlert('changePwErrorBox', 'Mật khẩu mới không được trùng với mật khẩu hiện tại.');
    return;
  }

  const token = typeof getAuthToken === 'function' ? getAuthToken() : '';
  if (!token) {
    setInlineFormAlert('changePwErrorBox', 'Phiên đăng nhập không hợp lệ. Vui lòng đăng xuất và đăng nhập lại.');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang cập nhật...</span>';
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ matKhauHienTai: currentPassword, matKhauMoi: newPassword })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setInlineFormAlert('changePwErrorBox', data.detail || 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại.');
      return;
    }

    document.getElementById('accountProfilePasswordPanel')?.reset();
    updateChangePasswordStrength();
    closeAccountProfileModal();
    showToast(data.message || 'Đã đổi mật khẩu thành công!', 'success');
  } catch (err) {
    setInlineFormAlert('changePwErrorBox', 'Lỗi kết nối máy chủ khi đổi mật khẩu.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = ' <span>Cập Nhật Mật Khẩu</span>';
    }
  }
}

async function handleSaveAccountProfile() {
  if (!currentUser) return;
  const fullName = (document.getElementById('accountProfileName')?.value || '').trim();
  const phone = (document.getElementById('accountProfilePhone')?.value || '').trim();
  const email = (document.getElementById('accountProfileEmail')?.value || '').trim();
  const address = (document.getElementById('accountProfileAddress')?.value || '').trim();

  if (fullName.length < 2) {
    showToast('Vui lòng nhập họ và tên hợp lệ!', 'error');
    return;
  }
  if (!email || !email.includes('@')) {
    showToast('Vui lòng nhập địa chỉ email hợp lệ!', 'error');
    return;
  }

  if (isApiConnected) {
    try {
      const res = await fetch(`${API_BASE}/api/customer/profile?customer_id=${currentUser.maNguoiDung}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hoTen: fullName, soDienThoai: phone, email, diaChi: address })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.detail || 'Không thể cập nhật thông tin cá nhân!', 'error');
        return;
      }
      if (data.hoTen) {
        currentUser.hoTen = data.hoTen;
        currentUser.soDienThoai = data.soDienThoai || '';
        currentUser.email = data.email || email;
        currentUser.diaChi = data.diaChi || '';
      }
    } catch (e) {
      showToast('Lỗi kết nối máy chủ khi lưu thông tin cá nhân!', 'error');
      return;
    }
  } else {
    currentUser.hoTen = fullName;
    currentUser.soDienThoai = phone;
    currentUser.email = email;
    currentUser.diaChi = address;
  }

  // Đồng bộ bộ nhớ & localStorage & UI
  const userInList = USERS.find(u => Number(u.maNguoiDung) === Number(currentUser.maNguoiDung));
  if (userInList) {
    userInList.hoTen = currentUser.hoTen;
    userInList.soDienThoai = currentUser.soDienThoai;
    userInList.email = currentUser.email;
    userInList.diaChi = currentUser.diaChi;
  }
  persistCurrentUserProfile(currentUser);

  updateAuthUI();
  const topUserEl = document.getElementById('workspaceTopUserName');
  if (topUserEl) topUserEl.innerText = `${currentUser.hoTen} (@${currentUser.tenDangNhap})`;
  if (typeof renderAdminUsers === 'function') renderAdminUsers();

  closeAccountProfileModal();
  showToast('Đã cập nhật thông tin cá nhân thành công!', 'success');
}
