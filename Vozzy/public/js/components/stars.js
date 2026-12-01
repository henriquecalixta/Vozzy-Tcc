// ============================================
// VOZZY - Componente: Sistema de Estrelas
// ============================================

const Stars = (() => {
  let _editRating = 0;
  let _mainRating = 0;

  /**
   * Inicializa o rating de estrelas da página de avaliação (criação).
   * Suporta meias estrelas: cheia → meia → vazia.
   * @returns {number} Rating atual (0 a 5, passos de 0.5)
   */
  function initCreate() {
    const starEls = document.querySelectorAll('#starRating .star');
    const labelEl = document.getElementById('ratingLabel');

    function render(rating) {
      _mainRating = rating;
      starEls.forEach((el) => {
        const val = parseInt(el.dataset.value, 10);
        el.classList.remove('active', 'half');
        if (val <= Math.floor(rating)) {
          el.classList.add('active');
        } else if (val === Math.ceil(rating) && rating % 1 !== 0) {
          el.classList.add('half');
        }
      });
      if (labelEl) {
        labelEl.textContent = rating > 0 ? `${rating} de 5` : '0 de 5';
      }
    }

    starEls.forEach((el) => {
      el.addEventListener('click', () => {
        const val = parseInt(el.dataset.value, 10);
        if (val === Math.ceil(_mainRating) && _mainRating % 1 !== 0) {
          render(val - 1);
        } else if (val === _mainRating) {
          render(val - 0.5);
        } else {
          render(val);
        }
      });
    });

    render(0);
  }

  /**
   * Inicializa o rating de estrelas do modal de edição.
   * @param {number} initialRating - Rating atual da avaliação
   */
  function initEdit(initialRating) {
    const starEls = document.querySelectorAll('#editStarRating .star');
    const label = document.getElementById('editRatingLabel');

    function render(r) {
      _editRating = r;
      starEls.forEach((el) => {
        const val = parseInt(el.dataset.value, 10);
        el.classList.remove('active', 'half');
        if (val <= Math.floor(r)) {
          el.classList.add('active');
        } else if (val === Math.ceil(r) && r % 1 !== 0) {
          el.classList.add('half');
        }
      });
      label.textContent = r > 0 ? `${r} de 5` : '0 de 5';
    }

    starEls.forEach((el) => {
      el.onclick = () => {
        const val = parseInt(el.dataset.value, 10);
        if (val === Math.ceil(_editRating) && _editRating % 1 !== 0) {
          render(val - 1);
        } else if (val === _editRating) {
          render(val - 0.5);
        } else {
          render(val);
        }
      };
    });

    render(initialRating);
  }

  function getCreateRating() { return _mainRating; }
  function getEditRating() { return _editRating; }

  return { initCreate, initEdit, getCreateRating, getEditRating };
})();

window.Stars = Stars;
