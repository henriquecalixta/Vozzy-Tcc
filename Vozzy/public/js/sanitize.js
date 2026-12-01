// ============================================
// VOZZY - Utilitário de Sanitização (XSS Protection)
// ============================================
// NUNCA use innerHTML com dados do usuário sem passar por aqui.

const Sanitize = (() => {
  /**
   * Escapa HTML para inserção segura em innerHTML.
   * @param {string} text - Texto para escapar
   * @returns {string} Texto seguro para HTML
   */
  function html(text) {
    if (text == null) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
  }

  /**
   * Escapa texto para uso seguro em atributos HTML.
   * @param {string} text
   * @returns {string}
   */
  function attr(text) {
    if (text == null) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /**
   * Escapa texto para uso seguro dentro de strings JS em inline handlers.
   * @param {string} text
   * @returns {string}
   */
  function jsStr(text) {
    if (text == null) return '';
    return String(text)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '');
  }

  /**
   * Sanitiza uma URL — só permite http/https/data e caminhos locais ("/").
   * @param {string} url
   * @returns {string}
   */
  function url(url) {
    if (!url) return '';
    const trimmed = String(url).trim();
    if (/^(https?:\/\/|data:|\/)/i.test(trimmed)) return trimmed;
    return '';
  }

  return { html, attr, jsStr, url };
})();

// Torna disponível globalmente
window.Sanitize = Sanitize;
