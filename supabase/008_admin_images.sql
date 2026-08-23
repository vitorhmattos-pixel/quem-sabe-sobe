-- ============================================================
-- Quem Sabe, Sobe — Admin v0.3: Imagens + Storage
-- Execute após 006_admin_v01.sql e 007_admin_anagrams.sql.
-- ============================================================

-- Metadados das imagens: somente administradores podem alterar.
DROP POLICY IF EXISTS admin_images_insert ON public.images;
CREATE POLICY admin_images_insert
ON public.images
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS admin_images_update ON public.images;
CREATE POLICY admin_images_update
ON public.images
FOR UPDATE
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS admin_images_delete ON public.images;
CREATE POLICY admin_images_delete
ON public.images
FOR DELETE
TO authenticated
USING (public.is_admin());

CREATE INDEX IF NOT EXISTS images_admin_active_idx ON public.images(active);
CREATE INDEX IF NOT EXISTS images_admin_category_idx ON public.images(category);
CREATE INDEX IF NOT EXISTS images_admin_difficulty_idx ON public.images(difficulty);
CREATE INDEX IF NOT EXISTS images_admin_answer_idx ON public.images(answer);
CREATE INDEX IF NOT EXISTS images_admin_storage_path_idx ON public.images(storage_path);

-- Garante o bucket usado pelo jogo e pelo painel.
INSERT INTO storage.buckets(id, name, public)
VALUES ('game-images', 'game-images', true)
ON CONFLICT(id) DO UPDATE SET public = true;

-- Upload/alteração/remoção de objetos somente por administradores.
-- Os arquivos administrativos ficam em images/admin/..., mas a política
-- aceita qualquer objeto sob images/ para também permitir manutenção futura.
DROP POLICY IF EXISTS admin_game_images_insert ON storage.objects;
CREATE POLICY admin_game_images_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'game-images'
  AND public.is_admin()
  AND (storage.foldername(name))[1] = 'images'
);

DROP POLICY IF EXISTS admin_game_images_update ON storage.objects;
CREATE POLICY admin_game_images_update
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'game-images'
  AND public.is_admin()
)
WITH CHECK (
  bucket_id = 'game-images'
  AND public.is_admin()
  AND (storage.foldername(name))[1] = 'images'
);

DROP POLICY IF EXISTS admin_game_images_delete ON storage.objects;
CREATE POLICY admin_game_images_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'game-images'
  AND public.is_admin()
);

-- O bucket é público para leitura porque a tela principal precisa exibir
-- as imagens sem uma URL assinada por item.
