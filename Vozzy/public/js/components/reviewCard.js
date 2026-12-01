// ============================================
// VOZZY - Componente: Card de Avaliação
// ============================================

const ReviewCard = (() => {
  /**
   * Renderiza o HTML de um card de avaliação.
   * Todos os dados do usuário são sanitizados contra XSS.
   * @param {object} review - Dados da avaliação
   * @returns {string} HTML do card
   */
  function render(review) {
    const s = Sanitize;
    const stars = '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
    const timeAgo = getTimeAgo(review.createdAt);
    const isOwn = Auth.getUser() && review.user.id === Auth.getUser().id;
    const editedLabel = review.isEdited ? '<span class="review-edited-badge">(editado)</span>' : '';
    const coverUrl = s.url(review.trackCover);
    const profileImgUrl = s.url(review.user.profileImage);

    return `
      <div class="review-card glass-panel" id="review-${s.attr(review.id)}" data-review-id="${s.attr(review.id)}">
        <div class="review-header">
          <a href="/perfil.html?u=${s.attr(review.user.username)}" class="review-user">
            ${profileImgUrl
              ? `<img src="${profileImgUrl}" alt="" class="review-avatar">`
              : `<i class="ph ph-user-circle"></i>`
            }
            <span>${s.html(review.user.displayName || review.user.username)}</span>
          </a>
          <div class="review-header-right">
            ${editedLabel}
            <span class="review-time">${s.html(timeAgo)}</span>
            ${isOwn ? `
              <div class="review-menu">
                <button class="review-menu-btn" data-action="toggle-review-menu" data-args='${JSON.stringify([review.id])}'>
                  <i class="ph ph-dots-three-vertical"></i>
                </button>
                <div class="review-menu-dropdown" id="reviewMenu-${s.attr(review.id)}">
                  <button data-action="open-edit-modal" data-args='${JSON.stringify([review.id, review.rating, review.comment || ''])}'>
                    <i class="ph ph-pencil-simple"></i> Editar
                  </button>
                  <button class="review-menu-danger" data-action="confirm-delete-review" data-args='${JSON.stringify([review.id])}'>
                    <i class="ph ph-trash"></i> Excluir
                  </button>
                </div>
              </div>
            ` : ''}
          </div>
        </div>
        <div class="review-track">
          <a href="/avaliar.html?id=${s.attr(review.spotifyTrackId || '')}&title=${s.attr(review.trackTitle)}&artist=${s.attr(review.trackArtist)}&cover=${s.attr(review.trackCover || '')}" class="review-track-link">
            ${coverUrl
              ? `<img src="${coverUrl}" alt="" class="review-cover">`
              : `<div class="review-cover-placeholder"><i class="ph ph-music-notes"></i></div>`
            }
            <div class="review-track-info">
              <strong>${s.html(review.trackTitle)}</strong>
              <span>${s.html(review.trackArtist)}</span>
            </div>
          </a>
          <div class="review-track-links">
            ${StreamingLinks.render(review.trackTitle, review.trackArtist)}
          </div>
        </div>
        <div class="review-rating">${stars}</div>
        ${review.comment ? `<p class="review-comment">${s.html(review.comment)}</p>` : ''}
        <div class="review-actions">
          <button class="review-action-btn ${review.isLikedByUser ? 'liked' : ''}" data-action="toggle-like" data-args='${JSON.stringify([review.id])}'>
            <i class="${review.isLikedByUser ? 'ph-fill ph-heart' : 'ph ph-heart'}"></i>
            <span>${review._count.likes}</span>
          </button>
          <button class="review-action-btn" data-action="toggle-comments" data-args='${JSON.stringify([review.id])}'>
            <i class="ph ph-chat-circle"></i>
            <span>${review._count.comments}</span>
          </button>
        </div>
        <div class="review-comments-section" id="comments-${s.attr(review.id)}" style="display: none;"></div>
      </div>
    `;
  }

  return { render };
})();

window.ReviewCard = ReviewCard;
