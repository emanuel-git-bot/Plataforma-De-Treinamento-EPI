# Erros encontrados e correções — riscØ

Teste completo do site (riscozero.pages.dev + riscozero-api) realizado em 2026-08-28.

## 🔴 Críticos (segurança)

### 1. Qualquer pessoa podia se cadastrar como admin — CORRIGIDO
**Onde:** `POST /auth/register` (server/src/routes/auth.ts)
**Problema:** o endpoint público de cadastro aceitava o campo `role` direto do corpo da requisição, sem nenhuma validação. Testado ao vivo: um `curl` simples criou uma conta admin completa.
**Impacto:** qualquer visitante podia virar administrador da plataforma sem senha nem convite.
**Correção:** o cadastro público agora só aceita `role: "student"` ou `role: "company"`; qualquer outro valor enviado é ignorado e vira `student`. Testado novamente após o fix: `role: "admin"` enviado no corpo agora retorna conta `student`.
**Conta de teste criada durante o teste (id 2, invasor-teste-seguranca@example.com) foi removida do banco.**

### 2. Login com Google aceitava token falso (bypass de autenticação) — CORRIGIDO
**Onde:** `POST /auth/google` (server/src/routes/auth.ts)
**Problema:** o endpoint decodificava o "token do Google" (base64) sem verificar a assinatura contra as chaves públicas do Google — o próprio código já tinha um comentário admitindo isso. Testado ao vivo: consegui um token JWT válido da conta admin real (`admin@riscozero.com`) só enviando um JSON fake com o e-mail dela, sem senha nenhuma.
**Impacto:** qualquer pessoa podia logar como qualquer usuário existente (incluindo o admin) só sabendo o e-mail. Account takeover total.
**Correção:** endpoint desativado (retorna 501) até implementar verificação real com JWKS do Google e um Client ID configurado — o botão de login com Google já estava desabilitado no frontend, então isso não tira nenhuma funcionalidade em uso.

### 3. Fallback inseguro de JWT_SECRET — CORRIGIDO
**Onde:** `server/src/middlewares/auth.ts` e `server/src/routes/auth.ts`
**Problema:** se a variável de ambiente `JWT_SECRET` não estivesse configurada, o código caía silenciosamente para a string fixa `'supersecret'`, permitindo forjar tokens.
**Correção:** removido o fallback; agora falha (erro) se o segredo não estiver configurado, em vez de assinar/verificar tokens com uma senha pública conhecida. Confirmado que `riscozero-api` tem `JWT_SECRET` configurado como secret real.

### 4. Tokens de login nunca expiravam — CORRIGIDO
**Onde:** `POST /auth/register` e `POST /auth/login` (auth.ts)
**Problema:** os tokens JWT eram assinados sem nenhuma data de expiração (`exp`). Uma vez emitido, um token continuava válido pra sempre — se um token vazasse (dispositivo compartilhado, log, extensão de navegador maliciosa, etc.), não haveria como isso expirar sozinho, só trocando o `JWT_SECRET` de todo o sistema (o que derrubaria TODOS os usuários de uma vez).
**Correção:** tokens agora expiram em 30 dias a partir da emissão. Testado ao vivo: um token novo tem `exp` decodificável apontando pra 30 dias no futuro, e continua funcionando normalmente pra requisições autenticadas antes de expirar.

### 5. Backend aceitava senha de 1 caractere — CORRIGIDO
**Onde:** `POST /auth/register` e `POST /users/me/password` (backend); `RegisterPage.tsx`, `B2BRegisterPage.tsx`, `MyProfile.tsx` (frontend)
**Problema:** o placeholder "Mín. 8 caracteres" no formulário era só um texto de exemplo — não existia nenhuma validação real, nem no navegador nem no servidor. Testado ao vivo: criei uma conta com senha `"1"` (um único caractere) sem nenhum erro.
**Correção:** o backend agora recusa (`400`) senha com menos de 8 caracteres, tanto no cadastro quanto na troca de senha — essa é a validação que realmente importa, porque ninguém consegue burlar o navegador. Também adicionei `minLength={8}` nos 3 formulários do frontend, pra dar o aviso antes de tentar enviar. Testado ao vivo: senha de 7 caracteres é recusada, 8 é aceita.

### 6. Nenhuma rota de empresa verificava se o usuário pertencia àquela empresa — CORRIGIDO
**Onde:** `server/src/routes/companies.ts`
**Problema:** todas as rotas `/companies/:id/...` confiavam cegamente no `:id` da URL, sem checar se o usuário logado pertencia àquela empresa. Testado ao vivo criando duas empresas de teste (A e B): a empresa A conseguia listar alunos e vouchers da empresa B só trocando o ID na URL.
**Impacto:** qualquer empresa cliente conseguia ver a lista de funcionários (nome, e-mail, status de certificação) de QUALQUER outra empresa cliente, ver todos os códigos de voucher de outras empresas, e remover funcionários de empresas alheias. Isso quebra o isolamento entre clientes white-label — um problema sério de privacidade (LGPD) e de confiança comercial.
**Correção:** adicionada checagem `assertOwnCompany()` (usuário pertence à empresa OU é admin) em todas as rotas `/companies/:id/*`. Testado novamente após o fix: empresa A recebe `403 Access denied` ao tentar acessar dados da empresa B.

### 7. Gestor da empresa aparecia na própria lista de funcionários — CORRIGIDO
**Onde:** `GET /companies/:id/students` (companies.ts)
**Problema:** ao cadastrar uma empresa, o próprio usuário-gestor é vinculado como "aluno" dela no banco (`CompanyStudent`) — isso é necessário porque é assim que o `/auth/login` descobre a qual empresa aquele usuário pertence (o schema não tem outro jeito de representar isso). Só que a listagem de funcionários no painel B2B não filtrava esse vínculo, então o gestor aparecia na própria lista de "colaboradores" da empresa dele.
**Tentativa inicial errada:** cheguei a tentar parar de criar esse vínculo pro gestor, mas isso quebrou o login (a empresa perdia o `companyId` ao logar de novo) e o checkout de planos B2B. Revertido.
**Correção final:** a query de listagem de funcionários agora exclui explicitamente contas com `role: "company"` — o vínculo continua existindo (necessário pro login funcionar), só não aparece mais na lista visível de funcionários.
**Testado ao vivo:** cadastrei uma empresa nova, fiz login de novo (sem reusar o token do cadastro), comprei um plano, listei vouchers e funcionários — tudo funcionando, e a lista de funcionários ficou vazia até um funcionário de verdade usar um voucher, aí ele apareceu certinho.

### 8. Dois endpoints geravam vouchers grátis sem cobrar nada — CORRIGIDO
**Onde:** `POST /companies/:id/purchase` e `POST /b2b/orders` (server/src/routes/companies.ts)
**Problema:** os dois criavam um pedido "pago" e geravam vouchers de verdade **sem chamar o provedor de pagamento em nenhum momento**. Qualquer conta de empresa logada podia se autoconceder vouchers de qualquer plano de graça. Nenhum dos dois é usado pelo frontend — o fluxo real e pago é `POST /orders/checkout` (ecommerce.ts), que cobra através do provedor de pagamento antes de criar vouchers.
**Correção:** os dois endpoints foram desativados (retornam 410), apontando pro fluxo pago real.

