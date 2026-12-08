// ================= DATA REPOSITORY (TẢI TRỰC TIẾP TỪ MYSQL API) =================
let PRODUCTS = [];

// ================= STATE MANAGEMENT =================
let cart = [];
let wishlist = [];
let isWishlistFilterActive = false;
let currentCategory = 'all';
let currentSearchTerm = '';
let currentSort = 'featured';
let appliedCoupon = null;
let currentUser = null; // null = Khách Vãng Lai (Guest)
let currentActiveRole = 'guest'; // admin, customer, sales, guide, guest
let selectedRating = 5;

// ================= KHO DỮ LIỆU ĐỒNG BỘ TỪ BACKEND MYSQL =================
let USERS = [];
let CATEGORIES = [
  { id: "all", name: "Tất cả giống cây", icon: "fa-layer-group" }
];
let ARTICLES = [];
let GUIDES = [];
let REVIEWS = [];
let INVENTORY = {};
let COUPONS = {};
let ORDERS = [];

// ================= AUTHENTICATION & ROLE MANAGEMENT SYSTEM =================
const AUTH_STORAGE_USER_KEY = 'hoanong_current_user';
const AUTH_STORAGE_TOKEN_KEY = 'hoanong_access_token';
const AUTH_STORAGE_EXP_KEY = 'hoanong_token_expires_at';

let authPublicConfig = { googleEnabled: false, googleClientId: '' };
let gisInitialized = false;

