# 🎵 Vozzy

Rede social de avaliação e descoberta de músicas.

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Front-end | HTML5, CSS3 (Glassmorphism), JavaScript modular |
| Back-end | Node.js + Express |
| Banco | SQLite + Prisma ORM |
| Auth | JWT (httpOnly cookies) + bcrypt |
| APIs | Spotify Web API (OAuth 2.0 + Client Credentials) |
| IA | OpenAI GPT-4o-mini / Google Gemini |
| Ícones | Phosphor Icons |
| Fonte | Poppins (Google Fonts) |

## Estrutura de Pastas

```
vozzy/
├── public/                    # Front-end (arquivos estáticos)
│   ├── index.html             # Página inicial (feed + carrossel)
│   ├── avaliar.html           # Página de avaliação
│   ├── cadastro.html          # Cadastro de usuário
│   ├── login.html             # Login
│   ├── perfil.html            # Perfil público
│   ├── style.css              # Estilos completos
│   └── js/
│       ├── sanitize.js        # Utilitário de sanitização (XSS protection)
│       ├── api.js             # Cliente HTTP para o backend
│       ├── auth.js            # Autenticação + Spotify OAuth
│       ├── carousel.js        # Carrossel de 5 itens
│       ├── search.js          # Modal de busca Spotify
│       ├── settings.js        # Modal de configurações
│       ├── components/
│       │   ├── stars.js       # Sistema de estrelas (meias estrelas)
│       │   ├── modals.js      # Modais de edição e confirmação
│       │   └── reviewCard.js  # Card de avaliação (renderização)
│       └── pages/
│           ├── home.js        # Página inicial (feed)
│           ├── avaliar.js     # Página de avaliação
│           ├── perfil.js      # Página de perfil
│           └── authPages.js   # Páginas de cadastro e login
│
├── server/                    # Back-end
│   ├── index.js               # Entry point do Express
│   ├── config/
│   │   ├── database.js        # Cliente Prisma singleton
│   │   └── env.js             # Variáveis de ambiente
│   ├── middleware/
│   │   ├── auth.js            # JWT requireAuth / optionalAuth
│   │   └── errorHandler.js    # Handler global de erros
│   ├── services/
│   │   ├── spotifyService.js  # Toda comunicação com Spotify
│   │   ├── aiService.js       # Geração de texto via IA
│   │   └── tokenService.js    # Geração/verificação JWT
│   ├── controllers/
│   │   ├── authController.js  # Cadastro, login, OAuth Spotify
│   │   ├── userController.js  # Perfil de usuário
│   │   ├── reviewController.js# CRUD de avaliações
│   │   ├── spotifyController.js# Proxy da API Spotify
│   │   ├── aiController.js    # Descrição musical via IA
│   │   ├── playlistController.js# CRUD de playlists
│   │   └── socialController.js# Seguir, curtir, comentar
│   └── routes/
│       ├── auth.js
│       ├── users.js
│       ├── reviews.js
│       ├── spotify.js
│       ├── ai.js
│       ├── playlists.js
│       └── social.js
│
├── prisma/
│   └── schema.prisma          # Schema do banco de dados
│
├── .env                       # Variáveis de ambiente (não commitar)
├── .env.example               # Template
├── .gitignore
└── package.json
```

## Setup Rápido

### 1. Instalar dependências

```bash
npm install
```

### 2. Configurar .env

```bash
cp .env.example .env
```

Edite o `.env` com suas credenciais:

```env
# Gerar um JWT_SECRET forte
JWT_SECRET=cole_um_secret_aqui

# Spotify (já vem com as credenciais do projeto)
SPOTIFY_CLIENT_ID=...
SPOTIFY_CLIENT_SECRET=...
SPOTIFY_REDIRECT_URI=http://localhost:3000/api/auth/spotify/callback

# IA (opcional — funciona sem chave com descrição fallback)
AI_PROVIDER=openai
OPENAI_API_KEY=sua_chave_aqui
```

