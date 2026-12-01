// ============================================
// VOZZY - Módulo Carrossel (Refatorado — 5 itens)
// ============================================
// Suporta dados estáticos e da API. Exibe 5 cards por vez.

const Carousel = (() => {
  let container = null;
  let prevBtn = null;
  let nextBtn = null;
  let allCards = [];
  let musicData = [];
  let total = 0;
  const ITEMS_VISIBLE = 5;
  const CLONE_SETS = 4;
  let safeStart = 0;
  let currentIndex = 0;
  let currentCategory = 'para-voce';
  let initialized = false;

  // ==================== ÁUDIO PREVIEW ====================
  let currentAudio = null;
  let currentVolume = 0.4;
  let isMuted = false;
  let isPaused = false;
  let controlsEl = null;
  let playPauseBtn = null;
  let muteBtn = null;
  let volumeSlider = null;
  let progressBar = null;
  let progressFill = null;
  let progressInterval = null;
  let activePreviewUrl = '';

  /**
   * Inicializa o carrossel.
   */
  function init() {
    if (initialized) return; // Previne re-registro de listeners
    initialized = true;

    container = document.getElementById('cardsContainer');
    prevBtn = document.getElementById('prevBtn');
    nextBtn = document.getElementById('nextBtn');

    if (!container) return;

    // Event listeners dos botões
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        currentIndex++;
        updateCarousel(true);
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        currentIndex--;
        updateCarousel(true);
      });
    }

    // Event listener das abas
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        tabs.forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');

        const category = tab.dataset.category || 'para-voce';
        loadTab(category);
      });
    });

    // Suporte a swipe no mobile
    initTouchSwipe();

    // Listener para reset de posição (scroll infinito)
    container.addEventListener('transitionend', handleTransitionEnd);

    // Suporte a teclado
    document.addEventListener('keydown', handleKeyboard);

    // Carrega aba padrão
    loadTab(currentCategory);
    createAudioControls();
  }

  // ==================== CONTROLES DE ÁUDIO ====================

  /**
   * Cria a barra discreta de controles de áudio.
   */
  function createAudioControls() {
    const carouselSection = document.querySelector('.carousel-section');
    if (!carouselSection || controlsEl) return;

    controlsEl = document.createElement('div');
    controlsEl.className = 'carousel-audio-controls';
    controlsEl.innerHTML = `
      <button class="cac-btn cac-play-pause" title="Pausar/Tocar">
        <i class="ph-fill ph-pause"></i>
      </button>
      <div class="cac-progress">
        <div class="cac-progress-fill"></div>
      </div>
      <button class="cac-btn cac-mute" title="Mudo">
        <i class="ph ph-speaker-high"></i>
      </button>
      <input type="range" class="cac-volume" min="0" max="100" value="40" title="Volume">
      <span class="cac-label"></span>
    `;
    carouselSection.appendChild(controlsEl);

    playPauseBtn = controlsEl.querySelector('.cac-play-pause');
    muteBtn = controlsEl.querySelector('.cac-mute');
    progressBar = controlsEl.querySelector('.cac-progress');
    progressFill = controlsEl.querySelector('.cac-progress-fill');

    playPauseBtn.addEventListener('click', togglePlayPause);
    muteBtn.addEventListener('click', toggleMute);
    volumeSlider = controlsEl.querySelector('.cac-volume');
    volumeSlider.addEventListener('input', (e) => {
      currentVolume = parseInt(e.target.value) / 100;
      isMuted = currentVolume === 0;
      if (currentAudio) currentAudio.volume = currentVolume;
      updateControlsUI();
    });
    progressBar.addEventListener('click', seekAudio);
  }

  /**
   * Para o áudio atual e limpa o estado.
   */
  function stopAudio() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio.src = '';
      currentAudio = null;
    }
    clearInterval(progressInterval);
    if (progressFill) progressFill.style.width = '0%';
    isPaused = false;
    activePreviewUrl = '';
    updateControlsUI();
    if (controlsEl) controlsEl.classList.remove('active');
  }

  /**
   * Toca o preview de uma faixa.
   * @param {string} previewUrl - URL do preview
   * @param {string} label - Nome da faixa para exibir
   */
  function playPreview(previewUrl, label) {
    if (!previewUrl) {
      stopAudio();
      return;
    }

    // Se já está tocando a mesma faixa, não faz nada
    if (currentAudio && activePreviewUrl === previewUrl && !isPaused) return;

    // Se está pausado na mesma faixa, faz resume
    if (currentAudio && activePreviewUrl === previewUrl && isPaused) {
      currentAudio.play();
      isPaused = false;
      startProgressTracking();
      updateControlsUI();
      return;
    }

    // Para áudio anterior
    stopAudio();

    activePreviewUrl = previewUrl;
    currentAudio = new Audio(previewUrl);
    currentAudio.volume = currentVolume;

    currentAudio.addEventListener('ended', () => {
      stopAudio();
    });

    currentAudio.addEventListener('error', () => {
      stopAudio();
    });

    currentAudio.play().then(() => {
      if (controlsEl) {
        controlsEl.classList.add('active');
        const labelEl = controlsEl.querySelector('.cac-label');
        if (labelEl) labelEl.textContent = label || '';
      }
      startProgressTracking();
      updateControlsUI();
    }).catch(() => {
      stopAudio();
    });
  }

  /**
   * Alterna entre play e pause.
   */
  function togglePlayPause() {
    if (!currentAudio) return;

    if (isPaused) {
      currentAudio.play();
      isPaused = false;
      startProgressTracking();
    } else {
      currentAudio.pause();
      isPaused = true;
      clearInterval(progressInterval);
    }
    updateControlsUI();
  }

  /**
   * Alterna entre mute e unmute.
   */
  function toggleMute() {
    if (isMuted) {
      isMuted = false;
      currentVolume = currentVolume || 0.4;
    } else {
      isMuted = true;
      currentVolume = 0;
    }
    if (currentAudio) currentAudio.volume = currentVolume;
    if (volumeSlider) volumeSlider.value = currentVolume * 100;
    updateControlsUI();
  }

  /**
   * Permite seeking na barra de progresso.
   */
  function seekAudio(e) {
    if (!currentAudio || !currentAudio.duration || !progressBar) return;
    const rect = progressBar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    currentAudio.currentTime = pct * currentAudio.duration;
    if (progressFill) progressFill.style.width = `${pct * 100}%`;
  }

  /**
   * Atualiza a barra de progresso.
   */
  function startProgressTracking() {
    clearInterval(progressInterval);
    progressInterval = setInterval(() => {
      if (currentAudio && currentAudio.duration && progressFill) {
        const pct = (currentAudio.currentTime / currentAudio.duration) * 100;
        progressFill.style.width = `${pct}%`;
      }
    }, 200);
  }

  /**
   * Atualiza os ícones dos controles.
   */
  function updateControlsUI() {
    if (!controlsEl) return;
    if (playPauseBtn) {
      playPauseBtn.innerHTML = isPaused
        ? '<i class="ph-fill ph-play"></i>'
        : '<i class="ph-fill ph-pause"></i>';
    }
    if (muteBtn) {
      if (isMuted || currentVolume === 0) {
        muteBtn.innerHTML = '<i class="ph ph-speaker-slash"></i>';
      } else if (currentVolume < 0.3) {
        muteBtn.innerHTML = '<i class="ph ph-speaker-low"></i>';
      } else if (currentVolume < 0.7) {
        muteBtn.innerHTML = '<i class="ph ph-speaker-simple-high"></i>';
      } else {
        muteBtn.innerHTML = '<i class="ph ph-speaker-high"></i>';
      }
    }
  }

  /**
   * Toca o preview do card ativo.
   * Se não tem previewUrl, busca no Deezer.
   */
  async function playActivePreview() {
    const targetRealIndex = ((currentIndex % total) + total) % total;
    const activeCard = allCards.find((card, i) => {
      return ((i % total) + total) % total === targetRealIndex;
    });

    if (!activeCard) { stopAudio(); return; }

    const title = activeCard.dataset.title;
    const artist = activeCard.dataset.artist;
    const label = `${artist} — ${title}`;

    // Se já tem previewUrl nos dados, usa direto
    if (activeCard.dataset.previewUrl) {
      playPreview(activeCard.dataset.previewUrl, label);
      return;
    }

    // Senão, busca no Deezer
    try {
      const data = await API.spotify.getPreview(title, artist);
      if (data.previewUrl) {
        // Salva no dataset para não buscar de novo
        activeCard.dataset.previewUrl = data.previewUrl;
        playPreview(data.previewUrl, label);
      }
    } catch {
      // Silently fail — preview indisponível
    }
  }

  function handleKeyboard(e) {
    if (e.key === 'ArrowLeft') {
      currentIndex--;
      updateCarousel(true);
    } else if (e.key === 'ArrowRight') {
      currentIndex++;
      updateCarousel(true);
    }
  }

  /**
   * Carrega uma aba do carrossel.
   */
  async function loadTab(category) {
    currentCategory = category;
    stopAudio();
    container.innerHTML = '';
    container.style.transition = 'none';

    try {
      // Busca dados da API ou usa fallback
      musicData = await fetchTabData(category);
    } catch (err) {
      console.error('Erro ao carregar aba:', err);
      musicData = getFallbackData(category);
    }

    total = musicData.length;

    if (total === 0) {
      container.innerHTML = '<p style="color: rgba(0,255,102,0.5); text-align: center; width: 100%;">Nenhuma música encontrada.</p>';
      return;
    }

    // Cria cards originais
    const originalCards = musicData.map((item) => createCard(item));
    originalCards.forEach((card) => container.appendChild(card));

    // Clona para scroll infinito
    for (let i = 0; i < CLONE_SETS; i++) {
      container.prepend(...originalCards.map((card) => card.cloneNode(true)));
      container.append(...originalCards.map((card) => card.cloneNode(true)));
    }

    allCards = Array.from(container.children);
    safeStart = total * CLONE_SETS;
    currentIndex = safeStart;

    attachCardClickEvents();
    updateCarousel(false);
  }

  /**
   * Busca dados para uma aba via API.
   */
  async function fetchTabData(category) {
    try {
      let tracks = [];
      switch (category) {
        case 'trends':
          const trends = await API.spotify.getTrends();
          tracks = trends.tracks || [];
          break;
        case 'descubra':
          const discover = await API.spotify.getDiscover();
          tracks = discover.tracks || [];
          break;
        case 'para-voce':
        default:
          if (Auth.isLoggedIn()) {
            try {
              const forYou = await API.spotify.getForYou();
              tracks = forYou.tracks || [];
            } catch {
              const fallback = await API.spotify.getTrends();
              tracks = (fallback.tracks || []).slice(0, 20);
            }
          } else {
            const defaultData = await API.spotify.getTrends();
            tracks = (defaultData.tracks || []).slice(0, 20);
          }
          break;
      }
      // Se retornou vazio, usa fallback local
      if (!tracks || tracks.length === 0) {
        return getFallbackData(category);
      }
      return tracks;
    } catch (err) {
      console.error(`Erro ao carregar aba ${category}:`, err);
      return getFallbackData(category);
    }
  }

  /**
   * Dados fallback caso a API esteja indisponível.
   */
  function getFallbackData(category) {
    const fallbackTracks = {
      'para-voce': [
        { spotifyId: '1', title: 'Blinding Lights', artist: 'The Weeknd', cover: 'https://i.scdn.co/image/ab67616d0000b2738863bc11d2aa12b54f5aeb36' },
        { spotifyId: '2', title: 'Levitating', artist: 'Dua Lipa', cover: 'https://i.scdn.co/image/ab67616d0000b273403663156be5b32e6aeab268' },
        { spotifyId: '3', title: 'Stay', artist: 'The Kid LAROI, Justin Bieber', cover: 'https://i.scdn.co/image/ab67616d0000b2738863bc11d2aa12b54f5aeb36' },
        { spotifyId: '4', title: 'Heat Waves', artist: 'Glass Animals', cover: 'https://i.scdn.co/image/ab67616d0000b2738370dfb248fa09d3a92dfdcd' },
        { spotifyId: '5', title: 'Bad Guy', artist: 'Billie Eilish', cover: 'https://i.scdn.co/image/ab67616d0000b27350a3147b4edd7701a876c6d5' },
      ],
      'trends': [
        { spotifyId: '6', title: 'Flowers', artist: 'Miley Cyrus', cover: 'https://i.scdn.co/image/ab67616d0000b273904445d70d04eb24d6bb79ac' },
        { spotifyId: '7', title: 'Cruel Summer', artist: 'Taylor Swift', cover: 'https://i.scdn.co/image/ab67616d0000b273ee729925e877998e49169970' },
        { spotifyId: '8', title: 'As It Was', artist: 'Harry Styles', cover: 'https://i.scdn.co/image/ab67616d0000b2732e8ed79e177ff6011076f5f0' },
        { spotifyId: '9', title: 'Anti-Hero', artist: 'Taylor Swift', cover: 'https://i.scdn.co/image/ab67616d0000b273ee729925e877998e49169970' },
        { spotifyId: '10', title: 'Unholy', artist: 'Sam Smith, Kim Petras', cover: 'https://i.scdn.co/image/ab67616d0000b273552237ab27858062b8483e5f' },
      ],
      'descubra': [
        { spotifyId: '11', title: 'Electric Feel', artist: 'MGMT', cover: 'https://i.scdn.co/image/ab67616d0000b273934e48e50396e7e5a0dba985' },
        { spotifyId: '12', title: 'Tadow', artist: 'Masego, FKJ', cover: 'https://i.scdn.co/image/ab67616d0000b27387e4993e5e7e28a3e0e28a3e' },
        { spotifyId: '13', title: 'Redbone', artist: 'Childish Gambino', cover: 'https://i.scdn.co/image/ab67616d0000b273b228dfa2bbb5a60f57671d1f' },
        { spotifyId: '14', title: 'Pink + White', artist: 'Frank Ocean', cover: 'https://i.scdn.co/image/ab67616d0000b273c5688e00f89aa84dfc1e477e' },
        { spotifyId: '15', title: 'Golden Hour', artist: 'JVKE', cover: 'https://i.scdn.co/image/ab67616d0000b273d8b8586b8b08f98069888888' },
      ],
    };

    return fallbackTracks[category] || fallbackTracks['para-voce'];
  }

  /**
   * Cria o elemento HTML de um card musical.
   */
  function createCard(item) {
    const card = document.createElement('div');
    card.className = 'music-card';

    const square = document.createElement('div');
    square.className = 'music-square';

    if (item.cover) {
      const img = document.createElement('img');
      img.src = item.cover;
      img.alt = item.title;
      img.loading = 'lazy';
      img.onerror = () => {
        img.remove();
        square.innerHTML = '<i class="ph ph-music-notes"></i>';
      };
      square.appendChild(img);
    } else {
      square.innerHTML = '<i class="ph ph-music-notes"></i>';
    }

    const info = document.createElement('div');
    info.className = 'music-info';

    const title = document.createElement('span');
    title.className = 'music-title';
    title.textContent = item.title;
    title.title = item.title;

    const artist = document.createElement('span');
    artist.className = 'music-artist';
    artist.textContent = item.artist;
    artist.title = item.artist;

    info.appendChild(title);
    info.appendChild(artist);

    card.appendChild(square);
    card.appendChild(info);

    // Dados para navegação
    card.dataset.spotifyId = item.spotifyId;
    card.dataset.title = item.title;
    card.dataset.artist = item.artist;
    card.dataset.cover = item.cover || '';
    card.dataset.album = item.album || '';
    card.dataset.previewUrl = item.previewUrl || '';

    return card;
  }

  /**
   * Anexa eventos de clique nos cards.
   */
  function attachCardClickEvents() {
    allCards.forEach((card, index) => {
      card.onclick = () => {
        const cardRealIndex = ((index % total) + total) % total;
        const currentRealIndex = ((currentIndex % total) + total) % total;

        if (cardRealIndex === currentRealIndex) {
          // Card central clicado → navega para avaliação
          irParaAvaliacao({
            id: card.dataset.spotifyId,
            title: card.dataset.title,
            artist: card.dataset.artist,
            cover: card.dataset.cover,
            album: card.dataset.album,
          });
          return;
        }

        // Card lateral clicado → move para o centro
        currentIndex = index;
        updateCarousel(true);
      };
    });
  }

  /**
   * Navega para a página de avaliação.
   */
  function irParaAvaliacao(item) {
    const params = new URLSearchParams({
      id: item.id,
      title: item.title,
      artist: item.artist,
      cover: item.cover || '',
      album: item.album || '',
    }).toString();
    window.location.href = `/avaliar.html?${params}`;
  }

  /**
   * Atualiza a posição do carrossel.
   */
  function updateCarousel(animated = true) {
    if (!container || allCards.length === 0) return;

    container.style.transition = animated
      ? 'transform 0.4s cubic-bezier(0.25, 1, 0.5, 1)'
      : 'none';

    const targetRealIndex = ((currentIndex % total) + total) % total;

    allCards.forEach((card, i) => {
      const cardRealIndex = ((i % total) + total) % total;
      card.classList.toggle('active', cardRealIndex === targetRealIndex);
    });

    const viewportWidth = container.parentElement.offsetWidth;
    const cardWidth = allCards[0].offsetWidth;
    const gap = parseInt(getComputedStyle(container).gap) || 20;

    const offset = Math.round(currentIndex * (cardWidth + gap) - viewportWidth / 2 + cardWidth / 2);
    container.style.transform = `translateX(${-offset}px)`;

    // Toca preview do card ativo (com delay para a transição)
    if (animated) {
      setTimeout(playActivePreview, 300);
    } else {
      playActivePreview();
    }
  }

  /**
   * Reseta a posição para scroll infinito.
   */
  function handleTransitionEnd(e) {
    if (e.target !== container || e.propertyName !== 'transform') return;

    if (currentIndex >= safeStart + total || currentIndex < safeStart) {
      const remainder = ((currentIndex % total) + total) % total;
      currentIndex = safeStart + remainder;
      updateCarousel(false);
    }
  }

  /**
   * Suporte a swipe no mobile.
   */
  function initTouchSwipe() {
    let startX = 0;
    let isDragging = false;

    container.addEventListener('touchstart', (e) => {
      startX = e.touches[0].clientX;
      isDragging = true;
    });

    container.addEventListener('touchend', (e) => {
      if (!isDragging) return;
      isDragging = false;

      const diff = startX - e.changedTouches[0].clientX;
      if (Math.abs(diff) > 50) {
        currentIndex += diff > 0 ? 1 : -1;
        updateCarousel(true);
      }
    });
  }

  return { init, loadTab };
})();

// Torna disponível globalmente
window.Carousel = Carousel;
