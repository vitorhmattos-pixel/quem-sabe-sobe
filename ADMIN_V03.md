# Admin v0.3 — Imagens

Esta versão adiciona a administração completa do conteúdo visual da Rodada 1.

## Rota

`/admin/images`

## Funcionalidades

- listar imagens com preview real do Supabase Storage;
- pesquisar por resposta, categoria ou caminho do arquivo;
- filtrar por categoria, dificuldade e status;
- criar uma imagem com upload direto para o bucket `game-images`;
- editar resposta, categoria, dificuldade e status;
- substituir o arquivo de uma imagem existente;
- duplicar um registro sem copiar os bytes do arquivo;
- ativar/desativar;
- excluir conteúdo nunca usado em uma partida;
- ao excluir o último registro que referencia um arquivo, remover também o objeto do Storage.

## Upload

Novos arquivos são gravados em:

`game-images/images/admin/<uuid>-<nome-do-arquivo>`

O frontend aceita somente MIME de imagem e limita o arquivo a 8 MB.

## Segurança

A migration `008_admin_images.sql` adiciona RLS de escrita em `public.images` e policies em `storage.objects`. Somente usuários presentes em `public.admin_users` podem criar, alterar ou remover conteúdo.

## Instalação

Execute `supabase/008_admin_images.sql` uma vez no SQL Editor e depois abra `/admin/images`.
