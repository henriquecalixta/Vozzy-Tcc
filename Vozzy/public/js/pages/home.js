// ============================================
// VOZZY - Página: Home (Feed)
// ============================================

const HomePage = (() => {
  async function loadFeed() {
    const feedContainer = document.getElementById('feedContainer');
    if (!feedContainer) return;

    try {
      const data = await API.reviews.getFeed({ limit: 10 });
      const reviews = data.reviews || [];

      if (reviews.length === 0) {
        feedContainer.innerHTML = `
          <div class="feed-empty">
            <i class="ph ph-music-notes" style="font-size: 48px; color: rgba(0,255,102,0.3);"></i>
            <p style="color: rgba(255,255,255,0.5); margin-top: 12px;">Nenhuma avaliação ainda. Seja o primeiro!</p>
          </div>
        `;
        return;
      }

      feedContainer.innerHTML = reviews.map(ReviewCard.render).join('');
    } catch (err) {
      console.error('Erro ao carregar feed:', err);
      feedContainer.innerHTML = `
        <div class="feed-empty">
          <p style="color: rgba(255,255,255,0.5);">Erro ao carregar o feed.</p>
        </div>
      `;
    }
  }

  return { loadFeed };
})();

window.HomePage = HomePage;