### 9. Progresso de curso podia ser forjado em nome de outro aluno — CORRIGIDO
**Onde:** `POST /enrollments/:id/ping`, `/quiz`, `/complete` (server/src/routes/classroom.ts)
**Problema:** nenhuma dessas rotas verificava se a matrícula (`enrollmentId`) pertencia ao usuário logado. Qualquer aluno autenticado podia manipular o progresso — e até forçar a emissão de um certificado — de QUALQUER outro aluno, só adivinhando/testando IDs de matrícula sequenciais.
**Impacto:** isso é grave especificamente porque o produto emite certificados de NR (Normas Regulamentadoras) usados para comprovação legal de treinamento de segurança do trabalho — permitir forjar conclusão de curso corrompe o valor de compliance do certificado.
**Correção:** as três rotas agora verificam `enrollment.userId === jwtUser.id` antes de aceitar qualquer ação, retornando `403 Access denied` caso contrário.

### 10. Qualquer visitante podia assistir aos vídeos e ver o gabarito dos quizzes sem pagar — CORRIGIDO
**Onde:** `GET /courses/:id` (server/src/routes/courses.ts), rota pública usada tanto pela vitrine de cursos (`CourseShowcaseModal`) quanto pelo editor de curso no admin.
**Problema:** o endpoint retornava TODOS os campos de cada módulo, incluindo `videoUrl` (link direto do vídeo da aula) e `questions` (as perguntas do quiz **com a resposta certa incluída**, `correctIndex`), pra qualquer pessoa, sem estar matriculada nem ter pago pelo curso.
**Impacto:** bypass completo do paywall — dava pra assistir qualquer curso e ver as respostas de qualquer quiz só sabendo o ID do curso, sem nunca comprar. Isso também tornava inútil a proteção do item 9 (progresso forjado), porque nem precisava forjar progresso: dava pra simplesmente ler as respostas certas direto da API.
**Correção:** o endpoint agora verifica se quem está pedindo é um admin autenticado (única necessidade legítima de ver o conteúdo completo por essa rota, usado pelo editor de curso). Pra qualquer outra pessoa (visitante ou aluno logado sem matrícula), os módulos retornam só campos seguros de "vitrine" (título, tipo, duração, ordem) — sem `videoUrl` nem `questions`. O acesso ao conteúdo de verdade continua acontecendo do jeito certo, por `/enrollments/:id/progress`, que já checava que a matrícula pertence ao usuário.
**Testado ao vivo:** criei um módulo de teste com vídeo e quiz, confirmei que a consulta pública não retorna `videoUrl`/`questions` mas a consulta como admin retorna tudo. Módulo de teste removido depois.

### 11. Webhooks de pagamento aceitavam confirmação forjada, sem checar com o gateway — CORRIGIDO
**Onde:** `POST /webhooks/pagbank` e `POST /webhooks/mercadopago` (server/src/routes/webhooks.ts)
**Problema:** os dois endpoints confiavam cegamente no corpo da requisição (`{gatewayId, status: "PAID"}` ou `{data:{id}, type:"payment"}`) pra marcar um pedido como pago e liberar vouchers/matrícula de verdade — sem verificar com a API do gateway se o pagamento foi realmente aprovado. O próprio código do webhook do Mercado Pago já tinha um comentário admitindo isso: *"Em produção: verificar o status do pagamento no SDK antes de prosseguir"* — nunca foi implementado. Isso é um bypass completo de pagamento: bastava saber (ou adivinhar) o ID de um pedido pendente pra "confirmar" ele como pago de graça.
**Correção:**
  - Webhook do **Mercado Pago**: agora busca o pagamento de verdade na API do Mercado Pago (`Payment.get`) e só libera o pedido se `status === 'approved'` vier da própria API, nunca do corpo da requisição.
  - Webhook do **PagBank**: desativado (retorna 501) — não existe nenhuma integração real com PagBank no código (ver "PagBank nunca foi implementado" abaixo), então não havia nem como verificar a autenticidade contra o gateway de verdade. Fica desligado até uma integração real ser construída.

### 12. Hash de senha vazando em 3 respostas de API — CORRIGIDO
**Onde:** `GET /admin/users` (analytics.ts), `GET /admin/analytics` (analytics.ts), `GET /users/me/enrollments` (classroom.ts)
**Problema:** essas rotas buscavam o registro de `User` inteiro do banco (`include: { user: true }` ou `prisma.user.findMany({include:{...}})`, sem restringir campos) e devolviam isso direto como JSON — incluindo a coluna `password` (hash bcrypt).
- `/admin/users` é a listagem de clientes no painel admin — **vazava o hash de senha de TODOS os usuários do sistema** pra qualquer admin (ou qualquer conta com a permissão `view_clients`).
- `/admin/analytics` vazava o hash dos usuários nas "matrículas recentes" do dashboard.
- `/users/me/enrollments` vazava o próprio hash do usuário logado (dentro do objeto de certificado).
**Testado ao vivo:** confirmei os 3 casos com `curl`, vendo o campo `password` de verdade nas respostas antes da correção.
**Correção:** as 3 consultas agora usam `select` explícito, listando só os campos que o frontend realmente usa (nome, e-mail, cargo, CPF, telefone, etc.) — nunca mais incluindo `password`. Reconfirmei ao vivo depois do deploy: nenhuma das 3 respostas tem mais o campo `password`.

### 13. Criação de empresa aberta a qualquer usuário logado — CORRIGIDO
**Onde:** `POST /companies` (server/src/routes/companies.ts)
**Problema:** não checava permissão nem era usado pelo frontend (cadastro de empresa já acontece dentro de `/auth/register`). Qualquer conta logada podia spammar criação de empresas.
**Correção:** restrito a `role === 'admin'`.

### 14. Bug de roteamento: 3 arquivos vazavam autenticação globalmente e quebravam páginas públicas — CORRIGIDO
**Onde:** `server/src/routes/classroom.ts`, `companies.ts`, `analytics.ts`
**Problema:** esses três arquivos aplicavam `xRoutes.use('*', authenticate)` — um middleware "pega tudo" sem prefixo. Como o Hono monta cada grupo de rotas na raiz (`app.route('/', xRoutes)`), esse `'*'` sem prefixo não ficava restrito às rotas do próprio arquivo — ele vazava globalmente e passava a exigir login em QUALQUER rota registrada depois dele no `server.ts`.
**Impacto (confirmado ao vivo, quebrado em produção):**
  - `GET /validar/:code` — a página pública "Verificar Certificado" — **estava completamente quebrada**, retornando `401 Unauthorized` pra qualquer visitante sem login. Essa é uma funcionalidade central do produto (empregador/auditor verificando um certificado).
  - `GET /plans` — catálogo público de planos B2B — também quebrado com 401.
  - `GET /health` e os dois webhooks de pagamento também estavam pegando 401 indevidamente.
**Correção:** removido o `use('*', ...)` global desses três arquivos. Em `classroom.ts` e `companies.ts`, `authenticate` agora é aplicado individualmente em cada rota (mesmo padrão já usado em `courses.ts`, `payments.ts` etc.) — preserva exatamente o mesmo nível de proteção de antes, só sem vazar pra fora do arquivo. Em `analytics.ts`, como todas as rotas já são `/admin/*`, bastou trocar o `'*'` por `'/admin/*'`.
**Confirmado ao vivo após o fix:** `/validar/:code` e `/plans` voltaram a responder sem exigir login; rotas que devem continuar protegidas (`/companies/1/students`, `/users/me/enrollments`) continuam retornando `401` sem token.

