// ============================================
// VOZZY - App Principal (Orquestrador)
// ============================================
// Delega a lógica de cada página para módulos específicos.
// Veja: pages/home.js, pages/avaliar.js, pages/perfil.js, pages/authPages.js
// Veja: components/reviewCard.js, components/modals.js, components/stars.js

// ==================== EVENT DELEGATION ====================
// Remove a necessidade de onclick inline nos HTMLs.
// Elementos usam data-action="nomeDaFuncao" data-args="arg1,arg2"
// O listener global interpreta e despacha.

const EventDelegate = (() => {
  const handlers = {};

  function register(name, fn) {
    handlers[name] = fn;
  }

  function init() {
    // Event delegation para formulários (submit)
    document.addEventListener('submit', (e) => {
      const form = e.target.closest('[data-action]');
      if (!form) return;
      e.preventDefault();
      const action = form.dataset.action;
      if (action && handlers[action]) {
        handlers[action](e, form);
      }
    });

    // Event delegation para cliques
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;

      const action = el.dataset.action;
      if (!action || !handlers[action]) return;

      // data-args pode ser JSON array ou string simples
      let args = [];
      if (el.dataset.args) {
        try {
          args = JSON.parse(el.dataset.args);
        } catch {
          args = [el.dataset.args];
        }
      }

      // Passa o elemento como último argumento
      handlers[action](...args, el, e);
    });
  }

  return { register, init };
})();

// Registra todas as ações globais
EventDelegate.register('toggle-user-menu', () => Auth.toggleUserMenu());
EventDelegate.register('toggle-review-menu', (reviewId) => App.toggleReviewMenu(reviewId));
EventDelegate.register('confirm-delete-review', (reviewId) => App.confirmDeleteReview(reviewId));
EventDelegate.register('toggle-like', (reviewId, btn) => App.toggleLike(reviewId, btn));
EventDelegate.register('toggle-comments', (reviewId) => App.toggleComments(reviewId));
EventDelegate.register('submit-comment', (reviewId) => App.submitComment(reviewId));
EventDelegate.register('submit-reply', (reviewId, parentId) => App.submitReply(reviewId, parentId));
EventDelegate.register('delete-comment', (reviewId, commentId) => App.deleteComment(reviewId, commentId));
EventDelegate.register('toggle-reply-input', (reviewId, parentId) => App.toggleReplyInput(reviewId, parentId));
EventDelegate.register('open-edit-modal', (reviewId, rating, comment) => Modals.openEdit(reviewId, rating, comment));
EventDelegate.register('close-edit-modal', () => Modals.closeEdit());
EventDelegate.register('save-edit', (reviewId) => Modals.saveEdit(reviewId));
EventDelegate.register('close-confirm', () => Modals.closeConfirm());
EventDelegate.register('open-settings', () => Settings.open());
EventDelegate.register('open-profile-editor', () => Settings.openProfileEditor());
EventDelegate.register('close-profile-editor', () => Settings.closeProfileEditor());
EventDelegate.register('close-settings', () => Settings.close());
EventDelegate.register('save-profile', (e, form) => Settings.saveProfile(e));
EventDelegate.register('remove-banner', () => Settings.removeBanner());
EventDelegate.register('remove-avatar', () => Settings.removeAvatar());
EventDelegate.register('link-spotify', () => Settings.linkSpotify());
EventDelegate.register('unlink-spotify', () => Settings.unlinkSpotify());
EventDelegate.register('auth-logout', () => Auth.logout());
EventDelegate.register('notifications-toggle', (e) => { e.stopPropagation(); Notifications.toggle(); });
EventDelegate.register('mark-all-read', (e) => {
  e.stopPropagation();
  API.notifications.markAllRead().then(() => {
    Notifications.checkUnread();
    // Recarrega a lista se estiver aberta
    const list = document.getElementById('notificationList');
    if (list) {
      const dropdown = document.getElementById('notificationDropdown');
      if (dropdown && dropdown.classList.contains('open')) {
        Notifications.loadNotifications && Notifications.loadNotifications();
      }
    }
  });
});
EventDelegate.register('close-search', () => Search.close());
EventDelegate.register('close-follow-modal', () => {
  const modal = document.getElementById('followModal');
  if (modal) modal.remove();
});
EventDelegate.register('open-followers', (username) => PerfilPage.openFollowers(username));
EventDelegate.register('open-following', (username) => PerfilPage.openFollowing(username));
EventDelegate.register('toggle-follow', (userId, el) => PerfilPage.toggleFollow(userId, el));
EventDelegate.register('mark-and-go', (notificationId, link, el, e) => Notifications.markAndGo(e, notificationId, link));

