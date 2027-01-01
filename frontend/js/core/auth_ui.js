const AUTH_STORAGE_USER_KEY = 'hoanong_current_user';
const AUTH_STORAGE_TOKEN_KEY = 'hoanong_access_token';
const AUTH_STORAGE_EXP_KEY = 'hoanong_token_expires_at';
const AUTH_TAB_GUEST_KEY = 'hoanong_tab_guest';

let authPublicConfig = { googleEnabled: false, googleClientId: '' };
let gisInitialized = false;

function getAuthToken() {
  try {
    const tabToken = sessionStorage.getItem(AUTH_STORAGE_TOKEN_KEY);
    if (tabToken) return tabToken;
    if (sessionStorage.getItem(AUTH_TAB_GUEST_KEY) === '1') return '';
    return localStorage.getItem(AUTH_STORAGE_TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

function saveAuthSession(user, accessToken, rememberMe = true, expiresAt = '') {
  try {
    sessionStorage.removeItem(AUTH_TAB_GUEST_KEY);
    if (rememberMe) {
      // Ghi nhớ đăng nhập: lưu localStorage dùng chung và xóa phiên tạm ở tab này
      [AUTH_STORAGE_USER_KEY, AUTH_STORAGE_TOKEN_KEY, AUTH_STORAGE_EXP_KEY].forEach(k => {
        sessionStorage.removeItem(k);
        localStorage.removeItem(k);
      });
      localStorage.setItem(AUTH_STORAGE_USER_KEY, JSON.stringify(user));
      if (accessToken) localStorage.setItem(AUTH_STORAGE_TOKEN_KEY, accessToken);
      if (expiresAt) localStorage.setItem(AUTH_STORAGE_EXP_KEY, expiresAt);
    } else {
      // Không ghi nhớ: chỉ lưu sessionStorage riêng của tab này, KHÔNG đụng tới localStorage của các tab khác
      [AUTH_STORAGE_USER_KEY, AUTH_STORAGE_TOKEN_KEY, AUTH_STORAGE_EXP_KEY].forEach(k => {
        sessionStorage.removeItem(k);
      });
      sessionStorage.setItem(AUTH_STORAGE_USER_KEY, JSON.stringify(user));
      if (accessToken) sessionStorage.setItem(AUTH_STORAGE_TOKEN_KEY, accessToken);
      if (expiresAt) sessionStorage.setItem(AUTH_STORAGE_EXP_KEY, expiresAt);
    }
  } catch (e) {}
}

function persistCurrentUserProfile(user) {
  if (!user) return;
  try {
    if (sessionStorage.getItem(AUTH_STORAGE_USER_KEY) || sessionStorage.getItem(AUTH_STORAGE_TOKEN_KEY)) {
      sessionStorage.setItem(AUTH_STORAGE_USER_KEY, JSON.stringify(user));
    } else if (localStorage.getItem(AUTH_STORAGE_USER_KEY) || localStorage.getItem(AUTH_STORAGE_TOKEN_KEY)) {
      localStorage.setItem(AUTH_STORAGE_USER_KEY, JSON.stringify(user));
    } else {
      sessionStorage.setItem(AUTH_STORAGE_USER_KEY, JSON.stringify(user));
    }
  } catch (e) {}
}

function clearAuthSession() {
  try {
    const hasTabSession = Boolean(
      sessionStorage.getItem(AUTH_STORAGE_USER_KEY) || sessionStorage.getItem(AUTH_STORAGE_TOKEN_KEY)
    );
    if (hasTabSession) {
      // Tab này đang dùng phiên riêng (bỏ tick Ghi nhớ) -> chỉ đăng xuất đúng tab này
      [AUTH_STORAGE_USER_KEY, AUTH_STORAGE_TOKEN_KEY, AUTH_STORAGE_EXP_KEY].forEach(k => {
        sessionStorage.removeItem(k);
      });
      if (localStorage.getItem(AUTH_STORAGE_USER_KEY)) {
        sessionStorage.setItem(AUTH_TAB_GUEST_KEY, '1');
      }
      return;
    }
    // Tab đang dùng phiên localStorage dùng chung -> xóa sạch
    [localStorage, sessionStorage].forEach(store => {
      store.removeItem(AUTH_STORAGE_USER_KEY);
      store.removeItem(AUTH_STORAGE_TOKEN_KEY);
      store.removeItem(AUTH_STORAGE_EXP_KEY);
    });
    sessionStorage.removeItem(AUTH_TAB_GUEST_KEY);
  } catch (e) {}
}

function initAuth() {
  try {
    const tabUser = sessionStorage.getItem(AUTH_STORAGE_USER_KEY);
    const isTabGuest = sessionStorage.getItem(AUTH_TAB_GUEST_KEY) === '1';
    const savedUser = tabUser || (isTabGuest ? null : localStorage.getItem(AUTH_STORAGE_USER_KEY));
    if (savedUser) {
      const parsed = JSON.parse(savedUser);
      // Tương thích phiên cũ trước khi đồng bộ tên trường Tiếng Việt 1-1
      if (parsed && !parsed.maNguoiDung && parsed.id) {
        currentUser = {
          maNguoiDung: parsed.id,
          tenDangNhap: parsed.username || '',
          hoTen: parsed.fullName || '',
          email: parsed.email || '',
          soDienThoai: parsed.phone || '',
          diaChi: parsed.address || '',
          vaiTro: parsed.role || 'guest',
          vaiTroDb: parsed.dbRole || '',
          trangThai: parsed.status === 'blocked' ? 'BiKhoa' : 'HoatDong',
          ngaySinh: parsed.createdAt || ''
        };
        persistCurrentUserProfile(currentUser);
      } else {
        currentUser = parsed;
      }
      currentActiveRole = currentUser?.vaiTro || 'guest';
    } else {
      currentUser = null;
      currentActiveRole = 'guest';
    }
  } catch (e) {
    currentUser = null;
    currentActiveRole = 'guest';
  }
  loadUserWishlist();
  loadUserCart();
  updateAuthUI();
}

function updateAuthUI() {
  const iconEl = document.getElementById('userAuthRoleIcon');
  const nameEl = document.getElementById('userAuthName');
  const statusContainer = document.getElementById('userAuthStatusContainer');
  const actionGroup = document.getElementById('authActionGroup');
  const headerAuth = document.getElementById('headerAuthContainer');

  if (!currentUser) {
    if (statusContainer) {
      statusContainer.classList.add('hidden');
      statusContainer.classList.remove('flex');
    }

    if (actionGroup) {
      actionGroup.innerHTML = `
        <button onclick="openLoginModal()" class="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded bg-brand-600 hover:bg-brand-700 text-white font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition shadow-sm whitespace-nowrap shrink-0">
          <i class="fa-solid fa-right-to-bracket"></i> Đăng Nhập
        </button>
        <button onclick="openGuestRegisterModal()" class="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0">
          <i class="fa-solid fa-user-plus"></i> Đăng Ký
        </button>
      `;
    }
    if (headerAuth) {
      headerAuth.innerHTML = '';
    }
    const mobileAuth = document.getElementById('mobileAuthRow');
    if (mobileAuth) {
      mobileAuth.innerHTML = `
        <button onclick="toggleMobileMenu(); openLoginModal();" class="w-full text-center py-2.5 rounded bg-brand-600 text-white font-bold text-xs">Đăng Nhập</button>
        <button onclick="toggleMobileMenu(); openGuestRegisterModal();" class="w-full text-center py-2.5 rounded bg-slate-100 text-slate-700 font-bold text-xs">Đăng ký tài khoản mới</button>
      `;
    }
  } else {
    const roleIcons = {
      admin: '',
      customer: '',
      sales: '',
      guide: ''
    };
    const roleLabels = { 
      admin: "Quản Trị Viên", 
      customer: "Khách Hàng", 
      sales: "NV Bán Hàng", 
      guide: "NV Canh Tác" 
    };
    const rolePills = {
      admin: "bg-amber-500 text-slate-950",
      customer: "bg-brand-600 text-white",
      sales: "bg-blue-600 text-white",
      guide: "bg-emerald-600 text-white"
    };
    const ACTOR_AVATAR_URL = '/static/images/actor-avatar.png';
    const roleActionLabels = {
      admin: { label: "Quản Lý Hệ Thống", shortLabel: "Quản Trị" },
      customer: { label: "Đơn Hàng", shortLabel: "Đơn Hàng" },
      sales: { label: "Bán Hàng", shortLabel: "Bán Hàng" },
      guide: { label: "Canh Tác & Cẩm Nang", shortLabel: "Canh Tác" }
    };
    const currentAction = roleActionLabels[currentUser.vaiTro] || { label: "Quản Lý", shortLabel: "Quản Lý" };

    if (currentUser.vaiTro === 'customer') {
      if (statusContainer) {
        statusContainer.classList.add('hidden');
        statusContainer.classList.remove('flex');
      }
      if (actionGroup) {
        actionGroup.innerHTML = `
          <span class="text-xs text-slate-300 mr-1 hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <img src="${ACTOR_AVATAR_URL}" alt="Avatar" class="w-5 h-5 rounded-full object-cover shrink-0">
            <span>Xin chào, <strong class="text-white">${currentUser.hoTen}</strong></span>
          </span>
          <button onclick="openRoleModal('${currentUser.vaiTro}')" class="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded bg-brand-600 hover:bg-brand-700 text-white font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition shadow-sm whitespace-nowrap shrink-0" title="${currentAction.label}">
            ${currentAction.label}
          </button>
          <button onclick="openAccountProfileModal()" class="px-2 sm:px-3 py-1 sm:py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0" title="Cập nhật thông tin cá nhân">
            <i class="fa-solid fa-user-pen text-emerald-400"></i> <span class="hidden sm:inline">Thông tin cá nhân</span>
          </button>
          <button onclick="handleLogout()" class="px-2 sm:px-3.5 py-1 sm:py-1.5 rounded bg-rose-600/90 hover:bg-rose-700 text-white font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0" title="Đăng Xuất">
            <i class="fa-solid fa-arrow-right-from-bracket"></i> <span class="hidden sm:inline">Đăng Xuất</span>
          </button>
        `;
      }
    } else {
      if (statusContainer) {
        statusContainer.classList.remove('hidden');
        statusContainer.classList.add('flex');
      }
      if (iconEl) iconEl.innerHTML = `<img src="${ACTOR_AVATAR_URL}" alt="Avatar" class="w-5 h-5 rounded-full object-cover shrink-0">`;
      if (nameEl) nameEl.innerHTML = `<span class="hidden sm:inline text-white">${roleLabels[currentUser.vaiTro]}:</span> <strong class="text-white truncate max-w-[92px] sm:max-w-none inline-block align-bottom">${currentUser.hoTen}</strong>`;

      if (actionGroup) {
        actionGroup.innerHTML = `
          <button onclick="openRoleModal('${currentUser.vaiTro}')" class="px-2 sm:px-3.5 py-1 sm:py-1.5 rounded bg-brand-600 hover:bg-brand-700 text-white font-bold text-[11px] sm:text-xs flex items-center gap-1 transition shadow-sm whitespace-nowrap shrink-0" title="${currentAction.label}">
            <span class="sm:hidden">${currentAction.shortLabel}</span><span class="hidden sm:inline">${currentAction.label}</span>
          </button>
          <button onclick="openRoleModal('customer'); switchSubTab('customer', 'tracking');" class="px-2 sm:px-3 py-1 sm:py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0" title="Xem đơn hàng cá nhân của bạn">
            <i class="fa-solid fa-bag-shopping text-emerald-400"></i> <span class="hidden sm:inline">Đơn của tôi</span>
          </button>
          <button onclick="openAccountProfileModal()" class="px-2 sm:px-3 py-1 sm:py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0" title="Cập nhật thông tin cá nhân">
            <i class="fa-solid fa-user-pen text-emerald-400"></i> <span class="hidden md:inline">Thông tin cá nhân</span>
          </button>
          <button onclick="handleLogout()" class="px-2 sm:px-3.5 py-1 sm:py-1.5 rounded bg-rose-600/90 hover:bg-rose-700 text-white font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0" title="Đăng Xuất">
            <i class="fa-solid fa-arrow-right-from-bracket"></i> <span class="hidden sm:inline">Đăng Xuất</span>
          </button>
        `;
      }
    }

    if (headerAuth) {
      headerAuth.innerHTML = '';
    }

    const mobileAuth = document.getElementById('mobileAuthRow');
    if (mobileAuth) {
      mobileAuth.innerHTML = `
        <button onclick="toggleMobileMenu(); openRoleModal('${currentUser.vaiTro}');" class="w-full text-center py-2.5 rounded bg-brand-600 text-white font-bold text-xs flex items-center justify-center gap-2">
          ${currentAction.label}
        </button>
        <button onclick="toggleMobileMenu(); openAccountProfileModal();" class="w-full text-center py-2.5 rounded bg-emerald-50 text-brand-800 border border-emerald-200 font-bold text-xs flex items-center justify-center gap-2">
          <i class="fa-solid fa-user-pen"></i> Thông tin cá nhân
        </button>
        <button onclick="toggleMobileMenu(); handleLogout();" class="w-full text-center py-2.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs flex items-center justify-center gap-2">
          <i class="fa-solid fa-arrow-right-from-bracket"></i> Đăng Xuất
        </button>
      `;
    }
  }
  if (typeof syncChatFloatingVisibility === 'function') {
    syncChatFloatingVisibility();
  }
  if (typeof syncSiteTopShellOffset === 'function') {
    syncSiteTopShellOffset();
  }
}

function setInlineFormAlert(boxId, message) {
  const box = document.getElementById(boxId);
  if (!box) return;
  const textEl = box.querySelector('.alert-text');
  if (!message) {
    box.classList.add('hidden');
    if (textEl) textEl.textContent = '';
    return;
  }
  if (textEl) textEl.textContent = message;
  box.classList.remove('hidden');
}

function togglePasswordVisibility(inputId, btnEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';
  const icon = btnEl?.querySelector('i');
  if (icon) {
    icon.className = isPassword ? 'fa-regular fa-eye-slash text-xs' : 'fa-regular fa-eye text-xs';
  }
}

function evaluatePasswordStrength(password) {
  const pw = String(password || '');
  if (!pw) {
    return { percent: 0, label: 'Chưa nhập', barClass: 'bg-slate-300', textClass: 'text-slate-400' };
  }
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (pw.length < 6 || score <= 1) {
    return { percent: 25, label: 'Yếu (tối thiểu 6 ký tự)', barClass: 'bg-rose-500', textClass: 'text-rose-600' };
  }
  if (score === 2) {
    return { percent: 50, label: 'Trung bình', barClass: 'bg-amber-500', textClass: 'text-amber-600' };
  }
  if (score === 3) {
    return { percent: 75, label: 'Khá mạnh', barClass: 'bg-emerald-500', textClass: 'text-emerald-600' };
  }
  return { percent: 100, label: 'Rất mạnh', barClass: 'bg-brand-600', textClass: 'text-brand-700' };
}

function switchAuthModalView(view = 'login') {
  const loginView = document.getElementById('authLoginView');
  const forgotView = document.getElementById('authForgotView');
  const titleEl = document.getElementById('loginModalTitle');
  const subEl = document.getElementById('loginModalSubtitle');
  const iconEl = document.getElementById('loginModalIcon');

  setInlineFormAlert('loginErrorBox', '');
  setInlineFormAlert('forgotErrorBox', '');

  if (view === 'forgot') {
    loginView?.classList.add('hidden');
    forgotView?.classList.remove('hidden');
    if (titleEl) titleEl.textContent = 'Khôi Phục Mật Khẩu';
    if (subEl) subEl.textContent = 'Xác thực bằng mã OTP 6 số để đặt lại mật khẩu';
    if (iconEl) iconEl.innerHTML = '<i class="fa-solid fa-key"></i>';
    document.getElementById('forgotOtpNoticeBanner')?.classList.add('hidden');
    document.getElementById('forgotResetForm')?.classList.add('hidden');
    const loginUserVal = (document.getElementById('loginUsername')?.value || '').trim();
    const forgotInput = document.getElementById('forgotIdentifier');
    if (forgotInput && !forgotInput.value && loginUserVal) {
      forgotInput.value = loginUserVal;
    }
    setTimeout(() => forgotInput?.focus(), 60);
  } else {
    forgotView?.classList.add('hidden');
    loginView?.classList.remove('hidden');
    if (titleEl) titleEl.textContent = 'Đăng Nhập';
    if (subEl) subEl.textContent = 'Chào mừng bạn quay lại HOA NÔNG SEEDLINGS';
    if (iconEl) iconEl.innerHTML = '<i class="fa-solid fa-seedling"></i>';
    renderGoogleSignInButtons();
    setTimeout(() => document.getElementById('loginUsername')?.focus(), 60);
  }
}

function openLoginModal(requiredRole = null) {
  switchAuthModalView('login');
  const form = document.getElementById('loginAuthForm');
  if (form) form.reset();
  const rememberEl = document.getElementById('loginRememberMe');
  if (rememberEl) rememberEl.checked = false;

  const subEl = document.getElementById('loginModalSubtitle');
  if (subEl) {
    if (requiredRole === 'customer') {
      subEl.textContent = 'Vui lòng đăng nhập tài khoản khách hàng để tiếp tục';
    } else if (requiredRole && ['admin', 'sales', 'guide'].includes(requiredRole)) {
      subEl.textContent = 'Đăng nhập bằng tài khoản được phân quyền để truy cập';
    } else {
      subEl.textContent = 'Chào mừng bạn quay lại HOA NÔNG SEEDLINGS';
    }
  }

  document.getElementById('loginModalBackdrop')?.classList.remove('hidden');
  renderGoogleSignInButtons();
}

function closeLoginModal() {
  document.getElementById('loginModalBackdrop')?.classList.add('hidden');
}

function completeUserLogin(user, accessToken, rememberMe = true, expiresAt = '', toastMessage = '') {
  currentUser = user;
  currentActiveRole = user.vaiTro;
  saveAuthSession(user, accessToken, rememberMe, expiresAt);

  if (Array.isArray(USERS)) {
    const existingIdx = USERS.findIndex(u => Number(u.maNguoiDung) === Number(user.maNguoiDung));
    if (existingIdx >= 0) {
      USERS[existingIdx] = { ...USERS[existingIdx], ...user };
    } else {
      USERS.push(user);
    }
  }

  loadUserWishlist();
  loadUserCart();
  updateAuthUI();
  if (isApiConnected && typeof syncActorsDataFromApi === 'function') {
    syncActorsDataFromApi();
  }
  if (typeof renderCustomerOrders === 'function') renderCustomerOrders();
  if (typeof renderProducts === 'function') renderProducts();
  closeLoginModal();
  if (typeof closeGuestRegisterModal === 'function') closeGuestRegisterModal();
  if (typeof closeRoleModal === 'function') closeRoleModal();
  showToast(toastMessage || `Đăng nhập thành công! Chào mừng ${currentUser.hoTen}`, 'success');
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  setInlineFormAlert('loginErrorBox', '');

  const taiKhoan = (document.getElementById('loginUsername')?.value || '').trim();
  const matKhau = document.getElementById('loginPassword')?.value || '';
  const ghiNhoDangNhap = Boolean(document.getElementById('loginRememberMe')?.checked);
  const submitBtn = document.getElementById('loginSubmitBtn');

  if (!taiKhoan || !matKhau) {
    setInlineFormAlert('loginErrorBox', 'Vui lòng nhập đầy đủ Email/Số điện thoại và Mật khẩu.');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang xác thực...</span>';
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taiKhoan, matKhau, ghiNhoDangNhap })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.user) {
      setInlineFormAlert('loginErrorBox', data.detail || 'Email/số điện thoại hoặc mật khẩu không chính xác.');
      return;
    }

    isApiConnected = true;
    completeUserLogin(data.user, data.accessToken, ghiNhoDangNhap, data.expiresAt, data.message);
  } catch (err) {
    setInlineFormAlert('loginErrorBox', 'Không thể kết nối tới máy chủ xác thực. Vui lòng khởi chạy backend (start.bat) rồi thử lại.');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> <span>Đăng Nhập</span>';
    }
  }
}

