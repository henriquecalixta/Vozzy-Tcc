// ============================================
// VOZZY - Página: Avaliação de Música
// ============================================

const AvaliarPage = (() => {
  let _currentPreviewUrl = null;

  async function init() {
    const s = Sanitize;
    const params = new URLSearchParams(window.location.search);
    const trackId = params.get('id');
    const title = params.get('title');
    const artist = params.get('artist');
    const cover = params.get('cover');
    const album = params.get('album');

    if (!title || !artist) {
      window.location.href = '/index.html';
      return;
    }

    // Atualiza a UI — textContent é seguro
    const titleEl = document.getElementById('tituloMusica');
    const artistEl = document.getElementById('artistaMusica');
    const coverEl = document.getElementById('capaContainer');
    const genreEl = document.getElementById('generoTags');

    if (titleEl) titleEl.textContent = title;
    if (artistEl) artistEl.textContent = artist;

    // Adiciona links de streaming abaixo do artista
    const linksContainer = document.getElementById('streamingLinksContainer');
    if (linksContainer) {
      linksContainer.innerHTML = StreamingLinks.render(title, artist);
    }

    if (coverEl && cover) {
      const coverUrl = s.url(cover);
      coverEl.innerHTML = `<img src="${coverUrl}" alt="Capa de ${s.attr(title)}">`;
    }

    // Busca preview de áudio via Deezer
    let previewUrl = null;
    try {
      const previewData = await API.spotify.getPreview(title, artist);
      if (previewData.previewUrl) {
        previewUrl = previewData.previewUrl;
      }
    } catch { /* silently fail */ }

    _currentPreviewUrl = previewUrl;
    initAudioPreview(previewUrl);

    // Busca reviews existentes desta música
    loadTrackReviews(title, artist);

    // Gera descrição IA
    const descEl = document.getElementById('descricaoTexto');
    if (descEl) {
      try {
        const data = await API.ai.getDescription(title, artist, album);
        descEl.textContent = data.description;
        descEl.classList.remove('ia-placeholder');

        if (genreEl && data.genres && data.genres.length > 0) {
          genreEl.innerHTML = data.genres
            .map(g => `<span class="genre-tag">${s.html(g)}</span>`)
            .join('');
        }
      } catch {
        descEl.textContent = 'Não foi possível gerar a descrição. Avalie a música mesmo assim!';
      }
    }

    Stars.initCreate();
    initForm(trackId, title, artist, cover, album);
  }

  function initForm(trackId, title, artist, cover, album) {
    const form = document.getElementById('formAvaliacao');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      if (!Auth.isLoggedIn()) {
        window.location.href = '/cadastro.html?redirect=avaliar';
        return;
      }

      const comment = document.getElementById('comentario')?.value;
      const rating = Stars.getCreateRating();

      if (!rating || rating < 0.5) {
        alert('Selecione uma nota de 0.5 a 5.');
        return;
      }

      const descEl = document.getElementById('descricaoTexto');

      try {
        await API.reviews.create({
          spotifyTrackId: trackId || '',
          trackTitle: title,
          trackArtist: artist,
          trackCover: cover || null,
          trackAlbum: album || null,
          rating: Math.round(rating * 2) / 2,
          comment: comment || null,
          aiDescription: descEl?.textContent || null,
        });

        alert('Avaliação publicada com sucesso! 🎵');
        // Recarrega reviews da música
        loadTrackReviews(title, artist);
        // Limpa formulário
        document.getElementById('comentario').value = '';
        Stars.initCreate();
      } catch (err) {
        if (err.status === 409) {
          alert('Você já avaliou esta música.');
        } else {
          alert(err.message || 'Erro ao publicar avaliação.');
        }
      }
    });
  }

  // ==================== PRÉVIA DE ÁUDIO ====================

  let currentAudio = null;
  let isPlaying = false;

  function initAudioPreview(previewUrl) {
    const wrapper = document.getElementById('coverWrapper');
    const overlay = document.getElementById('playOverlay');
    const playIcon = document.getElementById('playIcon');

    if (!wrapper || !overlay) return;

    if (!previewUrl) {
      overlay.style.display = 'none';
      return;
    }

    wrapper.style.cursor = 'pointer';

    wrapper.addEventListener('click', () => {
      if (isPlaying && currentAudio) {
        currentAudio.pause();
        isPlaying = false;
        playIcon.className = 'ph-fill ph-play';
        overlay.classList.remove('visible');
      } else {
        if (!currentAudio) {
          currentAudio = new Audio(previewUrl);
          currentAudio.addEventListener('ended', () => {
            isPlaying = false;
            playIcon.className = 'ph-fill ph-play';
            overlay.classList.remove('visible');
          });
        }
        currentAudio.play().then(() => {
          isPlaying = true;
          playIcon.className = 'ph-fill ph-pause';
          overlay.classList.add('visible');
        }).catch((err) => {
          console.error('Erro ao reproduzir:', err);
        });
      }
    });
  }

  // ==================== REVIEWS DA MÚSICA ====================

  async function loadTrackReviews(title, artist) {
    const container = document.getElementById('trackReviews');
    const avgEl = document.getElementById('trackAvgRating');
    const countEl = document.getElementById('trackReviewCount');
    if (!container) return;

    try {
      const data = await API.reviews.getAll({ trackTitle: title, limit: 20 });
      const reviews = (data.reviews || []).filter(
        r => r.trackTitle === title && r.trackArtist === artist
      );

      if (reviews.length === 0) {
        container.innerHTML = '<p class="track-reviews-empty">Nenhuma avaliação ainda. Seja o primeiro!</p>';
        if (avgEl) avgEl.textContent = '-';
        if (countEl) countEl.textContent = '0';
        return;
      }

      // Calcula média
      const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
      if (avgEl) avgEl.textContent = avg.toFixed(1);
      if (countEl) countEl.textContent = reviews.length;

      container.innerHTML = reviews.map(r => ReviewCard.render(r)).join('');
    } catch {
      container.innerHTML = '<p class="track-reviews-empty">Erro ao carregar avaliações.</p>';
    }
  }

  return { init, loadTrackReviews };
})();

window.AvaliarPage = AvaliarPage;