// ==================== INIT ====================

async function initApp() {
  // Delegação de eventos global (substitui onclick inline)
  EventDelegate.init();

  await Auth.checkSession();

  // Inicia notificações depois que o dropdown do perfil já existe
  if (Auth.isLoggedIn()) {
    Notifications.init();
  }

  const page = document.body.dataset.page;

  switch (page) {
    case 'home':
      Auth.handleSpotifyCallback();
      try { Carousel.init(); } catch (e) { console.error('Carousel init error:', e); }
      try { Search.init(); } catch (e) { console.error('Search init error:', e); }
      HomePage.loadFeed();
      break;

    case 'avaliar':
      try { Search.init(); } catch (e) { console.error('Search init error:', e); }
      AvaliarPage.init();
      break;

    case 'cadastro':
      CadastroPage.init();
      break;

    case 'login':
      LoginPage.init();
      break;

    case 'perfil':
      Search.init();
      PerfilPage.init();
      break;

    default:
      Search.init();
      break;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

// ==================== GLOBAL ACTIONS ====================
// Funções chamadas via onclick nos review cards.
// Delegam para os módulos apropriados.

const App = (() => {
  // Fecha menus de review ao clicar fora
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.review-menu')) {
      document.querySelectorAll('.review-menu-dropdown.show').forEach((m) => {
        m.classList.remove('show');
      });
    }
  });

  function toggleReviewMenu(reviewId) {
    const menu = document.getElementById(`reviewMenu-${reviewId}`);
    if (!menu) return;

    document.querySelectorAll('.review-menu-dropdown.show').forEach((m) => {
      if (m.id !== `reviewMenu-${reviewId}`) m.classList.remove('show');
    });

    menu.classList.toggle('show');
  }

  function confirmDeleteReview(reviewId) {
    const menu = document.getElementById(`reviewMenu-${reviewId}`);
    if (menu) menu.classList.remove('show');

    Modals.confirm(
      'Excluir avaliação',
      'Tem certeza que deseja excluir esta avaliação? Esta ação não pode ser desfeita.',
      async () => {
        try {
          await API.reviews.delete(reviewId);
          const card = document.querySelector(`[data-review-id="${reviewId}"]`);
          if (card) {
            card.style.transition = 'opacity 0.3s, transform 0.3s';
            card.style.opacity = '0';
            card.style.transform = 'translateX(-20px)';
            setTimeout(() => card.remove(), 300);
          }
        } catch (err) {
          alert(err.message || 'Erro ao excluir avaliação.');
        }
      }
    );
  }

  async function toggleLike(reviewId, btn) {
    if (!Auth.isLoggedIn()) {
      window.location.href = '/cadastro.html';
      return;
    }

    try {
      const data = await API.social.toggleLike(reviewId);
      const icon = btn.querySelector('i');
      const count = btn.querySelector('span');

      btn.classList.toggle('liked', data.isLiked);
      icon.className = data.isLiked ? 'ph-fill ph-heart' : 'ph ph-heart';
      count.textContent = data.likeCount;
    } catch (err) {
      console.error('Erro ao curtir:', err);
    }
  }

  function renderComment(c, reviewId, depth) {
    const s = Sanitize;
    const user = Auth.getUser();
    const isOwn = user && c.user.id === user.id;
    const profileImg = s.url(c.user.profileImage);
    const maxDepth = 3;

    let html = `
      <div class="comment-item ${depth > 0 ? 'comment-reply' : ''}" data-comment-id="${s.attr(c.id)}">
        <div class="comment-header">
          <a href="/perfil.html?u=${s.attr(c.user.username)}" class="comment-user-link">
            ${profileImg
              ? `<img src="${profileImg}" alt="" class="comment-avatar">`
              : `<i class="ph ph-user-circle comment-avatar-icon"></i>`
            }
            <span class="comment-user">${s.html(c.user.displayName || c.user.username)}</span>
          </a>
          <span class="comment-time">${s.html(getTimeAgo(c.createdAt))}</span>
        </div>
        <p class="comment-text">${s.html(c.content)}</p>
        <div class="comment-actions">
          ${Auth.isLoggedIn() && depth < maxDepth ? `
            <button class="comment-action-btn" data-action="toggle-reply-input" data-args='${JSON.stringify([reviewId, c.id])}'>
              <i class="ph ph-arrow-bend-up-left"></i> Responder
            </button>
          ` : ''}
          ${isOwn ? `
            <button class="comment-action-btn comment-delete-btn" data-action="delete-comment" data-args='${JSON.stringify([reviewId, c.id])}'>
              <i class="ph ph-trash"></i>
            </button>
          ` : ''}
        </div>
        <div class="reply-input-area" id="replyInput-${s.attr(c.id)}"></div>
      </div>
    `;

    // Renderiza replies aninhadas
    if (c.replies && c.replies.length > 0) {
      html += `<div class="comment-replies">`;
      html += c.replies.map(r => renderComment(r, reviewId, depth + 1)).join('');
      html += `</div>`;
    }

    return html;
  }

  async function toggleComments(reviewId) {
    const section = document.getElementById(`comments-${reviewId}`);
    if (!section) return;

    if (section.style.display !== 'none') {
      section.style.display = 'none';
      return;
    }

    section.style.display = 'block';
    section.innerHTML = '<p class="comment-loading">Carregando...</p>';

    try {
      const data = await API.social.getComments(reviewId);
      const comments = data.comments || [];

      let html = comments.map(c => renderComment(c, reviewId, 0)).join('');

      if (Auth.isLoggedIn()) {
        html += `
          <div class="comment-form">
            <input type="text" placeholder="Escreva um comentário..." id="commentInput-${Sanitize.attr(reviewId)}" maxlength="500">
            <button data-action="submit-comment" data-args='${JSON.stringify([reviewId])}'>
              <i class="ph ph-paper-plane-tilt"></i>
            </button>
          </div>
        `;
      }

      section.innerHTML = html;

      // Adiciona keydown listener para submit no Enter
      const commentInput = section.querySelector(`#commentInput-${Sanitize.attr(reviewId)}`);
      if (commentInput) {
        commentInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') App.submitComment('${Sanitize.jsStr(reviewId)}');
        });
      }
    } catch (err) {
      section.innerHTML = '<p class="comment-loading">Erro ao carregar comentários.</p>';
    }
  }

  function toggleReplyInput(reviewId, parentId) {
    const area = document.getElementById(`replyInput-${parentId}`);
    if (!area) return;

    // Se já está aberto, fecha
    if (area.innerHTML.trim()) {
      area.innerHTML = '';
      return;
    }

    area.innerHTML = `
      <div class="comment-form comment-form-reply">
        <input type="text" placeholder="Responder..." id="replyInputField-${parentId}" maxlength="500">
        <button data-action="submit-reply" data-args='${JSON.stringify([Sanitize.jsStr(reviewId), Sanitize.jsStr(parentId)])}'>
          <i class="ph ph-paper-plane-tilt"></i>
        </button>
      </div>
    `;

    // Adiciona keydown listener para submit no Enter
    const replyInput = area.querySelector('input');
    if (replyInput) {
      replyInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') App.submitReply('${Sanitize.jsStr(reviewId)}', '${Sanitize.jsStr(parentId)}');
      });
      replyInput.focus();
    }
  }

  async function submitComment(reviewId) {
    const input = document.getElementById(`commentInput-${reviewId}`);
    const content = input?.value.trim();

    if (!content) return;

    try {
      await API.social.addComment(reviewId, content);
      input.value = '';
      const section = document.getElementById(`comments-${reviewId}`);
      if (section) section.style.display = 'none';
      toggleComments(reviewId);
    } catch (err) {
      alert(err.message || 'Erro ao comentar.');
    }
  }

  async function submitReply(reviewId, parentId) {
    const input = document.getElementById(`replyInputField-${parentId}`);
    const content = input?.value.trim();

    if (!content) return;

    try {
      await API.social.addComment(reviewId, content, parentId);
      const section = document.getElementById(`comments-${reviewId}`);
      if (section) section.style.display = 'none';
      toggleComments(reviewId);
    } catch (err) {
      alert(err.message || 'Erro ao responder.');
    }
  }

  async function deleteComment(reviewId, commentId) {
    if (!confirm('Excluir este comentário?')) return;

    try {
      await API.social.deleteComment(commentId);
      const section = document.getElementById(`comments-${reviewId}`);
      if (section) section.style.display = 'none';
      toggleComments(reviewId);
    } catch (err) {
      alert(err.message || 'Erro ao deletar comentário.');
    }
  }

  return { toggleReviewMenu, confirmDeleteReview, toggleLike, toggleComments, submitComment, submitReply, deleteComment, toggleReplyInput };
})();