async function handleRequestPasswordOtp(e) {
  e.preventDefault();
  setInlineFormAlert('forgotErrorBox', '');
  const taiKhoan = (document.getElementById('forgotIdentifier')?.value || '').trim();
  const btn = document.getElementById('forgotSendOtpBtn');
  if (!taiKhoan) {
    setInlineFormAlert('forgotErrorBox', 'Vui lòng nhập Email hoặc Số điện thoại đã đăng ký.');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang tạo mã OTP...</span>';
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taiKhoan })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setInlineFormAlert('forgotErrorBox', data.detail || 'Không tìm thấy tài khoản khớp với thông tin đã nhập.');
      return;
    }

    const emailEl = document.getElementById('forgotResolvedEmail');
    const maskedEl = document.getElementById('forgotOtpMaskedTarget');
    if (emailEl) emailEl.value = data.email || '';
    if (maskedEl) {
      maskedEl.textContent = `Mã xác thực 6 chữ số đã được gửi tới hộp thư ${data.maskedEmail || data.email}. Vui lòng kiểm tra Hộp thư đến (hoặc Thư rác / Spam).`;
    }

    document.getElementById('forgotOtpNoticeBanner')?.classList.remove('hidden');
    document.getElementById('forgotResetForm')?.classList.remove('hidden');
    document.getElementById('forgotOtpCode')?.focus();
    showToast(data.message || 'Đã gửi mã xác thực OTP 6 số qua Email (hiệu lực 10 phút).', 'success');
  } catch (err) {
    setInlineFormAlert('forgotErrorBox', 'Không thể kết nối máy chủ. Vui lòng kiểm tra backend.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = ' <span>Gửi Lại Mã OTP</span>';
    }
  }
}