### 15. "PagBank" nunca foi implementado, apesar de ser o gateway padrão configurado — ACHADO, não corrigido
**Onde:** `server/src/services/payments/` só tem `mercadopago.ts`. Não existe `pagbank.ts`.
**Problema:** o banco de dados (`SystemSettings.activeGateway`) e a tela de Configurações no admin default pra `"pagbank"`, e o README documenta PagBank como gateway alternativo — mas `getProvider()` sempre instancia `MercadoPagoProvider`, não importa o que `activeGateway` diga. Ou seja, mesmo selecionando PagBank no admin, o sistema continuaria usando (ou tentando usar) Mercado Pago por baixo. Isso é uma feature pela metade, não uma falha de segurança — documentado em pendencias.md.

## 🟡 Achados de segurança sem mudança de código (avaliados, não corrigidos)

- **`GET /validar/:code` expõe nome + CPF publicamente sem autenticação.** Isso parece intencional — é a página pública de "verificar autenticidade do certificado", documentada no PRODUCT.md como recurso do produto (empregador/auditor verifica um certificado pelo código). Mas expor CPF (dado sensível, LGPD) em endpoint 100% público vale uma decisão consciente do dono do produto: manter assim, mascarar parte do CPF (ex: `123.***.**9-01`), ou exigir o código completo + outro dado pra liberar o CPF. **Não mudei o comportamento — precisa de decisão de negócio.**
- **Sem rate limiting em `/auth/login` e `/auth/register`.** O `@fastify/rate-limit` está no `package.json` mas o servidor real roda em Hono (não Fastify) — ou seja, essa dependência está morta e não protege nada. Não há limite de tentativas de senha, o que facilita força bruta. A Cloudflare já dá alguma proteção de borda, mas um rate limit de aplicação (ex: Cloudflare Rate Limiting Rules, ou um KV/Durable Object contando tentativas) seria mais robusto. **Não implementado — ver pendencias.md.**
- **Nenhum uso de SQL cru** (`$queryRaw`/`$executeRaw`) em todo o backend — tudo passa pelo Prisma parametrizado. Risco de SQL injection: baixo/nulo. ✅ Ponto positivo, sem ação necessária.

## 🟢 Bugs funcionais (não-segurança)

### 1. Filtro de área sempre retornava zero cursos — CORRIGIDO
**Onde:** Landing page ("Selecione sua área de atuação") e Catálogo (`src/app/pages/LandingPage.tsx`, `CatalogPage.tsx`)
**Problema:** os dois lugares usavam uma lista de áreas **mockada e hardcoded** (`AREAS` em `src/app/data/mockData.ts`: "Construção Civil", "Indústria", "Logística" etc., com ids em inglês tipo `"construction"`), completamente desconectada das áreas de verdade cadastradas no banco (`GET /areas`, que retorna "Tecnologia da Informação" e "Saúde e Segurança"). Resultado: clicar em qualquer área na Home ou selecionar qualquer área no filtro do Catálogo sempre mostrava "Nenhum curso encontrado" ou "0 cursos disponíveis" — mesmo quando existiam cursos naquela área de verdade.
**Correção:** os dois componentes agora buscam as áreas reais via `GET /areas` (mesma API que o formulário de cadastro já usava corretamente) em vez do mock. Testado ao vivo: clicar em "Tecnologia da Informação" mostra corretamente "0 cursos" (não tem curso cadastrado nessa área ainda) e "Saúde e Segurança" mostra os 2 cursos existentes.
**Nota pra vocês:** as áreas cadastradas hoje no banco ("Tecnologia da Informação", "Saúde e Segurança") são só o seed genérico de exemplo — não batem com as categorias de segurança do trabalho que a Home sugere visualmente (Construção Civil, Indústria, Elétrica etc.). Ver pendencias.md.

### 2. Compra de curso não redirecionava pra sala de aula — CORRIGIDO
**Onde:** `EnrollModal.tsx` (frontend) + `POST /payments/checkout` (backend)
**Problema:** depois de pagar, o backend retornava só o `orderId` (id do pedido), mas o frontend salvava esse valor como se fosse o `enrollmentId` (id da matrícula) — são registros diferentes em tabelas diferentes. Ao clicar "Começar agora" na tela de confirmação, o app tentava abrir a sala de aula com um ID de matrícula errado.
**Testado ao vivo:** comprei um curso de teste com cartão de crédito (mockado) via requisição direta — o pagamento foi aprovado e a matrícula foi criada certinho no banco, mas o ID retornado pro frontend nunca correspondia à matrícula de verdade.
**Correção:** o backend agora retorna o `enrollmentId` correto na resposta do checkout (tanto pra curso pago quanto pra curso gratuito), e o modal usa esse campo em vez do `orderId`.

### 3. Painel do aluno mostrava "0/4 módulos" fixo em todo curso, mesmo quando o curso tinha outra quantidade — CORRIGIDO
**Onde:** `src/app/pages/MyPanel.tsx`
**Problema:** o código pegava o número certo de módulos que a API já mandava (`e.modules`, `e.done`) e **substituía por um valor fixo "4"** (`modules: e.course?.modules || 4`, `done: ... Math.floor((e.progress/100)*4)`) — sobra de um mock antigo que nunca foi limpa. Testado ao vivo: um curso com 2 módulos reais aparecia como "0/4 módulos", e um curso com 0 módulos também aparecia como "0/4".
**Correção:** removida a substituição — o painel agora usa direto os números que a API já calcula corretamente.

### 4. Aba "Recomendados" do painel do aluno mostrava cursos fictícios, não os cursos reais — CORRIGIDO
**Onde:** `src/app/pages/MyPanel.tsx`
**Problema:** a aba "Recomendados" listava 4 cursos inventados do mock de dados (`COURSES` do `mockData.ts` — títulos como "CIPA", "NR-35: Trabalho em Altura" com preços diferentes dos reais), em vez de chamar o endpoint que já existe no backend pra isso (`GET /courses/recommended`). Não tinham nem clique associado — pelo menos não quebravam ao clicar, só mostravam informação falsa.
**Correção:** agora busca e mostra os cursos recomendados de verdade, vindos da API, filtrados pela área de atuação do aluno.

### 5. Painel B2B mostrava "50 vagas" fixo e um gráfico de status com números inventados — CORRIGIDO
**Onde:** `src/app/pages/B2BDashboard.tsx`
**Problema:** o cabeçalho do painel sempre mostrava "50 vagas" não importa quantos vouchers a empresa realmente comprou (`50 - vouchers.length` hardcoded); e o gráfico de pizza "Status da equipe" tinha valores fixos (`Certificados: 3, Em andamento: 2, Pendente: 1`), sem nenhuma relação com os funcionários reais.
**Correção:** os dois agora calculam a partir dos dados reais (`vouchers.length`, `employees.filter(...)`).
**Também corrigido:** o botão de copiar código do voucher não tinha nenhuma ação — agora copia o código pra área de transferência.
**Nota:** o resto do painel B2B tem vários pontos ainda decorativos/não conectados (busca de funcionário, distribuição de voucher por e-mail, gráfico mensal) — ver pendencias.md, não são bugs de um recurso que já funcionava, são recursos que nunca foram terminados.