window.App = App;

// ==================== NOTIFICAÇÕES ====================

const Notifications = (() => {
  let pollInterval = null;
  let currentPollMs = 30000; // 30s padrão
  const BASE_POLL_MS = 30000;
  const MAX_POLL_MS = 120000; // 2min máximo com backoff

  function init() {
    const dropdown = document.getElementById('notificationDropdown');
    const markAllBtn = document.getElementById('markAllReadBtn');

    if (!dropdown) return;

    // Fecha ao clicar fora do dropdown
    document.addEventListener('click', (e) => {
      if (!dropdown.contains(e.target) && !e.target.closest('[onclick*="Notifications.toggle"]')) {
        dropdown.classList.remove('open');
      }
    });

    // Marcar todas como lidas
    if (markAllBtn) {
      markAllBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await API.notifications.markAllRead();
        updateBadge(0);
        loadNotifications();
      });
    }

    // Polling com backoff adaptativo
    if (Auth.isLoggedIn()) {
      checkUnread();
      schedulePoll();
    }
  }

  function schedulePoll() {
    if (pollInterval) clearInterval(pollInterval);
    pollInterval = setInterval(checkUnread, currentPollMs);
  }

  function toggle() {
    const dropdown = document.getElementById('notificationDropdown');
    if (!dropdown) return;

    const isOpen = dropdown.classList.toggle('open');
    if (isOpen) {
      // Posiciona ao lado direito da navbar
      dropdown.style.top = '65px';
      dropdown.style.right = '40px';
      dropdown.style.left = 'auto';
      loadNotifications();
      // Marca todas como lidas depois de 1.5s (tempo de ler)
      setTimeout(async () => {
        await API.notifications.markAllRead();
        updateBadge(0);
      }, 1500);
    }
  }

  async function checkUnread() {
    if (!Auth.isLoggedIn()) return;
    try {
      const data = await API.notifications.getUnreadCount();
      updateBadge(data.unreadCount || 0);
      // Sucesso — reseta backoff
      if (currentPollMs !== BASE_POLL_MS) {
        currentPollMs = BASE_POLL_MS;
        schedulePoll();
      }
    } catch {
      // Erro — aumenta intervalo (backoff)
      if (currentPollMs < MAX_POLL_MS) {
        currentPollMs = Math.min(currentPollMs * 2, MAX_POLL_MS);
        schedulePoll();
      }
    }
  }

  function updateBadge(count) {
    // Badge no dropdown de notificações
    const badge = document.getElementById('notificationBadge');
    if (badge) {
      if (count > 0) {
        badge.textContent = count > 99 ? '99+' : count;
        badge.style.display = 'flex';
      } else {
        badge.style.display = 'none';
      }
    }
    // Badge no avatar do perfil (navbar)
    const userBadge = document.getElementById('userNotificationBadge');
    if (userBadge) {
      if (count > 0) {
        userBadge.style.display = 'flex';
      } else {
        userBadge.style.display = 'none';
      }
    }
  }

  async function loadNotifications() {
    const list = document.getElementById('notificationList');
    if (!list) return;

    try {
      const data = await API.notifications.getAll();
      const notifications = data.notifications || [];

      if (notifications.length === 0) {
        list.innerHTML = '<p class="notification-empty">Nenhuma notificação ainda.</p>';
        return;
      }

      const s = Sanitize;
      list.innerHTML = notifications.map(n => {
        const icon = getNotificationIcon(n.type);
        const timeAgo = getTimeAgo(n.createdAt);
        const reviewId = n.reviewId || '';
        let link = '#';
        if (n.type === 'follow' && n.fromUser) {
          link = `/perfil.html?u=${s.attr(n.fromUser.username)}`;
        } else if ((n.type === 'like' || n.type === 'comment') && reviewId) {
          link = `/index.html#review-${reviewId}`;
        } else if (n.fromUser) {
          link = `/perfil.html?u=${s.attr(n.fromUser.username)}`;
        }

        return `
          <a href="${link}" class="notification-item ${n.read ? '' : 'unread'}" data-action="mark-and-go" data-args='${JSON.stringify([n.id, link])}'>
            <div class="notification-icon">${icon}</div>
            <div class="notification-content">
              <p class="notification-text">${s.html(n.content || '')}</p>
              ${n.review ? `<p class="notification-review-info">🎵 ${s.html(n.review.trackTitle)} — ${s.html(n.review.trackArtist)}</p>` : ''}
              <span class="notification-time">${s.html(timeAgo)}</span>
            </div>
          </a>
        `;
      }).join('');
    } catch {
      list.innerHTML = '<p class="notification-empty">Erro ao carregar.</p>';
    }
  }

  function getNotificationIcon(type) {
    switch (type) {
      case 'follow': return '<i class="ph ph-user-plus"></i>';
      case 'like': return '<i class="ph-fill ph-heart"></i>';
      case 'comment': return '<i class="ph ph-chat-circle"></i>';
      default: return '<i class="ph ph-bell"></i>';
    }
  }

  async function markAndGo(event, notificationId, link) {
    event.preventDefault();
    try {
      await fetch(`/api/notifications/${notificationId}/read`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      checkUnread();
    } catch { /* continue anyway */ }

    // Se já estamos na página de destino, só rola até o elemento
    const hashIndex = link.indexOf('#');
    if (hashIndex !== -1 && window.location.pathname === link.substring(0, hashIndex)) {
      const id = link.substring(hashIndex + 1);
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('notification-highlight');
        setTimeout(() => el.classList.remove('notification-highlight'), 2000);
        return;
      }
    }
    window.location.href = link;
  }

  function destroy() {
    if (pollInterval) clearInterval(pollInterval);
  }

  return { init, checkUnread, destroy, toggle, markAndGo };
})();



// ==================== UTILS ====================

function getTimeAgo(dateString) {
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `${diffMin}min`;
  if (diffHour < 24) return `${diffHour}h`;
  if (diffDay < 7) return `${diffDay}d`;
  return date.toLocaleDateString('pt-BR');
}
