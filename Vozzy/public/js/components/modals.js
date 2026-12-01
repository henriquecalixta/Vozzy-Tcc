// ============================================
// VOZZY - Componente: Modais (Edição + Confirmação)
// ============================================

const Modals = (() => {
  /**
   * Abre o modal de edição de avaliação.
   * @param {string} reviewId - ID da avaliação
   * @param {number} currentRating - Rating atual
   * @param {string} currentComment - Comentário atual
   */
  function openEdit(reviewId, currentRating, currentComment) {
    const menu = document.getElementById(`reviewMenu-${reviewId}`);
    if (menu) menu.classList.remove('show');

    let modal = document.getElementById('editReviewModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'editReviewModal';
      modal.className = 'edit-modal';
      modal.innerHTML = `
        <div class="search-overlay" data-action="close-edit-modal"></div>
        <div class="edit-modal-content glass-panel">
          <div class="edit-modal-header">
            <h2><i class="ph ph-pencil-simple"></i> Editar Avaliação</h2>
            <button data-action="close-edit-modal"><i class="ph ph-x"></i></button>
          </div>
          <div class="edit-modal-body">
            <div class="edit-modal-stars">
              <label>Nota:</label>
              <div class="star-rating" id="editStarRating">
                <span class="star" data-value="1"><i class="ph ph-star star-empty"></i><i class="ph-fill ph-star star-fill"></i></span>
                <span class="star" data-value="2"><i class="ph ph-star star-empty"></i><i class="ph-fill ph-star star-fill"></i></span>
                <span class="star" data-value="3"><i class="ph ph-star star-empty"></i><i class="ph-fill ph-star star-fill"></i></span>
                <span class="star" data-value="4"><i class="ph ph-star star-empty"></i><i class="ph-fill ph-star star-fill"></i></span>
                <span class="star" data-value="5"><i class="ph ph-star star-empty"></i><i class="ph-fill ph-star star-fill"></i></span>
              </div>
              <p class="rating-label" id="editRatingLabel">0 de 5</p>
            </div>
            <div class="edit-modal-comment">
              <label>Comentário:</label>
              <textarea id="editCommentInput" rows="3" placeholder="Escreva o que você achou..."></textarea>
            </div>
          </div>
          <div class="edit-modal-footer">
            <button class="edit-modal-cancel" data-action="close-edit-modal">Cancelar</button>
            <button class="edit-modal-save" data-action="save-edit" data-args='${JSON.stringify([reviewId])}'>Salvar</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    // textarea.value é seguro — não interpreta HTML
    const textarea = modal.querySelector('#editCommentInput');
    textarea.value = currentComment;

    Stars.initEdit(currentRating);
    modal.classList.add('show');
  }

  function closeEdit() {
    const modal = document.getElementById('editReviewModal');
    if (modal) modal.classList.remove('show');
  }

  /**
   * Salva a edição de uma avaliação.
   */
  async function saveEdit(reviewId) {
    const rating = Stars.getEditRating();
    const comment = document.getElementById('editCommentInput')?.value;

    if (!rating || rating < 0.5) {
      alert('Selecione uma nota de 0.5 a 5.');
      return;
    }

    try {
      const data = await API.reviews.update(reviewId, {
        rating: Math.round(rating * 2) / 2,
        comment: comment || null,
      });

      closeEdit();

      // Atualiza o card na tela sem recarregar
      const card = document.querySelector(`[data-review-id="${reviewId}"]`);
      if (card) {
        const updatedReview = data.review;
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = ReviewCard.render({
          ...updatedReview,
          isLikedByUser: card.querySelector('.review-action-btn.liked') !== null,
        });
        const newCard = tempDiv.firstElementChild;
        card.replaceWith(newCard);
      }
    } catch (err) {
      alert(err.message || 'Erro ao editar avaliação.');
    }
  }

  /**
   * Abre modal de confirmação genérico.
   * @param {string} title
   * @param {string} message
   * @param {Function} onConfirm
   */
  function confirm(title, message, onConfirm) {
    let modal = document.getElementById('confirmModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'confirmModal';
      modal.className = 'edit-modal';
      modal.innerHTML = `
        <div class="search-overlay" data-action="close-confirm"></div>
        <div class="confirm-modal-content glass-panel">
          <div class="confirm-modal-body">
            <i class="ph ph-warning-circle" style="font-size: 42px; color: #ff4d4d;"></i>
            <h3 id="confirmTitle"></h3>
            <p id="confirmMessage"></p>
          </div>
          <div class="confirm-modal-actions">
            <button class="edit-modal-cancel" data-action="close-confirm">Cancelar</button>
            <button class="edit-modal-save confirm-delete" id="confirmBtn">Excluir</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    // textContent é seguro — não interpreta HTML
    modal.querySelector('#confirmTitle').textContent = title;
    modal.querySelector('#confirmMessage').textContent = message;

    const confirmBtn = modal.querySelector('#confirmBtn');
    confirmBtn.onclick = async () => {
      closeConfirm();
      await onConfirm();
    };

    modal.classList.add('show');
  }

  function closeConfirm() {
    const modal = document.getElementById('confirmModal');
    if (modal) modal.classList.remove('show');
  }

  return { openEdit, closeEdit, saveEdit, confirm, closeConfirm };
})();

window.Modals = Modals;