### 6. Painel Admin mostrava "Rafael Souza" como se fosse o administrador logado — CORRIGIDO
**Onde:** `src/app/pages/admin/AdminPanel.tsx`
**Problema:** o cabeçalho do painel admin (nome + avatar no canto superior direito) tinha o nome **"Rafael Souza" fixo no código**, em vez do usuário realmente logado. Testado ao vivo logado como `admin@riscozero.com` ("riscØ Admin") — o painel mostrava "Rafael Souza" de qualquer forma. "Rafael Souza" é na verdade o nome padrão de emissor de certificado configurado em Configurações, não tem nada a ver com quem está logado — parece ter sido copiado de um mock durante o desenvolvimento e nunca atualizado pra usar o usuário de verdade.
**Correção:** agora mostra `user.name` de verdade.

### 7. Data fixa "Junho 2024" no Dashboard do admin — CORRIGIDO
**Onde:** `src/app/pages/admin/AdminDashboard.tsx`
**Problema:** o subtítulo do Dashboard sempre dizia "Visão geral da plataforma — Junho 2024", não importa a data real (hoje é agosto de 2026).
**Correção:** agora mostra o mês/ano atual calculado dinamicamente.

### 8. Receita mensal no admin sempre aparecia zerada — CORRIGIDO
**Onde:** `GET /admin/metrics` (admin.ts)
**Problema:** a consulta de receita filtrava pedidos com `status: 'completed'` — mas **nenhum lugar do sistema jamais marca um pedido com esse status** (o fluxo de pagamento real usa `'paid'`). Resultado: o gráfico "Receita mensal (R$)" na tela de Métricas do admin sempre mostrava zero, não importa quantas vendas reais acontecessem.
**Correção:** filtro trocado pra `status: 'paid'`. Testado ao vivo: depois do fix, a métrica passou a mostrar R$ 1.230 (soma real dos pedidos pagos de teste), antes mostrava R$ 0.

### 9. Gráfico "Divisão B2C vs B2B" no admin era 100% inventado — CORRIGIDO
**Onde:** `src/app/pages/admin/AdminMetrics.tsx`
**Problema:** sempre mostrava "B2C 62% / B2B 38%" fixo no código, sem nenhuma relação com pedidos reais.
**Correção:** agora calcula a proporção real a partir dos pedidos pagos (quantos têm `companyId` vs `userId`), vindos do `/admin/metrics`.

### 10. Aba "Cupons" do admin era 100% quebrada — nenhuma rota existia no backend — CORRIGIDO
**Onde:** admin.ts (backend) + `src/app/pages/admin/AdminCoupons.tsx`
**Problema:** a tela de Cupons no admin (listar, criar, excluir) chama `/coupons` e `/coupons/:id` — mas essas rotas **não existiam em lugar nenhum do backend**. Clicar em "Novo Cupom" ou abrir a aba sempre falhava (404). O único código relacionado a cupom no backend era a parte que *aplica* um cupom no checkout — mas nunca havia como criar um pelo painel.
**Correção:** implementei as 3 rotas que faltavam (`GET/POST /coupons`, `DELETE /coupons/:id`), protegidas por login de admin. Testado ao vivo: criei um cupom `TESTE20` (20% off) pela API, ele apareceu na listagem, e o checkout (`/orders/simulate`) aplicou o desconto corretamente (R$500 → R$400). Cupom de teste removido depois.
**Limitação que ficou:** o campo "Usos Máximos" no formulário é aceito mas **não é salvo nem aplicado como limite** — o banco de dados não tem uma coluna pra isso ainda (só existe `discount` e `validUntil` no modelo `Coupon`). Um cupom criado hoje pode ser usado quantas vezes quiser. Pra ter limite de uso de verdade, precisa de uma migração de banco adicionando `maxUses`/contador — não fiz isso agora porque mexe no schema de um banco já em produção, prefiro que vocês decidam. Documentado em pendencias.md.

---

## 🔒 Resumo dos testes de segurança

Como pedido, ao final rodei uma checagem mais ampla e sistemática, cobrindo as categorias clássicas de risco pra uma API + SPA como essa. A maioria dos achados graves já está detalhada nos itens 1–15 da seção 🔴 acima (encontrados durante o teste funcional, não numa etapa separada) — aqui vai o resumo por categoria, incluindo o que foi verificado e não teve problema.

| Categoria | Resultado |
|---|---|
| **Controle de acesso quebrado (autorização)** | 🔴 Achado grave — múltiplas rotas (`companies.ts`, `courses.ts`, `classroom.ts`) não checavam se o dado pedido pertencia a quem estava pedindo. Todos corrigidos (itens 6, 9, 10 e o bug de roteamento no item 14). |
| **Autenticação quebrada** | 🔴 Achado gravíssimo — cadastro público virava admin (item 1), login com Google forjável (item 2), senha de 1 caractere aceita (item 5). Todos corrigidos. |
| **Exposição de dados sensíveis** | 🔴 Achado grave — hash de senha vazando em 3 respostas (item 12), CPF exposto na validação pública de certificado (avaliado, é intencional — ver achados sem correção). Corrigido onde fazia sentido corrigir. |
| **Injeção (SQL, comando, etc.)** | ✅ Sem problema — 100% do banco é acessado via Prisma parametrizado, nenhum SQL cru em lugar nenhum do código. |
| **XSS / injeção de HTML** | ✅ Sem problema — único uso de `dangerouslySetInnerHTML` é do componente de gráfico (shadcn), alimentado só por config do desenvolvedor, nunca por dado de usuário. Certificados são gerados via `pdf-lib` (desenha PDF programaticamente, não interpreta HTML). |
| **Falsificação de pagamento / integridade de pedidos** | 🔴 Achado gravíssimo — 2 endpoints geravam vouchers reais sem cobrar nada (item 8), e os 2 webhooks de pagamento aceitavam confirmação forjada sem checar com o gateway de verdade (item 11). Todos corrigidos. |
| **Gestão de sessão (JWT)** | 🟡 Achado médio — tokens nunca expiravam (item 4, corrigido pra 30 dias). Segredo (`JWT_SECRET`) tinha fallback inseguro pra uma string fixa (item 3, corrigido pra falhar em vez de usar senha pública). |
| **CORS** | ✅ CORRIGIDO (auditoria SecSpec, ver seção abaixo) — `origin: '*'` restringido à lista real de domínios (`riscozero.pages.dev`, `riscoz.com.br`, previews de Pages, localhost de dev). |
| **Rate limiting / força bruta** | 🟡 Observação — continua sem limite de tentativas de login/cadastro na aplicação. As dependências mortas do Fastify (inclusive a de rate-limit) foram removidas do `package.json` na auditoria SecSpec — nunca chegaram a rodar, o servidor real sempre foi Hono. A Cloudflare dá alguma proteção de borda, mas não é a mesma coisa. Ver pendencias.md. |
| **Validação de entrada** | 🟡 Corrigido o caso mais grave (senha curta, item 5). Não fiz uma auditoria campo-a-campo de todo formulário (fora do escopo de tempo), mas o padrão observado é razoável (Prisma tipa os campos, TypeScript no meio do caminho). |
| **Configuração exposta / segredos no código** | 🟡 Observação — o `server/.env` já estava versionado no git (com um `JWT_SECRET` de desenvolvimento, não o de produção). Criei um `.gitignore` pro `server/` pra impedir isso daqui pra frente, mas o arquivo já commitado antes continua no histórico — risco baixo (é só o segredo de dev; o real fica só como Cloudflare Secret), mas o ideal é rodar `git rm --cached server/.env` no próximo commit. |
| **Isolamento entre clientes white-label** | ✅ Confirmado — o banco `riscozero-d1` é totalmente isolado do `safetrain-d1` (Workers, D1 e JWT_SECRET diferentes). Depois dos fixes de autorização, uma empresa cliente também não consegue mais ver dados de outra empresa dentro da mesma instância. |

