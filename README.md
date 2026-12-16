# ROUTEX

SaaS de otimização inteligente de entregas para motoboys e entregadores independentes.
PWA em React + TypeScript + Vite + Tailwind, com backend Supabase.

Documento de referência: **ROUTEX MVP — Requisitos Técnicos e Funcionais — v1.0**.

## Status do roadmap

| Etapa | Escopo | Status |
|---|---|---|
| 1 — Fundação | Repositório, React/TS/Tailwind, Supabase, identidade visual, PWA | Concluída |
| 2 — Pedidos e endereços | Cadastro individual/lote, geocodificação, GPS | **Em validação** (falta chave Google + Supabase) |
| 3 — Motor de otimização | Matriz, agrupamento, capacidade, prazos, sequência, justificativas | Pendente |
| 4 — Visualização | Mapa, cartões de viagem, navegação externa | Pendente |
| 5 — Persistência | Histórico, configurações, autenticação, RLS | Pendente (schema pronto) |
| 6 — Validação e publicação | Testes, Android/iOS, publicação | Pendente |

## Pré-requisitos

- Node.js 20.19+ (ou 22 LTS)
- Supabase CLI (para rodar o banco localmente e aplicar migrations)

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # preencha com o projeto Supabase de desenvolvimento
npm run dev
```

Scripts:

- `npm run dev` — servidor de desenvolvimento
- `npm run build` — checagem de tipos + build de produção (gera o Service Worker)
- `npm run preview` — serve o build (use para testar a instalação do PWA)
- `npm test` — testes automatizados (Vitest)
- `npm run typecheck` — somente checagem de tipos

## Banco de dados

As migrations ficam em `supabase/migrations/` e são a única forma de alterar o esquema
(diretriz 9). Para aplicar:

```bash
npx supabase link --project-ref <ref-do-projeto>
npx supabase db push
```

Desenvolvimento, homologação e produção devem ser **projetos Supabase separados**.

## Mapas e geocodificação

São usadas **duas chaves** do Google Maps Platform, com papéis diferentes:

| Chave | Onde fica | APIs | Restrição |
|---|---|---|---|
| Servidor | Secret `GOOGLE_MAPS_SERVER_KEY` da Edge Function `geocode` | Geocoding API | Sem exposição ao navegador |
| Navegador | `VITE_GOOGLE_MAPS_BROWSER_KEY` | Maps JavaScript API | HTTP referrer (domínio do app) |

```bash
npx supabase functions deploy geocode
npx supabase secrets set GOOGLE_MAPS_SERVER_KEY=... ALLOWED_ORIGINS=https://seu-dominio
```

Regras de validação de endereço (`src/features/geocoding/classify.ts`):

- Validado automaticamente só com **uma** correspondência precisa, na cidade/UF informadas e com o número conferindo.
- Várias correspondências, número não localizado ou correspondência parcial → o usuário escolhe/confirma.
- Nada encontrado, só bairro/cidade, ou só fora da cidade informada → bloqueado até corrigir.
- A análise só é liberada com a partida confirmada e **todos** os endereços validados.

Sem as chaves, o app funciona até a etapa de validação e mostra que o serviço não está configurado —
nenhum endereço é aceito sem geocodificação.

## Estrutura

```
src/
  components/   UI reutilizável e layout (navegação inferior no celular, lateral no desktop)
  pages/        Telas: Início, Nova análise, Histórico, Configurações, Perfil
  hooks/        Hooks de UI (ex.: status de conexão)
  lib/          Cliente Supabase, formatação pt-BR
supabase/
  migrations/   Esquema versionado com RLS
public/         Ícones e favicon do PWA
```

O motor de otimização (Etapa 3) será um módulo independente em `src/engine/`, sem
dependência de React nem do provedor de mapas (req. 4 e diretriz 2).

## Segurança

- O frontend usa somente a chave **anon** do Supabase; o isolamento é feito por RLS.
- Chaves de APIs de mapas ficam apenas em secrets das Edge Functions.
- O Service Worker armazena apenas arquivos estáticos: nenhuma resposta de API ou rota
  calculada é servida do cache.
