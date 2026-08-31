# Pendências, features não construídas e ideias — riscØ

Levantado durante o teste completo do site em 2026-08-28. Isso é uma lista pra vocês analisarem depois, não coisas que eu corrigi sozinho.

## 🚧 Não construído / incompleto

### Painel B2B (`B2BDashboard.tsx`) — vários pontos decorativos, não funcionais
- **Aba "Buscar Funcionário" é inteiramente fake.** Busca numa lista mockada (`ALL_STUDENTS` do `mockData.ts`), não nos usuários reais cadastrados — nunca vai encontrar ninguém de verdade. Os botões "Vincular"/"Desvincular" só mexem num estado local (`linkedIds`, que começa com IDs `[1,2,3,4,6]` hardcoded) e não chamam nenhuma API — não existe nem endpoint no backend pra "vincular um funcionário existente à empresa por e-mail" (hoje só dá pra entrar via voucher no cadastro). Pra essa aba funcionar de verdade precisa: (1) endpoint novo tipo `POST /companies/:id/link-student` que crie o `CompanyStudent`, e (2) trocar a busca fake pela API `/admin/users` ou uma busca pública por e-mail.
- **"Distribuir vouchers por e-mail" não envia nada.** O botão "Enviar" nem tem `onClick`. E mesmo o endpoint que existe (`POST /companies/:id/distribute`) é um stub que só retorna sucesso falso, sem mandar e-mail nenhum — nenhum serviço de e-mail está integrado no projeto.
- **Gráfico "Conclusões por mês"** usa dado 100% mockado (`CHART_MONTHLY` do `mockData.ts`), não estatística real por mês.
- **Botões "Exportar", "Cert." (download rápido na tabela) e "..." (menu de ações)** não têm `onClick` — decorativos.
- Corrigi separadamente (ver erros.md) os números que eram fixos/fake mas fáceis de calcular direito: "vagas" (era sempre "50"), o gráfico de pizza "Status da equipe" (eram números fixos 3/2/1) e o botão de copiar código do voucher (não copiava nada).

### Contas e navegação
- **Botão "Meu Painel" aparece igual pra conta de empresa.** Uma conta `role: "company"` também vê "Meu Painel" no menu, que leva pro dashboard de ALUNO (cursos/certificados pessoais) — sem sentido pra uma conta que só gerencia funcionários. Não trava nem dá erro, só é uma tela vazia sem propósito pra esse tipo de conta. Talvez faça mais sentido esconder "Meu Painel" do menu quando `role === "company"`, já que "Para Empresas" já leva pro painel certo.
- **"Esqueci a senha" no login não faz nada.** Botão sem `onClick` nenhum (`LoginPage.tsx:112`). Não existe fluxo de recuperação de senha no backend (nenhum endpoint tipo `/auth/forgot-password`). Testado ao vivo: clicar nele não muda nada na tela.
- **Sem navegação por URL (deep link).** O site inteiro roda com estado em memória (`view` no `App.tsx`), não com rotas de verdade — não dá pra compartilhar um link direto pra "/catalogo" ou "/login", recarregar a página sempre volta pra Home, e o botão voltar do navegador não funciona como esperado dentro do site. Pode ser intencional (é assim que o projeto começou, via Figma Make), mas vale saber que isso limita SEO e compartilhamento de links.

### Fluxo B2B: empresa compra plano → funcionário não ganha curso nenhum (achado importante, precisa de decisão)
- **Comprar um plano B2B só gera "vagas" na empresa, não acesso a curso.** Testei o fluxo inteiro de ponta a ponta (ver erros.md, item 33): empresa compra plano → recebe códigos de voucher → funcionário se cadastra com o código → funcionário fica vinculado à empresa, mas com **zero matrículas**. O modelo `Plan` e `Voucher` no banco não têm `courseId` — não existe like nenhum entre "quanto a empresa pagou" e "qual curso o funcionário pode acessar". Pra ter acesso, o funcionário precisaria pagar de novo, individualmente. Se a intenção é vender curso por curso pra empresas (o que o nome "voucher" sugere), isso precisa de uma mudança de schema (`courseId` em `Plan`, matrícula automática no cadastro com voucher) — decisão de produto, não fiz sozinho.
- ~~**`POST /b2b/orders/simulate` ignora o cupom informado.**~~ **Corrigido** (ver erros.md, item 32).

### Pagamentos
- **Gateway de pagamento real não configurado.** `SystemSettings.gatewayToken` está vazio nesta instância isolada da riscØ (esperado, é uma instância nova):
  - Pagamento via **cartão de crédito**: sempre simulado como aprovado (mock proposital no código, não bate numa API real).
  - Pagamento via **PIX**: tenta chamar a API real do Mercado Pago e falha (`Erro ao se comunicar com a API do Mercado Pago`), porque não há token válido.
  - Pra vender de verdade, alguém precisa gerar um Access Token do Mercado Pago (ou PagBank) e cadastrar em Admin > Configurações.
- **"PagBank" nunca foi implementado de verdade** — ver erros.md ("Achado, não corrigido"). Selecionar PagBank no admin não muda nada, o sistema sempre tenta usar Mercado Pago por baixo.
- **Cupons não têm limite real de uso.** Corrigi a funcionalidade básica (criar/listar/excluir — ver erros.md), mas o campo "Usos Máximos" do formulário não é salvo em lugar nenhum, porque o modelo `Coupon` no banco só tem `code`, `discount` e `validUntil`. Hoje um cupom pode ser usado infinitas vezes até alguém apagar ele manualmente. Precisa de uma migração de banco (`maxUses Int?` + contador de uso real) se vocês quiserem limite de verdade.
- **Nota Fiscal (NF-e)** — o código só tem `console.log('[NF-e Trigger] Emitindo Nota Fiscal...')`, não emite nada de verdade. Puramente decorativo/placeholder.