async function handleConfirmPasswordReset(e) {
  e.preventDefault();
  setInlineFormAlert('forgotErrorBox', '');

  const email = (document.getElementById('forgotResolvedEmail')?.value || '').trim();
  const otp = (document.getElementById('forgotOtpCode')?.value || '').trim();
  const newPassword = document.getElementById('forgotNewPassword')?.value || '';
  const confirmPassword = document.getElementById('forgotConfirmPassword')?.value || '';
  const btn = document.getElementById('forgotResetSubmitBtn');

  if (!/^\d{6}$/.test(otp)) {
    setInlineFormAlert('forgotErrorBox', 'Mã OTP phải gồm đúng 6 chữ số.');
    return;
  }
  if (newPassword.length < 6) {
    setInlineFormAlert('forgotErrorBox', 'Mật khẩu mới phải có tối thiểu 6 ký tự.');
    return;
  }
  if (newPassword !== confirmPassword) {
    setInlineFormAlert('forgotErrorBox', 'Xác nhận mật khẩu mới không khớp.');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang cập nhật mật khẩu...</span>';
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp, matKhauMoi: newPassword })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setInlineFormAlert('forgotErrorBox', data.detail || 'Mã OTP không đúng hoặc đã hết hạn.');
      return;
    }

    document.getElementById('forgotResetForm')?.reset();
    document.getElementById('forgotRequestForm')?.reset();
    switchAuthModalView('login');
    const loginUserEl = document.getElementById('loginUsername');
    if (loginUserEl && email) loginUserEl.value = email;
    document.getElementById('loginPassword')?.focus();
    showToast(data.message || 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập lại.', 'success');
  } catch (err) {
    setInlineFormAlert('forgotErrorBox', 'Không thể kết nối máy chủ để đặt lại mật khẩu.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = ' <span>Xác Nhận Đặt Lại Mật Khẩu</span>';
    }
  }
}