**Contas e dados de teste:** todas as contas, empresas, vouchers, pedidos, cupons e módulos de curso que criei durante os testes foram removidos do banco de produção ao final. Só sobrou o admin real (`admin@riscozero.com`) e os dados originais do seed (TechCorp, NR-10, NR-35, os 2 planos B2B, as 2 áreas).

---

## 🔒 Auditoria SecSpec (`/opsx-verify-security`) — 2026-08-31

Segunda rodada de auditoria, desta vez seguindo a política declarada em `secspec.md` (framework SecSpec). A Fase 1 (estática) rodou completa; todos os achados foram corrigidos a pedido explícito ("pode corrigir tudo antes") antes de avançar pra Fase 2 (testes dinâmicos, que segue pendente — precisa de confirmação separada). Todas as correções abaixo foram testadas: `tsc --noEmit` no backend sem erros, build do frontend sem erros, e o backend/frontend já foram redeployados com elas.

### 16. Mass assignment em 6 grupos de rotas do admin — CORRIGIDO
**Onde:** `server/src/routes/admin.ts` (Áreas, Cursos, Seções, Módulos, Templates de certificado, Planos)
**Problema:** os endpoints de criar/editar passavam `await c.req.json()` inteiro pro Prisma (`data: body`), sem lista de campos permitidos. Não tinha um `role`/`isAdmin` explorável nesses modelos, mas qualquer campo novo do schema (ou um campo inesperado tipo `id`, `createdAt`) podia ser escrito por engano ou de propósito via requisição forjada.
**Correção:** criado um helper `pick(obj, keys)` e cada rota agora só aceita a lista explícita de campos que o formulário realmente edita.

### 17. Senha temporária de admin gerada com baixa entropia — CORRIGIDO
**Onde:** `POST /admin/users/:id/reset-password` (admin.ts)
**Problema:** a senha temporária era 6 dígitos vindos de `Math.random()` — nem criptograficamente seguro, nem espaço de busca suficiente (1 milhão de combinações, força bruta trivial na janela até o usuário trocar).
**Correção:** trocado por 12 caracteres alfanuméricos gerados com `crypto.getRandomValues()` (`server/src/utils/random.ts`, novo).

### 18. Aleatoriedade insegura em códigos de certificado e voucher — CORRIGIDO
**Onde:** `certificates.ts:64`, `classroom.ts:236`, `webhooks.ts:81`, `ecommerce.ts:138`
**Problema:** códigos de certificado e de voucher B2B eram gerados com `Math.random()` — previsível o suficiente pra, em teoria, alguém tentar adivinhar um código de voucher válido de outra empresa.
**Correção:** todos trocados pelos helpers `secureAlphanumeric`/`secureDigits` (Web Crypto API).

### 19. Upload de arquivo sem validação de tipo/tamanho — CORRIGIDO
**Onde:** `POST /admin/upload` (admin.ts)
**Problema:** aceitava qualquer arquivo, de qualquer tamanho, e usava a extensão do nome de arquivo enviado pelo cliente pra salvar (permitindo, por exemplo, subir um `.html`/`.svg` disfarçado de imagem).
**Correção:** validação por `Content-Type` real contra uma lista fixa (`image/png`, `image/jpeg`, `image/webp`), limite de 5MB, e nome de arquivo gerado com `secureAlphanumeric` (a extensão vem da lista permitida, nunca do nome enviado pelo cliente).

### 20. Vazamento de mensagem de erro interna pro cliente — CORRIGIDO
**Onde:** `DELETE /admin/courses/:id` e `POST /admin/certificate-templates/preview` (admin.ts)
**Problema:** o `catch` devolvia `error.message` direto na resposta HTTP — pode vazar detalhes de implementação (nome de tabela, biblioteca, caminho de arquivo) úteis pra um atacante mapear o sistema.
**Correção:** erro real logado só no servidor (`console.error`), resposta ao cliente com mensagem genérica.

### 21. Google Client Secret retornado em texto puro pro admin — CORRIGIDO
**Onde:** `GET /admin/settings` (admin.ts)
**Problema:** a rota devolvia `googleClientSecret` completo em toda consulta às configurações — o mesmo tipo de erro que o `gatewayToken` já evitava com um booleano `hasToken`.
**Correção:** agora devolve `hasGoogleClientSecret: !!settings.googleClientSecret`, sem o valor real. Ajustado também o `PUT /admin/settings` pra só sobrescrever o segredo quando um valor novo e não-vazio é enviado (senão, salvar qualquer outra configuração da página ia silenciosamente apagar o Google Client Secret já configurado — o mesmo cuidado que o `gatewayToken` já tinha). Frontend (`AdminSettings.tsx`) ajustado pra mostrar "******** (Client Secret já configurado)" em vez de tentar pré-preencher um valor que não existe mais na resposta.

### 22. CORS liberado pra qualquer origem — CORRIGIDO
**Onde:** `server/src/server.ts`
**Problema:** `cors({ origin: '*' })` — qualquer site na internet podia fazer requisições ao backend. Item já observado na auditoria anterior (item 179 do resumo), não corrigido na hora pra não travar os testes em andamento.
**Correção:** lista explícita de origens permitidas (`riscozero.pages.dev`, `riscoz.com.br`, `www.riscoz.com.br`, previews `*.riscozero.pages.dev`, `localhost:5173` pra dev). Testado ao vivo: origem `evil.com` não recebe mais `Access-Control-Allow-Origin`; as origens reais recebem normalmente.

