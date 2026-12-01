// ============================================
// VOZZY - Módulo de Configurações (Minha Conta)
// ============================================

const Settings = (() => {
  let modalInjected = false;
  let profileEditorInjected = false;

  // ==================== MODAL PRINCIPAL ====================

  function ensureModal() {
    if (modalInjected && document.getElementById('settingsModal')) return;
    if (document.getElementById('settingsModal')) { modalInjected = true; return; }

    const el = document.createElement('div');
    el.className = 'settings-modal';
    el.id = 'settingsModal';
    el.innerHTML = `
      <div class="search-overlay" data-action="close-settings"></div>
      <div class="settings-content glass-panel">
        <div class="settings-header">
          <h2><i class="ph ph-gear"></i> Minha Conta</h2>
          <button class="settings-close" data-action="close-settings"><i class="ph ph-x"></i></button>
        </div>
        <div class="settings-body">
          <div class="settings-section">
            <h3><i class="ph ph-spotify-logo" style="color:#1DB954"></i> Spotify</h3>
            <p class="settings-desc">Vincule sua conta do Spotify para recomendações personalizadas e histórico de escuta.</p>
            <div id="spotifyStatus" class="spotify-status-area"></div>
            <div id="spotifyActions" class="spotify-actions-area"></div>
          </div>
          <div class="settings-section">
            <h3><i class="ph ph-user-circle"></i> Perfil</h3>
            <p class="settings-desc">Personalize seu perfil público.</p>
            <div id="settingsProfilePreview" class="settings-profile-preview"></div>
            <button class="settings-btn settings-btn-primary" data-action="open-profile-editor" style="margin-top: 12px;">
              <i class="ph ph-pencil-simple"></i> Editar Perfil
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    modalInjected = true;
  }

  function open() {
    ensureModal();
    const modal = document.getElementById('settingsModal');
    if (!modal) return;
    modal.classList.add('show');
    loadSpotifyStatus();
    loadProfilePreview();
  }

  function close() {
    const modal = document.getElementById('settingsModal');
    if (!modal) return;
    modal.classList.remove('show');
  }

  async function loadSpotifyStatus() {
    const statusEl = document.getElementById('spotifyStatus');
    const actionsEl = document.getElementById('spotifyActions');
    if (!statusEl || !actionsEl) return;

    const user = Auth.getUser();
    if (!user) {
      statusEl.innerHTML = '<p class="settings-muted">Faça login para gerenciar seu Spotify.</p>';
      actionsEl.innerHTML = '';
      return;
    }

    try {
      const data = await API.auth.me();
      const spotifyLinked = !!data.user.spotifyId;

      if (spotifyLinked) {
        statusEl.innerHTML = `
          <div class="spotify-connected-badge">
            <i class="ph ph-check-circle" style="color:#1DB954; font-size:20px;"></i>
            <span>Conta Spotify <strong>vinculada</strong></span>
          </div>
        `;
        actionsEl.innerHTML = `
          <button class="settings-btn settings-btn-danger" data-action="unlink-spotify">
            <i class="ph ph-link-break"></i>
            Desvincular Spotify
          </button>
        `;
      } else {
        statusEl.innerHTML = `
          <div class="spotify-disconnected-badge">
            <i class="ph ph-warning-circle" style="color:#ff9900; font-size:20px;"></i>
            <span>Conta Spotify <strong>não vinculada</strong></span>
          </div>
        `;
        actionsEl.innerHTML = `
          <button class="settings-btn settings-btn-spotify" data-action="link-spotify">
            <i class="ph ph-spotify-logo"></i>
            Vincular Spotify
          </button>
        `;
      }
    } catch {
      statusEl.innerHTML = '<p class="settings-muted">Erro ao verificar status.</p>';
      actionsEl.innerHTML = '';
    }
  }

  async function loadProfilePreview() {
    const el = document.getElementById('settingsProfilePreview');
    if (!el) return;

    const user = Auth.getUser();
    if (!user) return;

    try {
      const data = await API.auth.me();
      const u = data.user;
      const displayName = u.displayName || u.username;
      el.innerHTML = `
        <div class="settings-profile-card">
          <div class="settings-avatar">
            ${u.profileImage
              ? `<img src="${Sanitize.url(u.profileImage)}" alt="${Sanitize.attr(displayName)}">`
              : `<i class="ph ph-user-circle"></i>`
            }
          </div>
          <div class="settings-profile-info">
            <strong>${Sanitize.html(displayName)}</strong>
            <span class="settings-handle">@${Sanitize.html(u.username)}</span>
            <span>${Sanitize.html(u.email)}</span>
            ${u.bio ? `<span class="settings-bio">${Sanitize.html(u.bio)}</span>` : ''}
          </div>
        </div>
      `;
    } catch {
      el.innerHTML = '';
    }
  }

  // ==================== MODAL DE EDIÇÃO DE PERFIL ====================

  function ensureProfileEditor() {
    if (profileEditorInjected && document.getElementById('profileEditorModal')) return;
    if (document.getElementById('profileEditorModal')) { profileEditorInjected = true; return; }

    const el = document.createElement('div');
    el.className = 'settings-modal';
    el.id = 'profileEditorModal';
    el.innerHTML = `
      <div class="search-overlay" data-action="close-profile-editor"></div>
      <div class="settings-content glass-panel profile-editor-content">
        <div class="settings-header">
          <h2><i class="ph ph-pencil-simple"></i> Editar Perfil</h2>
          <button class="settings-close" data-action="close-profile-editor"><i class="ph ph-x"></i></button>
        </div>
        <div class="settings-body">
          <form id="profileEditForm" data-action="save-profile">
            <!-- Banner -->
            <div class="pe-section">
              <label class="pe-label">Banner</label>
              <div class="pe-upload-area" id="peBannerUpload" data-field="banner">
                <div class="pe-upload-preview" id="peBannerPreview">
                  <div class="pe-upload-placeholder">
                    <i class="ph ph-image"></i>
                    <span>Clique ou arraste uma imagem</span>
                    <small> JPG, PNG ou WebP · Máx. 5MB</small>
                  </div>
                </div>
                <input type="file" accept="image/*" class="pe-file-input" id="peBannerFile">
              </div>
              <button type="button" class="pe-remove-btn" id="peBannerRemove" style="display:none;" data-action="remove-banner">
                <i class="ph ph-trash"></i> Remover banner
              </button>
            </div>

            <!-- Avatar -->
            <div class="pe-section">
              <label class="pe-label">Foto de Perfil</label>
              <div class="pe-upload-area pe-upload-avatar" id="peAvatarUpload" data-field="avatar">
                <div class="pe-upload-preview pe-avatar-preview" id="peAvatarPreview">
                  <div class="pe-upload-placeholder">
                    <i class="ph ph-user-circle"></i>
                    <span>Clique ou arraste</span>
                  </div>
                </div>
                <input type="file" accept="image/*" class="pe-file-input" id="peAvatarFile">
              </div>
              <button type="button" class="pe-remove-btn" id="peAvatarRemove" style="display:none;" data-action="remove-avatar">
                <i class="ph ph-trash"></i> Remover foto
              </button>
            </div>

            <!-- Nome de Exibição -->
            <div class="pe-section">
              <label class="pe-label" for="peDisplayName">Nome de Exibição</label>
              <input type="text" id="peDisplayName" class="pe-input" placeholder="Como você quer ser chamado" maxlength="50">
              <span class="pe-hint">Máximo 50 caracteres. Este nome aparece no seu perfil.</span>
            </div>

            <!-- @username -->
            <div class="pe-section">
              <label class="pe-label" for="peUsername">@username</label>
              <div class="pe-input-group">
                <span class="pe-input-prefix">@</span>
                <input type="text" id="peUsername" class="pe-input pe-input-with-prefix" placeholder="seu_username" maxlength="20">
              </div>
              <span class="pe-hint">3-20 caracteres. Apenas letras, números e _. Este é seu identificador único.</span>
              <span class="pe-hint pe-hint-warning">⚠️ Você só pode alterar o @username uma vez por semana.</span>
            </div>

            <!-- Biografia -->
            <div class="pe-section">
              <label class="pe-label" for="peBio">Biografia</label>
              <textarea id="peBio" class="pe-input pe-textarea" rows="3" maxlength="300" placeholder="Conte um pouco sobre você..."></textarea>
              <span class="pe-hint"><span id="peBioCount">0</span>/300 caracteres</span>
            </div>

            <div class="pe-actions">
              <button type="button" class="settings-btn settings-btn-danger" data-action="close-profile-editor">Cancelar</button>
              <button type="submit" class="settings-btn settings-btn-primary" id="peSaveBtn">
                <i class="ph ph-check"></i> Salvar
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    profileEditorInjected = true;

    // Setup drag & drop + click nos uploads
    setupUpload('peBannerUpload', 'peBannerFile', 'peBannerPreview', 'peBannerRemove', 'banner');
    setupUpload('peAvatarUpload', 'peAvatarFile', 'peAvatarPreview', 'peAvatarRemove', 'avatar');

    // Bio character counter
    const bioInput = el.querySelector('#peBio');
    const bioCount = el.querySelector('#peBioCount');
    if (bioInput && bioCount) {
      bioInput.addEventListener('input', () => {
        bioCount.textContent = bioInput.value.length;
      });
    }

    // Form submit via addEventListener
    const form = el.querySelector('#profileEditForm');
    if (form) {
      form.addEventListener('submit', (e) => Settings.saveProfile(e));
    }
  }

  // Estado temporário das imagens (antes de salvar)
  let pendingBanner = null; // URL ou null
  let pendingAvatar = null; // URL ou null

  /**
   * Configura upload de imagem (drag & drop + click) para um campo.
   */
  function setupUpload(areaId, inputId, previewId, removeId, fieldType) {
    const area = document.getElementById(areaId);
    const input = document.getElementById(inputId);
    const preview = document.getElementById(previewId);
    const removeBtn = document.getElementById(removeId);
    if (!area || !input || !preview) return;

    // Click abre file picker
    area.addEventListener('click', (e) => {
      if (e.target.closest('.pe-remove-btn')) return;
      input.click();
    });

    // File selecionado
    input.addEventListener('change', () => {
      if (input.files && input.files[0]) {
        handleFileSelect(input.files[0], fieldType, preview, removeBtn);
      }
    });

    // Drag & Drop
    area.addEventListener('dragover', (e) => {
      e.preventDefault();
      area.classList.add('pe-upload-dragover');
    });

    area.addEventListener('dragleave', () => {
      area.classList.remove('pe-upload-dragover');
    });

    area.addEventListener('drop', (e) => {
      e.preventDefault();
      area.classList.remove('pe-upload-dragover');
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith('image/')) {
        handleFileSelect(file, fieldType, preview, removeBtn);
      }
    });
  }

  /**
   * Processa arquivo selecionado: faz upload e mostra preview.
   */
  async function handleFileSelect(file, fieldType, previewEl, removeBtn) {
    // Validação local
    if (file.size > 5 * 1024 * 1024) {
      alert('Arquivo muito grande. Máximo: 5MB.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      alert('Apenas imagens são aceitas.');
      return;
    }

    // Mostra loading no preview
    previewEl.innerHTML = `
      <div class="pe-upload-placeholder">
        <div class="pe-upload-spinner"></div>
        <span>Enviando...</span>
      </div>
    `;

    try {
      // Upload para o servidor
      const formData = new FormData();
      formData.append('image', file);

      const response = await fetch('/api/upload', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Erro no upload');
      }

      // Sucesso — salva URL e mostra preview
      if (fieldType === 'banner') {
        pendingBanner = data.url;
      } else {
        pendingAvatar = data.url;
      }

      previewEl.innerHTML = `<img src="${Sanitize.url(data.url)}" alt="Preview">`;
      if (removeBtn) removeBtn.style.display = 'flex';
    } catch (err) {
      alert(err.message || 'Erro ao enviar imagem.');
      // Restaura placeholder
      if (fieldType === 'banner') {
        previewEl.innerHTML = `
          <div class="pe-upload-placeholder">
            <i class="ph ph-image"></i>
            <span>Clique ou arraste uma imagem</span>
            <small> JPG, PNG ou WebP · Máx. 5MB</small>
          </div>
        `;
      } else {
        previewEl.innerHTML = `
          <div class="pe-upload-placeholder">
            <i class="ph ph-user-circle"></i>
            <span>Clique ou arraste</span>
          </div>
        `;
      }
    }
  }

  /**
   * Remove banner pendente.
   */
  function removeBanner() {
    pendingBanner = '';
    const preview = document.getElementById('peBannerPreview');
    const removeBtn = document.getElementById('peBannerRemove');
    const input = document.getElementById('peBannerFile');
    if (preview) {
      preview.innerHTML = `
        <div class="pe-upload-placeholder">
          <i class="ph ph-image"></i>
          <span>Clique ou arraste uma imagem</span>
          <small> JPG, PNG ou WebP · Máx. 5MB</small>
        </div>
      `;
    }
    if (removeBtn) removeBtn.style.display = 'none';
    if (input) input.value = '';
  }

  /**
   * Remove avatar pendente.
   */
  function removeAvatar() {
    pendingAvatar = '';
    const preview = document.getElementById('peAvatarPreview');
    const removeBtn = document.getElementById('peAvatarRemove');
    const input = document.getElementById('peAvatarFile');
    if (preview) {
      preview.innerHTML = `
        <div class="pe-upload-placeholder">
          <i class="ph ph-user-circle"></i>
          <span>Clique ou arraste</span>
        </div>
      `;
    }
    if (removeBtn) removeBtn.style.display = 'none';
    if (input) input.value = '';
  }

  // ==================== ABRIR / FECHAR / SALVAR ====================

  async function openProfileEditor() {
    close(); // fecha settings principal
    ensureProfileEditor();

    // Reset estado pendente
    pendingBanner = null;
    pendingAvatar = null;

    const modal = document.getElementById('profileEditorModal');
    if (!modal) return;

    // Preenche com dados atuais
    try {
      const data = await API.auth.me();
      const u = data.user;

      document.getElementById('peDisplayName').value = u.displayName || '';
      document.getElementById('peUsername').value = u.username || '';
      document.getElementById('peBio').value = u.bio || '';

      // Mostra imagens atuais como preview
      const bannerPreview = document.getElementById('peBannerPreview');
      const avatarPreview = document.getElementById('peAvatarPreview');
      const bannerRemove = document.getElementById('peBannerRemove');
      const avatarRemove = document.getElementById('peAvatarRemove');

      if (u.bannerImage) {
        pendingBanner = u.bannerImage;
        bannerPreview.innerHTML = `<img src="${Sanitize.url(u.bannerImage)}" alt="Banner atual">`;
        bannerRemove.style.display = 'flex';
      }
      if (u.profileImage) {
        pendingAvatar = u.profileImage;
        avatarPreview.innerHTML = `<img src="${Sanitize.url(u.profileImage)}" alt="Avatar atual">`;
        avatarRemove.style.display = 'flex';
      }

      // Atualiza contador de bio
      const bioCount = document.getElementById('peBioCount');
      if (bioCount) bioCount.textContent = (u.bio || '').length;
    } catch {
      const user = Auth.getUser();
      if (user) {
        document.getElementById('peDisplayName').value = user.displayName || '';
        document.getElementById('peUsername').value = user.username || '';
      }
    }

    modal.classList.add('show');
  }

  function closeProfileEditor() {
    const modal = document.getElementById('profileEditorModal');
    if (modal) modal.classList.remove('show');
  }

  async function saveProfile(e) {
    e.preventDefault();

    const displayName = document.getElementById('peDisplayName').value.trim();
    const username = document.getElementById('peUsername').value.trim();
    const bio = document.getElementById('peBio').value.trim();

    const saveBtn = document.getElementById('peSaveBtn');
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i class="ph ph-spinner"></i> Salvando...';

    try {
      const payload = {
        displayName: displayName || undefined,
        username: username || undefined,
        bio: bio || null,
      };

      // Só envia imagens se foram alteradas
      if (pendingBanner !== null) payload.bannerImage = pendingBanner || null;
      if (pendingAvatar !== null) payload.profileImage = pendingAvatar || null;

      const updated = await API.users.updateProfile(payload);

      // Atualiza a sessão local
      const currentUser = Auth.getUser();
      if (currentUser && updated.user) {
        Object.assign(currentUser, updated.user);
      }

      closeProfileEditor();

      if (document.body.dataset.page === 'perfil') {
        PerfilPage.init();
      }

      alert('Perfil atualizado com sucesso!');
    } catch (err) {
      alert(err.message || 'Erro ao salvar perfil.');
    } finally {
      saveBtn.disabled = false;
      saveBtn.innerHTML = '<i class="ph ph-check"></i> Salvar';
    }
  }

  // ==================== SPOTIFY ====================

  async function linkSpotify() {
    try {
      await Auth.vincularSpotify();
    } catch (err) {
      alert('Erro ao conectar com o Spotify.');
    }
  }

  async function unlinkSpotify() {
    if (!confirm('Tem certeza que deseja desvincular sua conta do Spotify?')) return;

    try {
      await API.auth.spotifyUnlink();
      alert('Spotify desvinculado com sucesso!');
      loadSpotifyStatus();
    } catch (err) {
      alert(err.message || 'Erro ao desvincular Spotify.');
    }
  }

  return {
    open, close,
    openProfileEditor, closeProfileEditor, saveProfile,
    removeBanner, removeAvatar,
    linkSpotify, unlinkSpotify,
  };
})();

window.Settings = Settings;