async function loadAuthPublicConfig() {
  try {
    const res = await fetch(`${API_BASE}/api/auth/config`);
    if (res.ok) {
      const cfg = await res.json();
      authPublicConfig = {
        googleEnabled: Boolean(cfg.googleEnabled && cfg.googleClientId),
        googleClientId: String(cfg.googleClientId || '').trim()
      };
    }
  } catch (e) {
    authPublicConfig = { googleEnabled: false, googleClientId: '' };
  }
  initGoogleSignIn(0);
}

function initGoogleSignIn(retryCount = 0) {
  if (!authPublicConfig.googleEnabled) {
    renderGoogleSignInButtons();
    return;
  }
  if (!window.google?.accounts?.id) {
    if (retryCount < 12) {
      setTimeout(() => initGoogleSignIn(retryCount + 1), 300);
    } else {
      renderGoogleSignInButtons();
    }
    return;
  }
  if (!gisInitialized) {
    window.google.accounts.id.initialize({
      client_id: authPublicConfig.googleClientId,
      callback: handleGoogleCredentialResponse,
      ux_mode: 'popup',
      auto_select: false
    });
    gisInitialized = true;
  }
  renderGoogleSignInButtons();
}

function renderGoogleSignInButtons() {
  const targets = [
    { id: 'googleSignInLoginWrap', text: 'continue_with', fallbackLabel: 'Tiếp tục với Google' },
    { id: 'googleSignInRegisterWrap', text: 'signup_with', fallbackLabel: 'Đăng ký nhanh bằng Google' }
  ];

  targets.forEach(({ id, text, fallbackLabel }) => {
    const el = document.getElementById(id);
    if (!el) return;

    if (authPublicConfig.googleEnabled && gisInitialized && window.google?.accounts?.id) {
      el.innerHTML = '';
      try {
        window.google.accounts.id.renderButton(el, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          locale: 'vi',
          width: Math.min(340, Math.max(260, el.parentElement?.clientWidth ? el.parentElement.clientWidth - 8 : 320))
        });
      } catch (e) {
        el.innerHTML = buildGoogleFallbackButtonHtml(fallbackLabel);
      }
    } else {
      el.innerHTML = buildGoogleFallbackButtonHtml(fallbackLabel);
    }
  });
}

