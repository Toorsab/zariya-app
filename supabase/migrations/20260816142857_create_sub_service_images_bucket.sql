INSERT INTO storage.buckets (id, name, public)
VALUES ('sub-service-images', 'sub-service-images', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "sub_service_images_select_public"
ON storage.objects FOR SELECT
USING (bucket_id = 'sub-service-images');

CREATE POLICY "sub_service_images_insert_auth"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'sub-service-images' AND auth.role() = 'authenticated');

CREATE POLICY "sub_service_images_update_auth"
ON storage.objects FOR UPDATE
USING (bucket_id = 'sub-service-images' AND auth.role() = 'authenticated');

CREATE POLICY "sub_service_images_delete_auth"
ON storage.objects FOR DELETE
USING (bucket_id = 'sub-service-images' AND auth.role() = 'authenticated');