### 23. Headers de segurança HTTP ausentes — CORRIGIDO
**Onde:** `server/src/server.ts`
**Problema:** nenhum header de proteção de borda (`X-Frame-Options`, `X-Content-Type-Options`, `Strict-Transport-Security`, etc.) era enviado.
**Correção:** middleware `secureHeaders()` do próprio Hono adicionado globalmente. Testado ao vivo: resposta agora inclui `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `Referrer-Policy: no-referrer`, entre outros.

### 24. Dependência do Hono com CVE de ReDoS conhecido — CORRIGIDO
**Onde:** `server/package.json`
**Problema:** `hono@4.12.27` tinha uma vulnerabilidade de ReDoS conhecida (CVE via `GHSA-8j4g-w8fx-2239`) especificamente no middleware de CORS — exatamente o middleware que este projeto usa.
**Correção:** atualizado pra `hono@4.13.5` (`npm audit` confirma 0 vulnerabilidades relacionadas ao Hono depois do update).

### 25. Dependências mortas do Fastify e do react-router — REMOVIDO
**Onde:** `server/package.json` (`fastify` + 6 pacotes `@fastify/*`) e `package.json` raiz (`react-router`)
**Problema:** o servidor real roda 100% em Hono — o Fastify nunca foi importado em lugar nenhum do código, só ficou como dependência morta desde uma versão anterior do projeto. Duas dessas dependências (`@fastify/jwt`, `@fastify/static`) tinham vulnerabilidades conhecidas (moderada e alta). O `react-router` no frontend também não tinha nenhum `import` real — a navegação da SPA é feita com estado React puro (`view`), não com rotas de URL.
**Correção:** todos removidos. `npm audit` no backend caiu de 12 pra 4 vulnerabilidades (as 4 restantes — `miniflare`, `sharp`, `undici`, `wrangler` — são só do toolchain de desenvolvimento do Wrangler, nunca rodam no Worker publicado; corrigi-las exigiria forçar um upgrade major do Wrangler com conflito de peer-dependency, então deixei registrado aqui em vez de arriscar quebrar o ambiente de deploy). No frontend, `npm audit` chegou a 0 vulnerabilidades (o `vite` também foi atualizado de 6.3.5 pra 6.4.3 dentro da mesma major, corrigindo 5 falhas do servidor de dev do Vite — que só roda localmente, nunca em produção).

---

## 🔒 Auditoria SecSpec — Fase 2 (testes dinâmicos, contra produção) — 2026-08-31

Autorizado explicitamente pelo usuário pra rodar direto contra produção (não existe ambiente de staging separado). Testado com 3 contas temporárias criadas pela própria API pública (2 alunos, 1 empresa) — todas removidas do banco ao final, junto com a única matrícula/pedido gerados durante os testes. Nenhuma cobrança real foi concluída (a única tentativa de checkout usou dados de cartão falsos e o gateway rejeitou, pedido ficou com status `failed`).

### 26. Qualquer aluno logado conseguia se matricular em curso pago sem pagar nada — CORRIGIDO (crítico)
**Onde:** `POST /enrollments` (classroom.ts)
**Problema:** esse endpoint criava a matrícula direto (`prisma.enrollment.create`) só checando se `courseId` foi enviado — nenhuma verificação de pagamento, pedido pago ou voucher. Testado ao vivo: com uma conta de aluno recém-criada, nunca paga, chamei `POST /enrollments` com o curso "NR-10 Básico" (R$150) e a matrícula foi criada normalmente, liberando acesso completo ao curso. Confirmei também que nenhuma tela do site chama esse endpoint — o fluxo real e correto é `POST /payments/checkout` (payments.ts), que só cria a matrícula depois de confirmar o pagamento (ou se o curso é gratuito).
**Impacto:** qualquer pessoa cadastrada podia liberar qualquer curso pago da plataforma de graça, sem passar pelo checkout nem pelo Mercado Pago.
**Correção:** endpoint removido (era órfão — zero chamadas no frontend, e o fluxo real já existia e já é seguro).

### 27. Endpoint de progresso da matrícula vazava o gabarito do quiz — CORRIGIDO
**Onde:** `GET /enrollments/:id/progress` (classroom.ts)
**Problema:** ao contrário de `GET /courses/:id` (que já mascarava o campo `questions` pra quem não é admin), esse endpoint devolvia o módulo do quiz completo, incluindo `correctIndex`/`correct` de cada pergunta, pra qualquer aluno matriculado — dava pra abrir a aba de rede do navegador e ver todas as respostas certas antes de tentar o quiz. Não achei um módulo de quiz real com conteúdo pra reproduzir isso ao vivo (os 2 cursos do seed ainda não têm módulos cadastrados), mas o código confirma o vazamento de forma inequívoca — é o mesmo padrão que `courses.ts` já tinha corrigido pra essa mesma relação.
**Correção:** adicionada a mesma sanitização — `correctIndex`/`correct` são removidos de `questions` antes de devolver a resposta. A correção do quiz continua 100% no backend (`POST /enrollments/:id/quiz`), então nada muda no comportamento real, só o que vaza no JSON.

### 28. Falta de rate limiting / bloqueio de força bruta — CONFIRMADO AO VIVO (já era 🟡 conhecido)
**Onde:** `POST /auth/login`
**Teste:** 6 tentativas seguidas de senha errada numa conta de teste, depois a senha certa — nenhum bloqueio, nenhum atraso, login normal na 7ª tentativa.
**Situação:** já estava documentado como observação na primeira auditoria (sem dependência de rate-limit de verdade rodando, já que era do Fastify morto). Confirmado ao vivo que o problema é real e seguirá em pendencias.md — mitigar isso bem exige Cloudflare Rate Limiting Rules (nível de conta/zona, fora do código) ou um contador por IP/e-mail no Worker.

### 29. Três endpoints derrubavam com 500 genérico em vez de validar o input — CORRIGIDO
**Onde:** `POST /orders/simulate` e `POST /orders/checkout` (ecommerce.ts), `POST /payments/checkout` (payments.ts), `GET /courses/:id` (courses.ts), e todas as rotas de `/enrollments/:id/*` (classroom.ts)
**Problema:** fuzzing simples — `planId` como array, corpo vazio, `:id` não-numérico (`/enrollments/abc/progress`) — derrubava essas rotas com "Internal Server Error" (o Prisma lança exceção ao receber um tipo inválido no `where`). Não vazava stack trace (o item 20 já tinha resolvido isso), mas é uma falha de robustez/validação de entrada, e um crash não tratado num Worker não é o tipo de coisa que se quer em produção.
**Correção:** validação de tipo (`Number.isInteger`) antes de qualquer consulta ao Prisma, devolvendo 400/404 normal em vez de 500. Testado ao vivo: os mesmos 3 payloads que derrubavam antes agora voltam com erro limpo.

### 30. Respostas autenticadas sem `Cache-Control` — CORRIGIDO (defesa em profundidade)
**Onde:** `server/src/middlewares/auth.ts`
**Problema:** nenhuma resposta de rota autenticada dizia explicitamente "não guarde isso em cache compartilhado" — dado pessoal (matrículas, certificados, progresso) ficava, em teoria, cacheável por um proxy/CDN intermediário caso um dia fosse configurado sem cuidado.
**Correção:** middleware `authenticate` agora seta `Cache-Control: no-store` em toda resposta autenticada. Não mexi nas rotas públicas (ex: `/uploads/:filename`, que serve imagem de capa de curso e deve continuar cacheável).

### Confirmado ao vivo, sem novo achado (fixes da Fase 1 seguraram)
- **IDOR entre contas de aluno:** aluno B tentou ler o progresso da matrícula do aluno A (`/enrollments/3/progress`) → `403 Access denied`.
- **IDOR entre empresas:** empresa de teste tentou ler vouchers, lista de funcionários e excluir funcionário da TechCorp (empresa real, id 1) → `403 Access denied` nos 3 casos.
- **Confusão de papel (role) no checkout B2B:** aluno tentou comprar plano B2B (`/orders/checkout`) → `403 Apenas empresas podem comprar vouchers`.
- **Mass assignment em `/auth/register`:** reconfirmado que `role: "admin"` no corpo continua virando `student`.
- **CORS ativo:** `Origin: https://evil.com` não recebe mais `Access-Control-Allow-Origin` (a correção do item 22 segura).

### Testado com a conta admin real (autorizada por você depois do relatório acima)

- **Mass assignment no admin, reconfirmado ao vivo:** criei uma Área via `POST /admin/areas` enviando campos extras (`id: 99999`, `extraField`) junto com os campos legítimos — a área foi criada com um `id` real gerado pelo banco (4), os campos extras foram ignorados. Removida logo em seguida (`DELETE /admin/areas/4`).
- **`permissions: null` = acesso total, confirmado ao vivo:** a conta admin real está com `permissions: null` no banco, e mesmo assim `GET /admin/areas` (que exige a permissão `view_areas`) respondeu `200`. Não é um bug introduzido agora — é assim que `requirePermission` sempre funcionou (só bloqueia se `permissions` existir e não incluir a permissão pedida). Do jeito que está, isso funciona como "admin raiz = todas as permissões", o que pode até ser intencional, mas vale uma decisão consciente sua: se a ideia é ter admins com permissão restrita de verdade, `requirePermission` precisa negar por padrão quando `permissions` for `null`, não liberar tudo.
- **`GET /admin/settings` reconfirmado sem vazamento:** resposta real veio como `{"hasToken":true,"googleClientId":"","hasGoogleClientSecret":false}` — sem o segredo em texto puro.
- **Upload malicioso rejeitado corretamente:** tentei subir um `.svg` com `<script>` embutido e um `.html` disfarçado de `.png` (Content-Type forjado) — os dois voltaram `400 Tipo de arquivo não permitido`, confirmando que a validação do item 19 usa o Content-Type real, não o nome do arquivo.

### 31. `/admin/upload` está completamente quebrado — nem upload legítimo funciona — NÃO CORRIGIDO (precisa de uma decisão sua)
**Onde:** `POST /admin/upload` (admin.ts) — `c.env.BUCKET.put(...)`
**Problema:** ao testar um PNG real e válido (Content-Type correto, dentro do limite de tamanho), o endpoint derrubou com `500 Internal Server Error`. Causa: o binding `BUCKET` (R2) nunca foi configurado — `server/wrangler.toml` só tem o binding do D1, não tem nenhuma seção `[[r2_buckets]]`. `c.env.BUCKET` é `undefined` em produção, então qualquer chamada (mesmo com um arquivo 100% válido) quebra. Confirmei que a causa raiz é mais funda ainda: `npx wrangler r2 bucket list` retorna `Please enable R2 through the Cloudflare Dashboard` — o R2 nem está habilitado nessa conta Cloudflare.
**Impacto:** não é uma falha de segurança (a validação de tipo/tamanho que corrigi no item 19 funciona perfeitamente pros casos que ela pega), é uma funcionalidade que nunca funcionou — hoje é impossível fazer upload de imagem de capa de curso ou template de certificado pelo painel admin, sempre vai dar erro genérico pro admin.
**Por que não corrigi sozinho:** habilitar R2 exige uma ação sua no Dashboard da Cloudflare (aceitar os termos do produto) — não dá pra fazer isso por CLI/API. Depois de habilitado, eu crio o bucket (`wrangler r2 bucket create`) e adiciono o binding no `wrangler.toml` — é rápido. Se preferir não usar R2, a alternativa é trocar o storage (ex: base64 direto no banco, só faz sentido pra imagens pequenas) — mas isso é uma decisão de arquitetura seu, não um "conserto" simples. Documentado aqui e em pendencias.md.

---

## 🧪 Teste de ponta a ponta: todos os fluxos de criação do admin + fluxo empresa → funcionário — 2026-08-31

A seu pedido, testei **todo** fluxo de criação do painel admin e **todo** o ciclo empresa-compra-voucher-funcionário, criando conteúdo real (não só chamadas isoladas) e passando um funcionário fictício pelo curso inteiro até o certificado. Usei a conta admin real que vocês criaram. Toda a estrutura de teste (área, curso, seção, 2 módulos, template, plano, cupom, empresa, 2 usuários, voucher, pedido, matrícula, certificado) foi removida do banco ao final — zero rastro.

### ✅ Fluxos de criação do admin — todos funcionando corretamente
Testei criar, e nos casos aplicáveis também listar/atualizar/excluir: **Área**, **Curso** (com `areaId`, `level`, `duration`, `price`, `validityMonths`, `published`), **Seção de curso**, **Módulo de vídeo**, **Módulo de quiz** (com perguntas reais, gabarito incluso), **Template de certificado** (e o vínculo `certificateTemplateId` no curso), **Plano B2B** e **Cupom**. Todos os endpoints aceitaram só os campos esperados (allowlist do item 16 segurando) e devolveram os dados certos. Também confirmei `GET /admin/analytics`, `GET /admin/users` (lista todos os usuários, sem vazar `password`) e `GET /admin/metrics` — todos `200`, sem regressão dos fixes anteriores.

### 32. `POST /b2b/orders/simulate` ignorava completamente o cupom informado — CORRIGIDO
**Onde:** `companyRoutes.post('/b2b/orders/simulate', ...)` (companies.ts)
**Problema:** recebia `couponCode` no corpo mas nunca usava a variável — sempre devolvia `discount: 0, coupon: null`, não importa o que fosse enviado. Testado ao vivo: simulei a compra do plano de teste com um cupom de 10% e a resposta ignorou o cupom (`{"planPrice":1,"discount":0,"finalPrice":1,"coupon":null}`).
**Impacto:** era só a tela de prévia de preço (não é a rota que cobra de verdade — `POST /orders/checkout` em ecommerce.ts já aplicava o cupom corretamente). Então não era uma falha de segurança, era a empresa ver um preço errado (mais caro do que ia pagar de verdade) na tela de simulação antes de comprar.
**Correção:** replicada a mesma lógica de `/orders/simulate` (ecommerce.ts) — busca o cupom, valida validade, calcula desconto. Testado ao vivo com um cupom de 15% sobre o Plano Básico B2B (R$500): resposta veio `{"planPrice":500,"discount":75,"finalPrice":425,...}`, correto.

### 33. Comprar um plano B2B não dá acesso a curso nenhum pro funcionário — achado de produto, não bug de código
**Onde:** modelo `Plan`/`Voucher` (schema.prisma) e o fluxo `/orders/checkout` → `/auth/register` com `voucherCode`
**O que testei:** criei um plano B2B de teste, uma empresa comprou ele de verdade (pagamento mockado, sem custo real — ver nota abaixo), recebi os 2 códigos de voucher gerados, cadastrei um "funcionário" com um desses códigos. O funcionário ficou corretamente vinculado à empresa (aparece na lista de funcionários do painel B2B) — mas `GET /users/me/enrollments` dele veio **vazio**. Ele não ganhou acesso a curso nenhum.
**Por quê:** olhando o schema, um `Plan` não tem `courseId` nenhum — ele só define `voucherCount` (quantos códigos a empresa recebe). Um `Voucher` também não tem `courseId` — ele só tem `companyId`, e o único efeito de resgatar um voucher no cadastro é virar `CompanyStudent` daquela empresa. Não existe, em nenhum lugar do código, um mecanismo que ligue "a empresa comprou X vouchers" a "o funcionário ganha acesso ao curso Y". Pra ter acesso a um curso, o funcionário (mesmo já vinculado à empresa) precisaria comprar individualmente pelo `/payments/checkout` — pagando de novo, do próprio bolso.
**Por que estou levantando isso como pendência, não corrigindo:** seu pedido descreveu o fluxo como "empresa dando seu código que comprou de algum curso pra funcionário" — o que sugere que o esperado é o voucher liberar um curso específico, não só uma "vaga" na empresa. Se for isso mesmo que vocês querem, a mudança é de schema (adicionar `courseId` opcional em `Plan` e propagar pra `Voucher`, e o cadastro com voucher criar a `Enrollment` automaticamente) — não é um ajuste de uma linha, é uma decisão de produto que prefiro alinhar com vocês antes de mexer no banco de produção. Se o modelo atual for intencional (empresa compra "assentos" e depois cada funcionário escolhe/paga seu próprio curso, ou existe algum outro mecanismo de catálogo B2B que eu não vi implementado ainda), me avisem que descarto essa pendência.

### ✅ Fluxo de LMS completo, testado de ponta a ponta com conteúdo real
Com o funcionário de teste, sem passar pelo problema acima (usei um curso gratuito à parte pra isolar o teste): comprei o curso (`/payments/checkout`, grátis), vi o progresso (`/enrollments/:id/progress` — **confirmei ao vivo, com um quiz de verdade, que o gabarito não vaza mais, fechando o item 27 com conteúdo real e não só leitura de código**), simulei assistir o vídeo (`/ping`), respondi o quiz certo (`/quiz` → `{"passed":true,"score":100}`), completei o curso (`/complete`) e o certificado foi gerado automaticamente. Validei o certificado na rota pública (`/validar/:code`), baixei o PDF (`/enrollments/:id/certificate` → `200`, `application/pdf`) e conferi que ele aparece certo na lista do admin (`/admin/certificates`, tipo `b2b`, empresa certa). Tudo funcionou sem nenhum erro.

**Nota sobre o pagamento testado:** usei `paymentMethod: "credit_card"` pra tudo. Descobri (lendo `mercadopago.ts`) que esse método é **100% simulado no código** — nunca chama a API real do Mercado Pago, sempre retorna aprovado na hora (`MP-CC-MOCK-...`). É proposital, comentado no próprio código ("Simulação do sucesso... ambiente Sandbox"), e é o mesmo mock que já estava documentado em pendencias.md ("Pagamento via cartão de crédito: sempre simulado como aprovado"). Ou seja, nenhum teste meu chegou perto de mexer com dinheiro de verdade ou com a API real do Mercado Pago — só PIX chama a API de verdade, e eu não testei PIX de propósito.

---

## 🤖 Análise verificada da segunda rodada de teste isolado (IA externa, sem acesso ao código) — 2026-09-01

Vocês rodaram o prompt de `qa-fluxos-riscozero/PROMPT-TESTE-DE-FLUXOS.md` numa ferramenta de IA isolada (com login de admin real e criando a própria conta de empresa). Ela produziu 12 relatórios `.md`. Como da vez anterior, não repassei os achados cegamente — conferi cada um contra o banco de produção e o código-fonte real antes de reportar. Todos os dados de teste que ela criou (3 empresas, 5 contas de usuário, 2 cursos, 1 área, 1 template, 2 planos, 1 cupom) já foram removidos do banco.

### 🔴 Achado que corrigi de interpretação — não é vazamento, é o mock já conhecido
O relatório de persona "cliente exigente" descreveu o gráfico "Conclusões por mês" do painel B2B como possível **"vazamento grave"** — uma empresa recém-criada, sem nenhum funcionário, via uma curva de progresso já desenhada, como se fosse dado de outra empresa. Fui direto no código (`B2BDashboard.tsx`) conferir: **não é vazamento de dado entre empresas**. O gráfico usa um array `CHART_MONTHLY` fixo, importado de `mockData.ts` — o mesmo dado decorativo é mostrado pra qualquer empresa, sempre, sem nenhuma chamada ao backend. É exatamente o mesmo problema já documentado desde a primeira auditoria (28/08): "Gráfico 'Conclusões por mês' usa dado 100% mockado". A redação dramática da persona fez parecer um problema de segurança novo — não é. Continua sendo só um gráfico enganoso, não um problema de isolamento entre empresas.

### 🟡 Contradição interna entre os relatórios — resolvida consultando o banco direto
Um relatório (fluxo B2B) afirmou que a compra do plano B2B **não foi concluída** ("instabilidades do agente automatizado"). Outro relatório (persona leigo), escrito depois, narrou a compra como concluída com sucesso. Confirmei no banco de produção: existiu uma tentativa que falhou (pedido com status `failed`) seguida de uma segunda tentativa que **funcionou de verdade** — pedido `paid`, 2 vouchers reais gerados (`VTC-9-...`). O relatório que disse "não completou" ficou desatualizado; a compra B2B funcionou. Isso é uma reconfirmação independente (terceira vez, contando a rodada anterior) de que o checkout com Cartão de Crédito mockado está estável.

### 🟡 Testado só até a metade: o vínculo funcionário-por-voucher não foi refeito
A IA nunca chegou a cadastrar um funcionário usando o código de voucher recebido — trocou pelo teste de um aluno comum (B2C) por limitação de tempo/estabilidade da própria ferramenta (o log dela mostra "subagentes crashando" repetidamente). Isso não é perda de cobertura real: esse exato fluxo (funcionário se cadastra com voucher → não ganha curso automático) eu já tinha testado e confirmado diretamente na rodada anterior — ver item 33 acima.

### 🟢 "Upload não dispara nem requisição de rede" — causa provável é a ferramenta de teste, não o site
Um relatório técnico registrou que clicar em enviar a imagem de capa não gerou nenhuma atividade de rede. Fui ver o componente (`AdminCourseEditor.tsx`): a função de upload tem uma guarda (`if (!files) return`) que só dispara a chamada à API se um arquivo de verdade foi selecionado. Ferramentas de automação de navegador costumam ter dificuldade real pra interagir com o seletor nativo de arquivo do sistema operacional — o mais provável é que nenhum arquivo tenha sido de fato anexado, então a função nunca chegou a tentar. O upload continua quebrado (falta do R2, item 31), mas por um motivo diferente do que esse relatório concluiu — e existe sim um `alert()` de erro no código pro caso de falha real (feio, mas não é silêncio total como foi relatado).

### ✅ Confirmado, sem novidade (já documentado antes desta rodada)
"Esqueci a senha" continua morto; "Buscar Funcionário" continua não validado contra dado real (só testaram com e-mail inexistente); upload de capa/template continua quebrado pelo R2; tela de Configurações não voltou a vazer o Google Client Secret (o fix de Fase 1 segura).

### 💡 Sugestões da rodada, que valem considerar (adicionadas em pendencias.md)
Falta de spinner de carregamento no checkout, PIX como método padrão nas telas de compra (arriscado especificamente pra quem for testar, já que chama a API real do gateway sem querer), falta de importação em massa (CSV) de funcionários pro painel B2B, e reforço do padrão já conhecido de copy/ícones genéricos ("cara de IA") também no painel logado, não só no site público.
