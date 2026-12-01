// ============================================
// VOZZY - Módulo de Autenticação (Front-end)
// ============================================
// Gerencia sessão do usuário e vínculo com Spotify.

const Auth = (() => {
  let currentUser = null;

  // ==================== SESSÃO ====================

  /**
   * Verifica se há sessão ativa (chama /api/auth/me).
   * Protegido contra erros transitórios: só limpa sessão em 401 real.
   */
  async function checkSession() {
    try {
      const data = await API.auth.me();
      currentUser = data.user;
      updateUI();
      return currentUser;
    } catch (err) {
      // Só limpa sessão se for 401 (não autenticado)
      // Erros 429, 500, ou de rede NÃO devem deslogar o usuário
      if (err.status === 401) {
        currentUser = null;
        updateUI();
      }
      // Para outros erros, mantém o estado anterior (não desloga)
      return currentUser;
    }
  }

  /**
   * Retorna o usuário logado (ou null).
   */
  function getUser() {
    return currentUser;
  }

  /**
   * Retorna true se o usuário está autenticado.
   */
  function isLoggedIn() {
    return !!currentUser;
  }

  // ==================== LOGIN / CADASTRO ====================

  async function login(email, password) {
    const data = await API.auth.login(email, password);
    currentUser = data.user;
    updateUI();
    return data;
  }

  async function register(username, email, password) {
    const data = await API.auth.register(username, email, password);
    currentUser = data.user;
    updateUI();
    return data;
  }

  async function logout() {
    await API.auth.logout();
    currentUser = null;
    updateUI();
    window.location.href = '/index.html';
  }

  // ==================== SPOTIFY OAUTH ====================

  /**
   * Inicia o fluxo OAuth do Spotify com PKCE.
   */
  async function vincularSpotify() {
    const codeVerifier = generateRandomString(64);
    const hashed = await sha256(codeVerifier);
    const codeChallenge = base64encode(hashed);

    // Salva o codeVerifier no localStorage (para troca posterior)
    localStorage.setItem('spotify_cv', codeVerifier);

    try {
      const data = await API.auth.spotifyAuth(codeVerifier, codeChallenge);
      window.location.href = data.authUrl;
    } catch (err) {
      console.error('Erro ao iniciar OAuth do Spotify:', err);
      alert('Erro ao conectar com o Spotify. Tente novamente.');
    }
  }

  /**
   * Processa o callback do Spotify (se houver status na URL).
   * O backend já vinculou a conta se o usuário estava logado.
   */
  function handleSpotifyCallback() {
    const params = new URLSearchParams(window.location.search);
    const spotifyStatus = params.get('spotify');

    if (spotifyStatus === 'linked') {
      // Vinculado com sucesso — limpa URL e atualiza sessão
      window.history.replaceState({}, document.title, window.location.pathname);
      checkSession();
      return true;
    }

    localStorage.removeItem('spotify_cv');
    return false;
  }

  // ==================== UI ====================

  /**
   * Atualiza a interface baseado no estado de autenticação.
   */
  function updateUI() {
    const userLinkEl = document.getElementById('userLinkArea');
    if (!userLinkEl) return;

    if (currentUser) {
      const displayName = currentUser.displayName || currentUser.username;
      userLinkEl.innerHTML = `
        <div class="user-menu" data-action="toggle-user-menu">
          <div class="user-avatar-wrapper">
            ${currentUser.profileImage
              ? `<img src="${currentUser.profileImage}" alt="${Sanitize.attr(displayName)}" class="user-avatar">`
              : `<i class="ph ph-user-circle icon-btn"></i>`
            }
            <span class="user-notification-badge" id="userNotificationBadge" style="display:none;"></span>
          </div>
          <span class="user-name-label">${Sanitize.html(displayName)}</span>
        </div>
        <div class="user-dropdown" id="userDropdown">
          <a href="/perfil.html?u=${currentUser.username}" class="dropdown-item">
            <i class="ph ph-user"></i> Meu Perfil
          </a>
          <div class="dropdown-divider"></div>
          <button class="dropdown-item" data-action="notifications-toggle">
            <i class="ph ph-bell"></i> Notificações
            <span class="notification-badge-inline" id="notificationBadge" style="display:none;"></span>
          </button>
          <div class="dropdown-divider"></div>
          <button data-action="open-settings" class="dropdown-item">
            <i class="ph ph-gear"></i> Configurações
          </button>
          <div class="dropdown-divider"></div>
          <button data-action="auth-logout" class="dropdown-item dropdown-danger">
            <i class="ph ph-sign-out"></i> Sair
          </button>
        </div>
      `;
    } else {
      userLinkEl.innerHTML = `
        <a href="/cadastro.html" class="nav-item">
          <i class="ph ph-user-circle icon-btn"></i>
        </a>
      `;
    }
  }

  function toggleUserMenu() {
    const dropdown = document.getElementById('userDropdown');
    if (dropdown) {
      dropdown.classList.toggle('show');
    }
  }

  // ==================== UTILS ====================

  function generateRandomString(length) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const values = crypto.getRandomValues(new Uint8Array(length));
    return values.reduce((acc, x) => acc + chars[x % chars.length], '');
  }

  async function sha256(plain) {
    const encoder = new TextEncoder();
    const data = encoder.encode(plain);
    return window.crypto.subtle.digest('SHA-256', data);
  }

  function base64encode(input) {
    return btoa(String.fromCharCode.apply(null, new Uint8Array(input)))
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  }

  return {
    checkSession,
    getUser,
    isLoggedIn,
    login,
    register,
    logout,
    vincularSpotify,
    handleSpotifyCallback,
    toggleUserMenu,
  };
})();

// Torna disponível globalmente
window.Auth = Auth;
