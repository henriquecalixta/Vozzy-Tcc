// ============================================
// VOZZY - Componente: Links de Streaming
// ============================================

const StreamingLinks = (() => {
  /**
   * Gera HTML com links de streaming para YouTube, Spotify, Deezer e SoundCloud.
   * @param {string} title - Nome da música
   * @param {string} artist - Nome do artista
   * @returns {string} HTML dos links
   */
  function render(title, artist) {
    if (!title || !artist) return '';

    const q = encodeURIComponent(`${artist} ${title}`);

    const platforms = [
      {
        name: 'Spotify',
        icon: 'ph-spotify-logo',
        url: `https://open.spotify.com/search/${q}`,
      },
      {
        name: 'YouTube',
        icon: 'ph-youtube-logo',
        url: `https://www.youtube.com/results?search_query=${q}`,
      },
      {
        name: 'Deezer',
        icon: 'ph-duotone ph-circle', // Deezer não tem ícone Phosphor, usa círculo
        url: `https://www.deezer.com/search/${q}`,
        label: 'Deezer',
      },
      {
        name: 'SoundCloud',
        icon: 'ph-cloud', // SoundCloud não tem ícone Phosphor
        url: `https://soundcloud.com/search?q=${q}`,
        label: 'SoundCloud',
      },
    ];

    const links = platforms
      .map(p => `
        <a href="${p.url}" target="_blank" rel="noopener noreferrer"
           class="streaming-link" title="Abrir no ${p.name}">
          <i class="ph ${p.icon}"></i>
          <span>${p.label || p.name}</span>
        </a>
      `)
      .join('');

    return `<div class="streaming-links">${links}</div>`;
  }

  return { render };
})();

window.StreamingLinks = StreamingLinks;
