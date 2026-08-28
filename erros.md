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
| **CORS** | 🟡 Observação — `origin: '*'` liberado pra qualquer site. Como a autenticação é via header `Authorization` (não cookie), o risco prático é baixo, mas o ideal é restringir aos domínios reais do site quando o `riscoz.com.br` estiver no ar. Não mudei agora porque restringir cedo demais podia travar o próprio teste. |
| **Rate limiting / força bruta** | 🟡 Observação — não existe limite de tentativas de login/cadastro na aplicação (a dependência de rate-limit no `package.json` é do Fastify, mas o servidor real roda em Hono — morta). A Cloudflare dá alguma proteção de borda, mas não é a mesma coisa. Ver pendencias.md. |
| **Validação de entrada** | 🟡 Corrigido o caso mais grave (senha curta, item 5). Não fiz uma auditoria campo-a-campo de todo formulário (fora do escopo de tempo), mas o padrão observado é razoável (Prisma tipa os campos, TypeScript no meio do caminho). |
| **Configuração exposta / segredos no código** | 🟡 Observação — o `server/.env` já estava versionado no git (com um `JWT_SECRET` de desenvolvimento, não o de produção). Criei um `.gitignore` pro `server/` pra impedir isso daqui pra frente, mas o arquivo já commitado antes continua no histórico — risco baixo (é só o segredo de dev; o real fica só como Cloudflare Secret), mas o ideal é rodar `git rm --cached server/.env` no próximo commit. |
| **Isolamento entre clientes white-label** | ✅ Confirmado — o banco `riscozero-d1` é totalmente isolado do `safetrain-d1` (Workers, D1 e JWT_SECRET diferentes). Depois dos fixes de autorização, uma empresa cliente também não consegue mais ver dados de outra empresa dentro da mesma instância. |

**Contas e dados de teste:** todas as contas, empresas, vouchers, pedidos, cupons e módulos de curso que criei durante os testes foram removidos do banco de produção ao final. Só sobrou o admin real (`admin@riscozero.com`) e os dados originais do seed (TechCorp, NR-10, NR-35, os 2 planos B2B, as 2 áreas).