function buildGoogleFallbackButtonHtml(label) {
  return `
    <button type="button" onclick="handleGoogleFallbackClick()" class="w-full py-2.5 px-4 rounded-md border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs shadow-xs transition flex items-center justify-center gap-2.5">
      <svg class="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.212 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
        <path fill="#FF3D00" d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
        <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.192 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
        <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
      </svg>
      <span>${label}</span>
    </button>
  `;
}

function handleGoogleFallbackClick() {
  const msg = !isApiConnected
    ? 'Vui lòng khởi chạy máy chủ backend (start.bat) để sử dụng Đăng nhập bằng Google.'
    : 'Đăng nhập Google chưa được kích hoạt: hãy cấu hình GOOGLE_CLIENT_ID trong tệp .env rồi khởi động lại máy chủ.';
  setInlineFormAlert('loginErrorBox', msg);
  setInlineFormAlert('registerErrorBox', msg);
  showToast(msg, 'info');
}

async function handleGoogleCredentialResponse(response) {
  const idToken = response?.credential || '';
  if (!idToken) {
    setInlineFormAlert('loginErrorBox', 'Không nhận được mã xác thực từ Google. Vui lòng thử lại.');
    return;
  }
  const rememberMe = Boolean(document.getElementById('loginRememberMe')?.checked);
  try {
    const res = await fetch(`${API_BASE}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken, ghiNhoDangNhap: rememberMe })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.user) {
      const errMsg = data.detail || 'Đăng nhập Google không thành công.';
      setInlineFormAlert('loginErrorBox', errMsg);
      setInlineFormAlert('registerErrorBox', errMsg);
      showToast(errMsg, 'error');
      return;
    }
    completeUserLogin(data.user, data.accessToken, rememberMe, data.expiresAt, data.message);
  } catch (err) {
    const errMsg = 'Lỗi kết nối máy chủ khi xác thực Google.';
    setInlineFormAlert('loginErrorBox', errMsg);
    showToast(errMsg, 'error');
  }
}

async function verifyAuthSessionWithServer() {
  if (!currentUser || !isApiConnected) return;
  const token = getAuthToken();
  if (!token) {
    // Phiên cũ trước khi nâng cấp bảo mật (chưa có accessToken ký số)
    handleLogout(true);
    showToast('Hệ thống đã nâng cấp bảo mật xác thực. Vui lòng đăng nhập lại!', 'info');
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/api/auth/me`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.user) {
        currentUser = data.user;
        currentActiveRole = currentUser.vaiTro;
        persistCurrentUserProfile(currentUser);
        updateAuthUI();
      }
    } else if (res.status === 401 || res.status === 403) {
      const errData = await res.json().catch(() => ({}));
      handleLogout(true);
      showToast(errData.detail || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!', 'info');
    }
  } catch (e) {}
}