function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_STORAGE_TOKEN_KEY) || sessionStorage.getItem(AUTH_STORAGE_TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

function saveAuthSession(user, accessToken, rememberMe = true, expiresAt = '') {
  clearAuthSession();
  const targetStorage = rememberMe ? localStorage : sessionStorage;
  try {
    targetStorage.setItem(AUTH_STORAGE_USER_KEY, JSON.stringify(user));
    if (accessToken) targetStorage.setItem(AUTH_STORAGE_TOKEN_KEY, accessToken);
    if (expiresAt) targetStorage.setItem(AUTH_STORAGE_EXP_KEY, expiresAt);
  } catch (e) {}
}

function persistCurrentUserProfile(user) {
  if (!user) return;
  try {
    if (localStorage.getItem(AUTH_STORAGE_USER_KEY) || localStorage.getItem(AUTH_STORAGE_TOKEN_KEY)) {
      localStorage.setItem(AUTH_STORAGE_USER_KEY, JSON.stringify(user));
    } else if (sessionStorage.getItem(AUTH_STORAGE_USER_KEY) || sessionStorage.getItem(AUTH_STORAGE_TOKEN_KEY)) {
      sessionStorage.setItem(AUTH_STORAGE_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.setItem(AUTH_STORAGE_USER_KEY, JSON.stringify(user));
    }
  } catch (e) {}
}

function clearAuthSession() {
  try {
    [localStorage, sessionStorage].forEach(store => {
      store.removeItem(AUTH_STORAGE_USER_KEY);
      store.removeItem(AUTH_STORAGE_TOKEN_KEY);
      store.removeItem(AUTH_STORAGE_EXP_KEY);
    });
  } catch (e) {}
}

function initAuth() {
  try {
    const savedUser = localStorage.getItem(AUTH_STORAGE_USER_KEY) || sessionStorage.getItem(AUTH_STORAGE_USER_KEY);
    if (savedUser) {
      currentUser = JSON.parse(savedUser);
      currentActiveRole = currentUser.role || 'guest';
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
  const pillEl = document.getElementById('userAuthRolePill');
  const statusContainer = document.getElementById('userAuthStatusContainer');
  const actionGroup = document.getElementById('authActionGroup');
  const headerAuth = document.getElementById('headerAuthContainer');
  const headerRoleText = document.getElementById('headerRoleBtnText');

  if (!currentUser) {
    // Guest state: Hide account status completely from UI, align Login / Register to far right
    if (statusContainer) {
      statusContainer.classList.add('hidden');
      statusContainer.classList.remove('flex');
    }

    if (actionGroup) {
      actionGroup.innerHTML = `
        <button onclick="openLoginModal()" class="px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-sm">
          <i class="fa-solid fa-right-to-bracket"></i> Đăng Nhập
        </button>
        <button onclick="openGuestRegisterModal()" class="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs flex items-center gap-1.5 transition">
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
        <button onclick="toggleMobileMenu(); openLoginModal();" class="w-full text-center py-2.5 rounded-xl bg-brand-600 text-white font-bold text-xs">Đăng Nhập</button>
        <button onclick="toggleMobileMenu(); openGuestRegisterModal();" class="w-full text-center py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs">Đăng ký tài khoản mới</button>
      `;
    }
    if (headerRoleText) headerRoleText.innerText = "Bảng Tác Nhân (5 Vai Trò)";
  } else {
    // Authenticated user state
    const roleIcons = {
      admin: '<i class="fa-solid fa-shield-halved"></i>',
      customer: '<i class="fa-solid fa-user"></i>',
      sales: '<i class="fa-solid fa-headset"></i>',
      guide: '<i class="fa-solid fa-seedling"></i>'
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
    const roleActionLabels = {
      admin: { label: "Quản Lý Hệ Thống", icon: "fa-solid fa-gauge-high" },
      customer: { label: "Đơn Hàng", icon: "fa-solid fa-bag-shopping" },
      sales: { label: "Bán Hàng", icon: "fa-solid fa-boxes-packing" },
      guide: { label: "Canh Tác & Cẩm Nang", icon: "fa-solid fa-tractor" }
    };
    const currentAction = roleActionLabels[currentUser.role] || { label: "Quản Lý", icon: "fa-solid fa-table-columns" };

    // For regular customers (user interface): Hide internal status badge to keep interface clean
    if (currentUser.role === 'customer') {
      if (statusContainer) {
        statusContainer.classList.add('hidden');
        statusContainer.classList.remove('flex');
      }
      if (actionGroup) {
        actionGroup.innerHTML = `
          <span class="text-xs text-slate-300 mr-1 hidden sm:inline">Xin chào, <strong class="text-white">${currentUser.fullName}</strong></span>
          <button onclick="openRoleModal('${currentUser.role}')" class="px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-sm" title="${currentAction.label}">
            <i class="${currentAction.icon}"></i> ${currentAction.label}
          </button>
          <button onclick="openAccountProfileModal()" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-bold text-xs flex items-center gap-1.5 transition" title="Cập nhật thông tin cá nhân">
            <i class="fa-solid fa-user-pen text-emerald-400"></i> <span class="hidden sm:inline">Thông tin cá nhân</span>
          </button>
          <button onclick="handleLogout()" class="px-3.5 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 transition">
            <i class="fa-solid fa-arrow-right-from-bracket"></i> Đăng Xuất
          </button>
        `;
      }
    } else {
      // For staff/admin: Show their administrative badge on the left
      if (statusContainer) {
        statusContainer.classList.remove('hidden');
        statusContainer.classList.add('flex');
      }
      if (iconEl) iconEl.innerHTML = roleIcons[currentUser.role] || '<i class="fa-solid fa-user"></i>';
      if (nameEl) nameEl.innerHTML = `<span class="text-amber-300">${roleLabels[currentUser.role]}:</span> <strong>${currentUser.fullName}</strong> (@${currentUser.username})`;
      if (pillEl) {
        pillEl.className = `${rolePills[currentUser.role] || 'bg-slate-700 text-white'} text-[10px] font-bold px-2 py-0.5 rounded-full uppercase`;
        pillEl.innerText = currentUser.role.toUpperCase();
      }

      if (actionGroup) {
        actionGroup.innerHTML = `
          <button onclick="openRoleModal('${currentUser.role}')" class="px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-sm" title="${currentAction.label}">
            <i class="${currentAction.icon}"></i> ${currentAction.label}
          </button>
          <button onclick="openRoleModal('customer'); switchSubTab('customer', 'orders');" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-bold text-xs flex items-center gap-1.5 transition" title="Xem đơn hàng cá nhân của bạn">
            <i class="fa-solid fa-bag-shopping text-emerald-400"></i> Đơn của tôi
          </button>
          <button onclick="openAccountProfileModal()" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-bold text-xs flex items-center gap-1.5 transition" title="Cập nhật thông tin cá nhân">
            <i class="fa-solid fa-user-pen text-emerald-400"></i> <span class="hidden md:inline">Thông tin cá nhân</span>
          </button>
          <button onclick="handleLogout()" class="px-3.5 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 transition">
            <i class="fa-solid fa-arrow-right-from-bracket"></i> Đăng Xuất
          </button>
        `;
      }
    }

    // Header Navbar (to the right of "Liên hệ"): Kept clean
    if (headerAuth) {
      headerAuth.innerHTML = '';
    }

    // Mobile drawer auth actions
    const mobileAuth = document.getElementById('mobileAuthRow');
    if (mobileAuth) {
      mobileAuth.innerHTML = `
        <button onclick="toggleMobileMenu(); openRoleModal('${currentUser.role}');" class="w-full text-center py-2.5 rounded-xl bg-brand-600 text-white font-bold text-xs flex items-center justify-center gap-2">
          <i class="${currentAction.icon}"></i> ${currentAction.label}
        </button>
        <button onclick="toggleMobileMenu(); openAccountProfileModal();" class="w-full text-center py-2.5 rounded-xl bg-emerald-50 text-brand-800 border border-emerald-200 font-bold text-xs flex items-center justify-center gap-2">
          <i class="fa-solid fa-user-pen"></i> Thông tin cá nhân
        </button>
        <button onclick="toggleMobileMenu(); handleLogout();" class="w-full text-center py-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs flex items-center justify-center gap-2">
          <i class="fa-solid fa-arrow-right-from-bracket"></i> Đăng Xuất
        </button>
      `;
    }
    if (headerRoleText) headerRoleText.innerText = `Phân Hệ: ${currentUser.role.toUpperCase()}`;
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
    if (iconEl) iconEl.innerHTML = '<i class="fa-solid fa-shield-halved"></i>';
    document.getElementById('forgotDemoOtpBanner')?.classList.add('hidden');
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
  if (rememberEl) rememberEl.checked = true;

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
  currentActiveRole = user.role;
  saveAuthSession(user, accessToken, rememberMe, expiresAt);

  // Đồng bộ vào danh sách USERS trong bộ nhớ nếu là tài khoản mới
  if (Array.isArray(USERS)) {
    const existingIdx = USERS.findIndex(u => Number(u.id) === Number(user.id));
    if (existingIdx >= 0) {
      USERS[existingIdx] = { ...USERS[existingIdx], ...user };
    } else {
      USERS.push(user);
    }
  }

  loadUserWishlist();
  loadUserCart();
  updateAuthUI();
  if (typeof renderCustomerOrders === 'function') renderCustomerOrders();
  if (typeof renderProducts === 'function') renderProducts();
  closeLoginModal();
  if (typeof closeGuestRegisterModal === 'function') closeGuestRegisterModal();
  if (typeof closeRoleModal === 'function') closeRoleModal();
  showToast(toastMessage || `Đăng nhập thành công! Chào mừng ${currentUser.fullName}`, 'success');
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  setInlineFormAlert('loginErrorBox', '');

  const username = (document.getElementById('loginUsername')?.value || '').trim();
  const password = document.getElementById('loginPassword')?.value || '';
  const rememberMe = Boolean(document.getElementById('loginRememberMe')?.checked);
  const submitBtn = document.getElementById('loginSubmitBtn');

  if (!username || !password) {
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
      body: JSON.stringify({ username, password, rememberMe })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.user) {
      setInlineFormAlert('loginErrorBox', data.detail || 'Email/số điện thoại hoặc mật khẩu không chính xác.');
      return;
    }

    isApiConnected = true;
    completeUserLogin(data.user, data.accessToken, rememberMe, data.expiresAt, data.message);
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
  const identifier = (document.getElementById('forgotIdentifier')?.value || '').trim();
  const btn = document.getElementById('forgotSendOtpBtn');
  if (!identifier) {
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
      body: JSON.stringify({ identifier })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setInlineFormAlert('forgotErrorBox', data.detail || 'Không tìm thấy tài khoản khớp với thông tin đã nhập.');
      return;
    }

    const emailEl = document.getElementById('forgotResolvedEmail');
    const maskedEl = document.getElementById('forgotOtpMaskedTarget');
    const otpValEl = document.getElementById('forgotDemoOtpValue');
    if (emailEl) emailEl.value = data.email || '';
    if (maskedEl) maskedEl.textContent = `Tài khoản: ${data.maskedEmail || data.email} — Nhập mã 6 số bên dưới để đặt lại mật khẩu.`;
    if (otpValEl) otpValEl.textContent = data.demoOtp || '------';

    document.getElementById('forgotDemoOtpBanner')?.classList.remove('hidden');
    document.getElementById('forgotResetForm')?.classList.remove('hidden');
    document.getElementById('forgotOtpCode')?.focus();
    showToast('Đã tạo mã xác thực OTP 6 số (hiệu lực 10 phút).', 'success');
  } catch (err) {
    setInlineFormAlert('forgotErrorBox', 'Không thể kết nối máy chủ. Vui lòng kiểm tra backend.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> <span>Gửi Lại Mã OTP</span>';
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
      body: JSON.stringify({ email, otp, newPassword })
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
      btn.innerHTML = '<i class="fa-solid fa-key"></i> <span>Xác Nhận Đặt Lại Mật Khẩu</span>';
    }
  }
}

// ================= GOOGLE IDENTITY SERVICES (OAUTH 2.0 SIGN-IN) =================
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
          shape: 'pill',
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
    <button type="button" onclick="handleGoogleFallbackClick()" class="w-full py-2.5 px-4 rounded-2xl border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs shadow-xs transition flex items-center justify-center gap-2.5">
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
  const rememberMe = document.getElementById('loginRememberMe')?.checked !== false;
  try {
    const res = await fetch(`${API_BASE}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken, rememberMe })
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
        currentActiveRole = currentUser.role;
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
  currentUser = null;
  currentActiveRole = 'guest';
  isWishlistFilterActive = false;
  wishlist = [];
  cart = [];
  appliedCoupon = null;

  // Đóng giỏ hàng và xóa dữ liệu form đặt hàng cũ khi đăng xuất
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

// Giỏ hàng được quản lý riêng biệt theo từng tài khoản trong loadUserCart() / persistCart()

// ================= QUY TẮC THANH TOÁN & MỞ KHÓA CẨM NANG =================
function isOnlinePaymentMethod(paymentMethod) {
  const pm = String(paymentMethod || 'COD').trim().toUpperCase();
  return ['CHUYENKHOAN', 'BANK_QR', 'VIETQR', 'MOMO', 'VNPAY'].includes(pm);
}

function isOrderCodPaid(order) {
  if (!order || isOnlinePaymentMethod(order.paymentMethod)) return false;
  return Boolean(order.codPaidConfirmed) || String(order.deliveryNote || '').includes('[Đã nhận tiền COD');
}

function isOrderPaymentConfirmed(order) {
  if (!order) return false;
  const st = String(order.status || '').trim();
  if (!st || st === 'Đã hủy' || st.toLowerCase().includes('hủy') || st === 'DaHuy') return false;
  const note = String(order.deliveryNote || '');
  if (isOnlinePaymentMethod(order.paymentMethod)) {
    return ['Đã xác nhận', 'Đang vận chuyển', 'Giao thành công', 'DaXacNhan', 'DangGiao', 'HoanThanh'].includes(st)
      || note.includes('[Đã thanh toán VietQR');
  }
  return isOrderCodPaid(order) || st === 'Giao thành công' || st === 'HoanThanh';
}

function isOrderGuideUnlocked(order) {
  // Bắt buộc đơn hàng đã Giao thành công VÀ khách đã bấm 'Xác nhận đã nhận hàng' mới mở khóa cẩm nang
  return isOrderConfirmedReceived(order);
}

function getOrderGuideLockReason(order) {
  if (!order) return 'not_purchased';
  const st = String(order.status || '').trim();
  if (st === 'Đã hủy' || st.toLowerCase().includes('hủy') || st === 'DaHuy') return 'cancelled';
  if (isOrderConfirmedReceived(order)) return 'unlocked';
  if (st === 'Giao thành công' || st === 'HoanThanh') return 'awaiting_confirm_received';
  if (isOnlinePaymentMethod(order.paymentMethod) && (st === 'Chờ thanh toán' || st === 'ChoThanhToan')) {
    return 'unpaid_qr';
  }
  return 'not_delivered';
}

function findUserPaidOrderForProduct(productId) {
  if (!currentUser) return null;
  return ORDERS.find(o =>
    String(o.customerId) === String(currentUser.id) &&
    isOrderGuideUnlocked(o) &&
    Array.isArray(o.items) &&
    o.items.some(i => String(i.id) === String(productId))
  ) || null;
}

function findUserLatestOrderForProduct(productId) {
  if (!currentUser) return null;
  const paid = findUserPaidOrderForProduct(productId);
  if (paid) return paid;
  return ORDERS.find(o =>
    String(o.customerId) === String(currentUser.id) &&
    Array.isArray(o.items) &&
    o.items.some(i => String(i.id) === String(productId))
  ) || null;
}

// ================= QUY TẮC XÁC NHẬN NHẬN HÀNG & ĐÁNH GIÁ SẢN PHẨM =================
function isOrderConfirmedReceived(order) {
  if (!order) return false;
  if (order.status !== 'Giao thành công') return false;
  return Boolean(order.customerConfirmedReceived) || String(order.deliveryNote || '').includes('[Khách đã xác nhận nhận hàng]');
}

function getReviewableProductsForCurrentUser() {
  if (!currentUser) return [];
  const prodIds = new Set();
  ORDERS.forEach(o => {
    if (String(o.customerId) === String(currentUser.id) && isOrderConfirmedReceived(o)) {
      (o.items || []).forEach(it => prodIds.add(String(it.id)));
    }
  });
  return PRODUCTS.filter(p => prodIds.has(String(p.id)));
}

function canCurrentUserReviewProduct(productId) {
  if (!currentUser) return false;
  return ORDERS.some(o =>
    String(o.customerId) === String(currentUser.id) &&
    isOrderConfirmedReceived(o) &&
    Array.isArray(o.items) &&
    o.items.some(it => String(it.id) === String(productId))
  );
}

function findUnconfirmedDeliveredOrderForProduct(productId) {
  if (!currentUser) return null;
  return ORDERS.find(o =>
    String(o.customerId) === String(currentUser.id) &&
    o.status === 'Giao thành công' &&
    !isOrderConfirmedReceived(o) &&
    Array.isArray(o.items) &&
    o.items.some(it => String(it.id) === String(productId))
  ) || null;
}

function hasCurrentUserReviewedProduct(productId) {
  if (!currentUser) return false;
  return REVIEWS.some(r =>
    String(r.customerId) === String(currentUser.id) &&
    String(r.productId) === String(productId)
  );
}

function getProductReviewStats(productId) {
  const list = REVIEWS.filter(r => String(r.productId) === String(productId));
  const count = list.length;
  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  if (count === 0) {
    return { avg: 0, count: 0, reviews: [], breakdown };
  }
  let sum = 0;
  list.forEach(r => {
    const star = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5)));
    breakdown[star]++;
    sum += star;
  });
  const avg = Math.round((sum / count) * 10) / 10;
  return { avg, count, reviews: list, breakdown };
}

function renderStarsHtml(ratingVal, sizeClass = 'text-xs') {
  const val = Number(ratingVal) || 0;
  let html = '';
  for (let i = 1; i <= 5; i++) {
    if (val >= i) {
      html += `<i class="fa-solid fa-star text-amber-400 ${sizeClass}"></i>`;
    } else if (val >= i - 0.5) {
      html += `<i class="fa-solid fa-star-half-stroke text-amber-400 ${sizeClass}"></i>`;
    } else {
      html += `<i class="fa-regular fa-star text-slate-300 ${sizeClass}"></i>`;
    }
  }
  return html;
}

// ================= API BACKEND CLIENT =================
const API_BASE = (window.location.origin.includes(':8000') || window.location.origin.includes(':8001')) 
  ? window.location.origin 
  : 'http://127.0.0.1:8000';
let isApiConnected = false;

function renderCategoryTabs() {
  const container = document.getElementById('categoryTabs');
  if (!container || !Array.isArray(CATEGORIES) || CATEGORIES.length === 0) return;
  container.innerHTML = CATEGORIES.map(cat => {
    const isActive = String(currentCategory) === String(cat.id);
    const cls = isActive
      ? 'cat-btn active px-4 py-2 rounded-full text-xs font-bold transition bg-brand-600 text-white shadow-sm whitespace-nowrap'
      : 'cat-btn px-4 py-2 rounded-full text-xs font-bold transition bg-white text-slate-600 hover:bg-brand-50 border border-slate-200 whitespace-nowrap';
    return `<button onclick="filterByCategory('${cat.id}')" class="${cls}" data-category="${cat.id}">${cat.name}</button>`;
  }).join('');
}

async function checkApiConnection() {
  try {
    const res = await fetch(`${API_BASE}/api/health`, { method: 'GET' });
    if (res.ok) {
      isApiConnected = true;
      const health = await res.json();
      const badge = document.getElementById('apiStatusBadge');
      const dot = document.getElementById('apiStatusDot');
      const text = document.getElementById('apiStatusText');
      if (badge) {
        badge.href = `${API_BASE}/docs`;
        if (dot) dot.className = "w-2 h-2 rounded-full bg-emerald-400 badge-pulse";
        if (text) {
          text.innerText = health.database?.connected
            ? `MySQL: ${health.database.database} (${health.database.productsCount} giống)`
            : "FastAPI: 5 Tác Nhân (/docs)";
        }
      }
      console.log("Connected to HOANONG FastAPI + MySQL Backend at", API_BASE, health.database);
      await Promise.all([
        loadAuthPublicConfig(),
        verifyAuthSessionWithServer(),
        syncActorsDataFromApi(),
        loadProductsFromApi()
      ]);
    }
  } catch (err) {
    console.log("Backend FastAPI not detected. Running in client-side demo mode.");
    renderGoogleSignInButtons();
    const text = document.getElementById('apiStatusText');
    const dot = document.getElementById('apiStatusDot');
    if (text) text.innerText = "FastAPI: Chưa chạy (start.bat)";
    if (dot) dot.className = "w-2 h-2 rounded-full bg-amber-400";
  }
}

async function syncActorsDataFromApi() {
  try {
    const [catRes, artRes, guiRes, revRes, ordRes, usrRes, invRes, cpnRes, batRes, varRes] = await Promise.all([
      fetch(`${API_BASE}/api/categories`),
      fetch(`${API_BASE}/api/guest/articles`),
      fetch(`${API_BASE}/api/guides`),
      fetch(`${API_BASE}/api/guest/reviews`),
      fetch(`${API_BASE}/api/orders`),
      fetch(`${API_BASE}/api/admin/users`),
      fetch(`${API_BASE}/api/sales/inventory`),
      fetch(`${API_BASE}/api/sales/coupons`),
      fetch(`${API_BASE}/api/guides/batches`),
      fetch(`${API_BASE}/api/guides/varieties`)
    ]);

    if (catRes.ok) {
      const cats = await catRes.json();
      if (Array.isArray(cats) && cats.length > 0) {
        CATEGORIES = cats;
        renderCategoryTabs();
      }
    }
    if (artRes.ok) ARTICLES = await artRes.json();
    if (guiRes.ok) GUIDES = await guiRes.json();
    if (revRes.ok) REVIEWS = await revRes.json();
    if (ordRes.ok) ORDERS = await ordRes.json();
    if (usrRes.ok) USERS = await usrRes.json();
    if (invRes.ok) {
      const invList = await invRes.json();
      if (Array.isArray(invList)) {
        INVENTORY = {};
        invList.forEach(item => { INVENTORY[item.productId] = item.stock; });
      }
    }
    if (cpnRes.ok) {
      const cpnList = await cpnRes.json();
      if (Array.isArray(cpnList)) {
        COUPONS = {};
        cpnList.forEach(c => { COUPONS[c.code] = c; });
      }
    }
    if (batRes.ok) {
      BATCHES = await batRes.json();
    }
    if (varRes.ok) {
      VARIETIES = await varRes.json();
    }

    renderArticles();
    renderDynamicReviews();
    renderCustomerOrders();
    populateVarietyCategorySelects();
    renderGuidePlants();
    populateBatchProductSelects();
    renderCultivationBatches();
    loadCustomerProfile();
  } catch (e) {
    console.warn("Could not sync actors data from API", e);
  }
}

async function loadProductsFromApi() {
  try {
    const res = await fetch(`${API_BASE}/api/products`);
    if (res.ok) {
      const apiProducts = await res.json();
      if (Array.isArray(apiProducts) && apiProducts.length > 0) {
        PRODUCTS = apiProducts;
        renderProducts();
        renderFlashSale();
        populateReviewProductSelect();
      }
    }
  } catch (e) {
    console.warn("Could not load from API, keeping local items", e);
  }
}

// ================= INITIALIZATION =================
window.addEventListener('DOMContentLoaded', () => {
  initAuth();
  updateCartUI();
  updateWishlistUI();
  startCountdownTimer();
  checkApiConnection();
  loadCustomerProfile();
});

// Load & Save Cart riêng cho từng tài khoản người dùng
function loadUserCart() {
  appliedCoupon = null;
  if (!currentUser) {
    cart = [];
    updateCartUI();
    return;
  }
  try {
    const userCartKey = `hoanong_cart_${currentUser.id}`;
    const saved = localStorage.getItem(userCartKey);
    cart = saved ? JSON.parse(saved) : [];
    if (!Array.isArray(cart)) cart = [];
  } catch (e) {
    cart = [];
  }
  updateCartUI();
}

function persistCart() {
  if (!currentUser) return;
  try {
    const userCartKey = `hoanong_cart_${currentUser.id}`;
    localStorage.setItem(userCartKey, JSON.stringify(cart));
  } catch (e) {}
}

// Currency Formatter
function formatVND(amount) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount).replace('₫', 'đ');
}
