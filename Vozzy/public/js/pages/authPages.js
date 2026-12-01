// ============================================
// VOZZY - Páginas: Cadastro e Login
// ============================================

const CadastroPage = (() => {
  function init() {
    Auth.handleSpotifyCallback();

    const form = document.getElementById('formCadastro');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const username = document.getElementById('username')?.value;
        const email = document.getElementById('email')?.value;
        const password = document.getElementById('password')?.value;

        if (!username || !email || !password) {
          alert('Preencha todos os campos.');
          return;
        }

        try {
          await Auth.register(username, email, password);
          window.location.href = '/index.html';
        } catch (err) {
          alert(err.message || 'Erro ao criar conta.');
        }
      });
    }

    const spotifyBtn = document.getElementById('btnSpotify');
    if (spotifyBtn) {
      spotifyBtn.addEventListener('click', () => Auth.vincularSpotify());
    }
  }

  return { init };
})();

const LoginPage = (() => {
  function init() {
    const form = document.getElementById('formLogin');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const email = document.getElementById('email')?.value;
        const password = document.getElementById('password')?.value;

        if (!email || !password) {
          alert('Preencha todos os campos.');
          return;
        }

        try {
          await Auth.login(email, password);
          window.location.href = '/index.html';
        } catch (err) {
          alert(err.message || 'Erro ao fazer login.');
        }
      });
    }
  }

  return { init };
})();

window.CadastroPage = CadastroPage;
window.LoginPage = LoginPage;