### 3. Configurar o banco de dados

```bash
npx prisma db push
```

### 4. Iniciar o servidor

```bash
# Desenvolvimento (com auto-reload)
npm run dev

# Produção
npm start
```

Acesse: **http://localhost:3000**

## API Endpoints

### Autenticação
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/auth/register` | Cadastro |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/logout` | Logout |
| GET | `/api/auth/me` | Usuário logado |
| GET | `/api/auth/spotify` | Iniciar OAuth Spotify |
| GET | `/api/auth/spotify/callback` | Callback Spotify |
| POST | `/api/auth/spotify/link` | Vincular Spotify |

### Usuários
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/users/:username` | Perfil público |
| PUT | `/api/users/profile` | Atualizar perfil |

### Avaliações
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/reviews` | Criar avaliação |
| GET | `/api/reviews` | Listar avaliações |
| GET | `/api/reviews/feed` | Feed personalizado |
| GET | `/api/reviews/:id` | Detalhes + comentários |
| DELETE | `/api/reviews/:id` | Deletar avaliação |

### Spotify (Proxy)
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/spotify/search?q=...` | Buscar músicas |
| GET | `/api/spotify/track/:id` | Detalhes da faixa |
| GET | `/api/spotify/recommendations/trends` | Trends globais |
| GET | `/api/spotify/recommendations/for-you` | Para você |
| GET | `/api/spotify/recommendations/discover` | Descubra |

### IA (DLMGIA)
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/ai/description` | Gerar descrição musical |

### Playlists
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/playlists` | Criar playlist |
| GET | `/api/playlists/my` | Minhas playlists |
| GET | `/api/playlists/user/:username` | Playlists de um usuário |
| GET | `/api/playlists/:id` | Detalhes da playlist |
| POST | `/api/playlists/:id/tracks` | Adicionar faixa |
| DELETE | `/api/playlists/:id/tracks/:trackId` | Remover faixa |
| DELETE | `/api/playlists/:id` | Deletar playlist |

### Social
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/social/follow/:userId` | Seguir/deixar de seguir |
| GET | `/api/social/followers/:username` | Lista de seguidores |
| GET | `/api/social/following/:username` | Lista de seguindo |
| POST | `/api/social/like/:reviewId` | Curtir/descrtir |
| POST | `/api/social/comments/:reviewId` | Comentar |
| GET | `/api/social/comments/:reviewId` | Listar comentários |
| DELETE | `/api/social/comments/:commentId` | Deletar comentário |

## Modelos do Banco

- **User** — Usuário com credenciais e dados do Spotify
- **Review** — Avaliação de música (nota 1-5 + comentário)
- **Comment** — Comentários nas avaliações
- **Like** — Curtidas nas avaliações
- **Playlist** — Playlists personalizadas
- **PlaylistTrack** — Faixas dentro de playlists
- **Follow** — Relação de seguidores

## Funcionalidades

- ✅ Cadastro/Login com hash seguro (bcrypt)
- ✅ Autenticação via JWT (cookies httpOnly)
- ✅ Vinculação Spotify OAuth 2.0 (PKCE + Refresh Token persistente)
- ✅ Busca global de músicas via Spotify
- ✅ Avaliação com notas (1-5 estrelas) e comentários
- ✅ Descrição musical gerada por IA (OpenAI/Gemini)
- ✅ Feed dinâmico (comunidade + seguidores)
- ✅ Carrossel com 5 itens (Descubra, Para Você, Trends)
- ✅ Sistema de seguidores (Follow/Unfollow)
- ✅ Curtidas e comentários
- ✅ Playlists personalizadas
- ✅ Perfil público com banner, foto e bio
- ✅ Modal de busca (Ctrl+K)
- ✅ Responsivo (mobile-first)
- ✅ Scroll infinito no carrossel
- ✅ Suporte a swipe no mobile
