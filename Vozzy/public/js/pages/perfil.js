// ============================================
// VOZZY - Página: Perfil de Usuário
// ============================================

const PerfilPage = (() => {
  async function init() {
    const s = Sanitize;
    const params = new URLSearchParams(window.location.search);
    const username = params.get('u');

    if (!username) {
      window.location.href = '/index.html';
      return;
    }

    const profileContent = document.getElementById('profileContent');
    if (!profileContent) return;

    try {
      const data = await API.users.getProfile(username);
      const user = data.user;
      const bannerUrl = s.url(user.bannerImage);
      const avatarUrl = s.url(user.profileImage);
      const displayName = user.displayName || user.username;

      profileContent.innerHTML = `
        <div class="profile-header-section">
          <div class="profile-banner" ${bannerUrl ? `style="background-image: url('${bannerUrl}')"` : ''}></div>
          <div class="profile-info-section">
            <div class="profile-avatar-large">
              ${avatarUrl
                ? `<img src="${avatarUrl}" alt="${s.attr(displayName)}">`
                : `<i class="ph ph-user-circle"></i>`
              }
            </div>
            <h2 class="profile-display-name">${s.html(displayName)}</h2>
            <span class="profile-handle">@${s.html(user.username)}</span>
            ${user.bio ? `<p class="profile-bio">${s.html(user.bio)}</p>` : ''}
            <div class="profile-stats">
              <span><strong>${user._count.reviews}</strong> avaliações</span>
              <button class="profile-stat-btn" data-action="open-followers" data-args='${JSON.stringify([user.username])}'>
                <strong>${user._count.followers}</strong> seguidores
              </button>
              <button class="profile-stat-btn" data-action="open-following" data-args='${JSON.stringify([user.username])}'>
                <strong>${user._count.following}</strong> seguindo
              </button>
            </div>
            ${user.isOwnProfile && Auth.isLoggedIn()
              ? `<button class="profile-edit-btn" data-action="open-profile-editor">
                  <i class="ph ph-pencil-simple"></i> Editar Perfil
                </button>`
              : ''
            }
            ${!user.isOwnProfile && Auth.isLoggedIn()
              ? `<button class="follow-btn ${user.isFollowing ? 'following' : ''}" data-action="toggle-follow" data-args='${JSON.stringify([user.id])}'>
                  ${user.isFollowing ? 'Seguindo' : 'Seguir'}
                </button>`
              : ''
            }
          </div>
        </div>
        <div class="profile-reviews" id="profileReviews"></div>
      `;

      loadReviews(user.id);
    } catch (err) {
      profileContent.innerHTML = `
        <div class="profile-error">
          <i class="ph ph-user-circle" style="font-size: 48px; color: rgba(0,255,102,0.3);"></i>
          <p>Usuário não encontrado.</p>
          <a href="/index.html" class="submit-btn" style="display: inline-block; margin-top: 16px;">Voltar ao Início</a>
        </div>
      `;
    }
  }

  async function loadReviews(userId) {
    const container = document.getElementById('profileReviews');
    if (!container) return;

    try {
      const data = await API.reviews.getAll({ userId, limit: 20 });
      const reviews = data.reviews || [];

      if (reviews.length === 0) {
        container.innerHTML = '<p style="color: rgba(255,255,255,0.5); text-align: center; padding: 40px;">Nenhuma avaliação ainda.</p>';
        return;
      }

      container.innerHTML = reviews.map(ReviewCard.render).join('');
    } catch (err) {
      container.innerHTML = '<p style="color: rgba(255,255,255,0.5); text-align: center;">Erro ao carregar avaliações.</p>';
    }
  }

  async function toggleFollow(userId, btn) {
    if (!Auth.isLoggedIn()) {
      window.location.href = '/cadastro.html';
      return;
    }

    try {
      const data = await API.social.toggleFollow(userId);
      btn.classList.toggle('following', data.following);
      btn.textContent = data.following ? 'Seguindo' : 'Seguir';

      const statsEl = btn.closest('.profile-info-section')?.querySelector('.profile-stats');
      if (statsEl) {
        const followerSpan = statsEl.querySelector('span:nth-child(2) strong');
        if (followerSpan) followerSpan.textContent = data.followerCount;
      }
    } catch (err) {
      console.error('Erro ao seguir:', err);
    }
  }

  function openFollowModal(title, users) {
    const s = Sanitize;
    let existing = document.getElementById('followModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'followModal';
    modal.className = 'follow-modal-overlay';
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    let listHtml = '';
    if (users.length === 0) {
      listHtml = '<p class="follow-modal-empty">Nenhum usuário.</p>';
    } else {
      listHtml = users.map(u => {
        const avatar = s.url(u.profileImage);
        return `
          <a href="/perfil.html?u=${s.attr(u.username)}" class="follow-modal-item">
            ${avatar
              ? `<img src="${avatar}" alt="" class="follow-modal-avatar">`
              : `<i class="ph ph-user-circle follow-modal-avatar-icon"></i>`
            }
            <div class="follow-modal-info">
              <span class="follow-modal-name">${s.html(u.displayName || u.username)}</span>
              <span class="follow-modal-handle">@${s.html(u.username)}</span>
            </div>
          </a>
        `;
      }).join('');
    }

    modal.innerHTML = `
      <div class="follow-modal glass-panel">
        <div class="follow-modal-header">
          <h3>${s.html(title)}</h3>
          <button class="follow-modal-close" data-action="close-follow-modal">
            <i class="ph ph-x"></i>
          </button>
        </div>
        <div class="follow-modal-list">
          ${listHtml}
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  }

  async function openFollowers(username) {
    try {
      const data = await API.social.getFollowers(username);
      openFollowModal('Seguidores', data.followers || []);
    } catch (err) {
      console.error('Erro ao carregar seguidores:', err);
    }
  }

  async function openFollowing(username) {
    try {
      const data = await API.social.getFollowing(username);
      openFollowModal('Seguindo', data.following || []);
    } catch (err) {
      console.error('Erro ao carregar seguindo:', err);
    }
  }

  return { init, toggleFollow, openFollowers, openFollowing };
})();

window.PerfilPage = PerfilPage;
