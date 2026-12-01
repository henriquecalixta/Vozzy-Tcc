// ============================================
// VOZZY - Módulo de Busca (Spotify + Usuários)
// ============================================

const Search = (() => {
  let modal = null;
  let input = null;
  let resultsContainer = null;
  let debounceTimer = null;
  let isOpen = false;

  function init() {
    createModal();
    const searchBtns = document.querySelectorAll('.search-btn');
    searchBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        open();
      });
    });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        toggle();
      }
      if (e.key === 'Escape' && isOpen) close();
    });
  }

  function createModal() {
    modal = document.createElement('div');
    modal.className = 'search-modal';
    modal.id = 'searchModal';
    modal.innerHTML = `
      <div class="search-overlay" data-action="close-search"></div>
      <div class="search-content glass-panel">
        <div class="search-header">
          <div class="search-input-wrap">
            <i class="ph ph-magnifying-glass"></i>
            <input type="text" id="searchInput" placeholder="Buscar músicas ou usuários..." autocomplete="off" spellcheck="false">
            <kbd class="search-kbd">ESC</kbd>
          </div>
        </div>
        <div class="search-tabs">
          <button class="search-tab active" data-tab="all">Tudo</button>
          <button class="search-tab" data-tab="tracks">Músicas</button>
          <button class="search-tab" data-tab="users">Usuários</button>
        </div>
        <div class="search-results" id="searchResults">
          <div class="search-empty">
            <i class="ph ph-headphones"></i>
            <p>Digite o nome de uma música, artista ou usuário</p>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    input = modal.querySelector('#searchInput');
    resultsContainer = modal.querySelector('#searchResults');

    input.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      const query = input.value.trim();
      if (query.length < 2) {
        showEmpty('Digite pelo menos 2 caracteres');
        return;
      }
      debounceTimer = setTimeout(() => search(query), 350);
    });

    // Tab switching
    modal.querySelectorAll('.search-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        modal.querySelectorAll('.search-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        const query = input.value.trim();
        if (query.length >= 2) search(query);
      });
    });
  }

  function getActiveTab() {
    const active = modal.querySelector('.search-tab.active');
    return active ? active.dataset.tab : 'all';
  }

  async function search(query) {
    showLoading();
    const tab = getActiveTab();

    try {
      let trackError = false;
      const promises = [];
      if (tab === 'all' || tab === 'tracks') {
        promises.push(
          API.spotify.search(query, 8)
            .then((d) => ({ type: 'tracks', data: d.tracks || [] }))
            .catch(() => { trackError = true; return { type: 'tracks', data: [] }; })
        );
      } else {
        promises.push(Promise.resolve({ type: 'tracks', data: [] }));
      }
      if (tab === 'all' || tab === 'users') {
        promises.push(
          API.users.search(query)
            .then((d) => ({ type: 'users', data: d.users || [] }))
            .catch(() => ({ type: 'users', data: [] }))
        );
      } else {
        promises.push(Promise.resolve({ type: 'users', data: [] }));
      }

      const [tracksResult, usersResult] = await Promise.all(promises);
      const tracks = tracksResult.data;
      const users = usersResult.data;

      if (tracks.length === 0 && users.length === 0) {
        if (trackError && (tab === 'all' || tab === 'tracks')) {
          showUnavailable(query);
        } else {
          showEmpty('Nenhum resultado para "' + Sanitize.html(query) + '"');
        }
        return;
      }

      renderResults(tracks, users, trackError);
    } catch (err) {
      console.error('Erro na busca:', err);
      showEmpty('Erro ao buscar. Tente novamente.');
    }
  }

  function renderResults(tracks, users, trackError = false) {
    const s = Sanitize;
    let html = '';

    if (users.length > 0) {
      html += '<div class="search-section-title"><i class="ph ph-users"></i> Usuários</div>';
      html += users
        .map(
          (u) => {
            const avatarUrl = s.url(u.profileImage);
            return `
        <a href="/perfil.html?u=${s.attr(u.username)}" class="search-result-item search-result-user" data-action="close-search">
          <div class="search-result-cover search-result-avatar">
            ${avatarUrl
              ? `<img src="${avatarUrl}" alt="${s.attr(u.username)}">`
              : `<i class="ph ph-user-circle"></i>`
            }
          </div>
          <div class="search-result-info">
            <span class="search-result-title">${s.html(u.displayName || u.username)}</span>
            <span class="search-result-artist">@${s.html(u.username)} · ${u._count.reviews} avaliações</span>
          </div>
        </a>
      `;
          }
        )
        .join('');
    }

    if (tracks.length > 0) {
      html += '<div class="search-section-title"><i class="ph ph-music-notes"></i> Músicas</div>';
      html += tracks
        .map(
          (track) => {
            const coverUrl = s.url(track.cover);
            return `
        <a href="/avaliar.html?id=${s.attr(track.spotifyId)}&title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}&cover=${encodeURIComponent(track.cover || '')}&album=${encodeURIComponent(track.album || '')}"
           class="search-result-item" data-action="close-search">
          <div class="search-result-cover">
            ${coverUrl
              ? `<img src="${coverUrl}" alt="${s.attr(track.title)}" loading="lazy">`
              : '<i class="ph ph-music-notes"></i>'
            }
          </div>
          <div class="search-result-info">
            <span class="search-result-title">${s.html(track.title)}</span>
            <span class="search-result-artist">${s.html(track.artist)}</span>
          </div>
          <span class="search-result-album">${s.html(track.album || '')}</span>
        </a>
      `;
          }
        )
        .join('');
    }

    if (trackError && tracks.length === 0 && users.length > 0) {
      html += `
        <div class="search-notice">
          <i class="ph ph-info" style="color: var(--primary-green);"></i>
          <span>Busca de músicas indisponível temporariamente</span>
        </div>
      `;
    }

    resultsContainer.innerHTML = html;
  }

  function showLoading() {
    resultsContainer.innerHTML = `
      <div class="search-empty">
        <div class="search-spinner"></div>
        <p>Buscando...</p>
      </div>
    `;
  }

  function showEmpty(message) {
    resultsContainer.innerHTML = `
      <div class="search-empty">
        <i class="ph ph-magnifying-glass"></i>
        <p>${message}</p>
      </div>
    `;
  }

  function showUnavailable(query) {
    resultsContainer.innerHTML = `
      <div class="search-empty">
        <i class="ph ph-wifi-slash" style="color: var(--primary-green); font-size: 36px;"></i>
        <p style="color: var(--text-muted); margin-bottom: 4px;">Busca de músicas indisponível temporariamente</p>
        <p style="font-size: 12px; color: rgba(255,255,255,0.3);">A API do Spotify está em manutenção. Tente novamente em alguns minutos.</p>
      </div>
    `;
  }

  function open() {
    modal.classList.add('show');
    isOpen = true;
    setTimeout(() => input.focus(), 100);
  }

  function close() {
    modal.classList.remove('show');
    isOpen = false;
    input.value = '';
    showEmpty('Digite pelo menos 2 caracteres');
    // Reset tabs
    modal.querySelectorAll('.search-tab').forEach((t, i) => {
      t.classList.toggle('active', i === 0);
    });
  }

  function toggle() {
    isOpen ? close() : open();
  }

  return { init, open, close, toggle };
})();

window.Search = Search;