### Infraestrutura / login social
- **R2 Bucket não configurado para riscozero-api — CONFIRMADO quebrado ao vivo.** Testei `POST /admin/upload` logado como admin: retorna `500 Internal Server Error`. O código de upload (imagens de curso, templates de certificado) usa `c.env.BUCKET`, mas o `wrangler.toml` do riscozero-api não tem nenhum binding de R2.
  **Ação necessária (só você consegue fazer, é uma tela de billing/termos):** entrar no painel da Cloudflare → **R2** → ativar o R2 pra essa conta (tem camada gratuita generosa, mas a Cloudflare exige habilitar manualmente na primeira vez — não dá pra fazer via API/CLI). Depois disso avise que eu crio o bucket (`wrangler r2 bucket create riscozero-uploads`), adiciono o binding no `wrangler.toml` e reimplanto.
- **Login com Google** — desativado agora por segurança (ver erros.md, item 2). Pra reativar de verdade precisa: (1) criar um OAuth Client ID real no Google Cloud Console pra `riscoz.com.br`, (2) implementar verificação de assinatura do token (JWKS do Google) no backend antes de confiar no e-mail.
- **`server/.env` está versionado no git.** Criei um `.gitignore` pro `server/` (não existia nenhum), mas o arquivo `server/.env` já estava commitado antes disso — o `.gitignore` só impede mudanças FUTURAS de serem versionadas, não remove o que já está no histórico. O valor lá dentro é só um segredo de desenvolvimento local (`super-secret-jwt-key-safetrain`), não o de produção (esse fica seguro, só como Cloudflare Secret) — risco baixo, mas o ideal é rodar `git rm --cached server/.env` no próximo commit.

### Conteúdo e dados
- **Áreas cadastradas não batem com as categorias mostradas na Home.** O banco só tem "Tecnologia da Informação" e "Saúde e Segurança" (seed genérico), mas a Home sempre sugeriu visualmente categorias de segurança do trabalho: Construção Civil, Indústria, Logística, Saúde, Elétrica, Química. Agora que o filtro busca as áreas reais (ver erros.md), essas categorias "bonitas" da Home viraram só as duas do seed. Sugestão: cadastrar pelo Admin > Áreas de Atuação as áreas de verdade que fazem sentido pro catálogo de cursos NR de vocês — Home e Catálogo passam a refletir isso automaticamente.
- **"Horas estudadas" no Meu Painel é um número fixo falso.** Mostra sempre "28h" pra qualquer usuário (`MyPanel.tsx:88`, hardcoded), mesmo pra uma conta nova sem nenhuma aula assistida. O dado real existe no banco (`ScreenTimeLog.timeSpent` por matrícula), só não foi somado/exibido de verdade ainda.
- **Cursos sem nenhum módulo cadastrado podem gerar "NaN%" de progresso.** Hoje NR-10 e NR-35 têm 0 módulos reais (os que criei pra testar o fluxo completo foram removidos na limpeza final). O cálculo em `POST /enrollments/:id/complete` faz `logs.length / curso._count.modules * 100` — com 0 módulos isso é divisão por zero. Na prática um aluno não consegue chegar nesse ponto sem módulo pra interagir, mas vale adicionar conteúdo real aos cursos antes de vender, e/ou tratar esse caso no código.

## 💡 Ideias / sugestões

- **Rate limiting em login/registro.** Hoje não existe (ver erros.md). Cloudflare tem "Rate Limiting Rules" configurável direto no painel sem mexer em código, aplicando por IP em `/auth/login` — seria a forma mais rápida de mitigar força bruta.
- **Mascarar o CPF na validação pública de certificado** (`/validar/:code`). Hoje mostra o CPF completo pra qualquer um que tenha o código do certificado. Considerar mostrar só os 3 últimos dígitos, já que nome + curso + data já bastam pra confirmar autenticidade na maioria dos casos de uso (RH conferindo, por exemplo).
- **Voucher code namespacing por marca.** Os vouchers gerados usam prefixo `VTC-` fixo (ex: `VTC-2026-XXXXX`) — como cada branch/cliente (SafeTrain, riscØ, futuros) roda um banco isolado, isso não causa colisão real hoje, mas se dados forem migrados/consolidados entre marcas um dia, vale revisar.
- ~~**CORS aberto (`origin: '*'`)** no backend inteiro.~~ **Resolvido na auditoria SecSpec (ver erros.md, item 22)** — restrito a `riscozero.pages.dev`, `riscoz.com.br` e previews do Pages.
- **Admin sem `permissions` configurado tem acesso total, não acesso nenhum.** Achado confirmado ao vivo na auditoria SecSpec (ver erros.md, item da Fase 2 com a conta real): `requirePermission('x')` só bloqueia quando `user.permissions` existe e não inclui `'x'` — um admin com `permissions: null` (o padrão hoje, inclusive da conta real) passa em qualquer checagem de permissão. Funciona como "admin raiz = tudo liberado", o que pode ser exatamente o que vocês querem pro admin principal — mas se a ideia for ter admins com acesso restrito de verdade no futuro (ex: um admin que só pode ver certificados, não mexer em configurações), o comportamento de negar por padrão quando `permissions` for `null` precisa ser decidido e ajustado antes de criar esse tipo de conta.

## ⏳ Testado mas não totalmente verificável nesta sessão

- Fluxo de pagamento PIX de ponta a ponta (não dá pra confirmar a UI real do QR Code sem um Mercado Pago configurado de verdade).
- Upload de imagem no admin (provavelmente quebrado — ver "R2 Bucket não configurado" acima).