function handleLogout(silent = false) {
  if (typeof _stopChatPolls === 'function') _stopChatPolls();
  currentUser = null;
  currentActiveRole = 'guest';
  isWishlistFilterActive = false;
  wishlist = [];
  cart = [];
  ORDERS = [];
  appliedCoupon = null;

  const drawer = document.getElementById('cartDrawer');
  const backdrop = document.getElementById('cartDrawerBackdrop');
  if (drawer && !drawer.classList.contains('translate-x-full')) {
    drawer.classList.add('translate-x-full');
    backdrop?.classList.add('hidden');
  }
  ['orderName', 'orderPhone', 'orderAddress', 'orderNote'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  updateWishlistUI();
  updateCartUI();
  renderProducts();
  clearAuthSession();
  updateAuthUI();
  closeRoleModal();
  renderCustomerOrders();
  if (!silent) {
    showToast('Đã đăng xuất tài khoản. Bạn đang xem với tư cách Khách Vãng Lai.', 'info');
  }
}

function openGuestRegisterModal() {
  closeRoleModal();
  document.getElementById('guestRegisterForm')?.reset();
  if (typeof setInlineFormAlert === 'function') setInlineFormAlert('registerErrorBox', '');
  updateRegisterPasswordStrength();
  if (typeof initVnAddressPicker === 'function') initVnAddressPicker('reg');
  document.getElementById('guestRegisterModalBackdrop')?.classList.remove('hidden');
  if (typeof renderGoogleSignInButtons === 'function') renderGoogleSignInButtons();
  setTimeout(() => document.getElementById('regFullName')?.focus(), 60);
}

function closeGuestRegisterModal() {
  document.getElementById('guestRegisterModalBackdrop')?.classList.add('hidden');
}

function updateRegisterPasswordStrength() {
  const pw = document.getElementById('regPassword')?.value || '';
  const bar = document.getElementById('regPasswordStrengthBar');
  const text = document.getElementById('regPasswordStrengthText');
  if (!bar || !text || typeof evaluatePasswordStrength !== 'function') return;
  const st = evaluatePasswordStrength(pw);
  bar.style.width = `${st.percent}%`;
  bar.className = `h-full rounded transition-all duration-200 ${st.barClass}`;
  text.textContent = st.label;
  text.className = `text-[10px] font-semibold whitespace-nowrap ${st.textClass}`;
}

async function handleGuestRegister(e) {
  e.preventDefault();
  if (typeof setInlineFormAlert === 'function') setInlineFormAlert('registerErrorBox', '');

  const fullName = (document.getElementById('regFullName')?.value || '').trim();
  const email = (document.getElementById('regEmail')?.value || '').trim();
  const phone = (document.getElementById('regPhone')?.value || '').trim();
  const password = document.getElementById('regPassword')?.value || '';
  const confirmPassword = document.getElementById('regPasswordConfirm')?.value || '';
  const address = (document.getElementById('regAddress')?.value || '').trim();
  const submitBtn = document.getElementById('registerSubmitBtn');

  if (fullName.length < 2) {
    setInlineFormAlert('registerErrorBox', 'Vui lòng nhập họ và tên hợp lệ (tối thiểu 2 ký tự).');
    return;
  }
  if (!email.includes('@')) {
    setInlineFormAlert('registerErrorBox', 'Địa chỉ email không hợp lệ.');
    return;
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 9 || phoneDigits.length > 11) {
    setInlineFormAlert('registerErrorBox', 'Số điện thoại phải gồm 9–11 chữ số.');
    return;
  }
  if (password.length < 6) {
    setInlineFormAlert('registerErrorBox', 'Mật khẩu phải có tối thiểu 6 ký tự.');
    return;
  }
  if (password !== confirmPassword) {
    setInlineFormAlert('registerErrorBox', 'Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang tạo tài khoản...</span>';
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hoTen: fullName, email, soDienThoai: phone, matKhau: password, diaChi: address })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.user) {
      setInlineFormAlert('registerErrorBox', data.detail || 'Không thể đăng ký tài khoản. Vui lòng kiểm tra lại thông tin.');
      return;
    }

    isApiConnected = true;
    e.target.reset();
    updateRegisterPasswordStrength();
    completeUserLogin(data.user, data.accessToken, true, data.expiresAt, data.message || `Chào mừng ${fullName}! Đăng ký tài khoản thành công.`);
  } catch (err) {
    setInlineFormAlert('registerErrorBox', 'Không thể kết nối máy chủ để đăng ký. Vui lòng khởi chạy backend (start.bat).');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = ' <span>Tạo Tài Khoản &amp; Đăng Nhập</span>';
    }
  }
}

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
  if (typeof initVnAddressPicker === 'function') initVnAddressPicker('profile');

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

