# Histórico
## v13
- Plano por porcentagem (50/30/20): grupos, categorias por grupo, renda = soma das receitas (supabase/003_plano.sql).
## v12
- Offline: app abre sem internet, lançamentos ficam na fila (IndexedDB) e sincronizam ao voltar; dados salvos de contas e lançamentos.
## v11
- Família: convidar, aceitar convite ao entrar, remover membros (supabase/002_familia.sql); criar conta.
- Editar lançamentos, navegar entre meses em Lançamentos; editar e excluir compras no cartão.
## v10
- Relatórios: resumo do mês, gráfico de 6 meses, despesas por categoria e exportação CSV.
## v9
- Metas: progresso, guardar/retirar e valor mensal necessário.
## v8.1
- Corrigido: campos opcionais vazios não são mais enviados como null (ideal_quantity, unit, etc.).
## v8
- Compras: listas, preço real, estoque doméstico com mínimo, entradas/saídas e reposição.
## v7
- Cartões de crédito: cartões, compras parceladas, faturas, limite e pagamento de fatura.
## v6.1
- A pagar: calendário mensal, navegação entre meses, contas parceladas (start_date, installments).
## v6
- Contas a pagar (recurring_bills): vencimentos, pagar gera despesa.
## v5
- Orçamento mensal por categoria (tabela budgets), com barra e alertas a 80% e 100%.
## v4.3
- Corrigido erro que impedia o app.js de rodar ($ declarado duas vezes).
## v4.2
- Corrigido: aba Lançamentos estava aninhada em Contas. Ícones PNG movidos para a raiz.
## v4.1
- Service worker sempre busca a versão mais nova (sem cache do navegador), atualiza e recarrega sozinho; botão Instalar app.
## v4
- Lançamentos (receitas e despesas), categorias padrão, saldo das contas = inicial + movimentos.
## v3.1
- App ajustado à tabela accounts existente (account_type, initial_balance_cents, active).
## v3 — Reconstrução
- Autenticação completa: login, "Esqueci a senha", "Definir nova senha", "Alterar senha", sair.
- Proteção do painel por vínculo familiar (owner/member).
- Módulo Contas / Saldos com RLS (supabase/001_contas.sql).
- Service worker rede-primeiro, ícone em assets/icon.svg.
