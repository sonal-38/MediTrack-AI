-- Migration 009: Private Supabase Storage buckets and owner-scoped object policies
-- All buckets are private (public = false). Permanent public URLs are never enabled.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'medical-documents',
    'medical-documents',
    FALSE,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET
    public = FALSE,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'health-reports',
    'health-reports',
    FALSE,
    10485760,
    ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET
    public = FALSE,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Restrict reads, uploads, updates, and deletes to user-scoped folders:
-- <user_id>/<document_or_report_id>/<filename>
DROP POLICY IF EXISTS private_storage_select_own ON storage.objects;
CREATE POLICY private_storage_select_own ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id IN ('medical-documents', 'health-reports')
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND array_length(storage.foldername(name), 1) >= 2
    );

DROP POLICY IF EXISTS private_storage_insert_own ON storage.objects;
CREATE POLICY private_storage_insert_own ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id IN ('medical-documents', 'health-reports')
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND array_length(storage.foldername(name), 1) >= 2
    );

DROP POLICY IF EXISTS private_storage_update_own ON storage.objects;
CREATE POLICY private_storage_update_own ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        bucket_id IN ('medical-documents', 'health-reports')
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND array_length(storage.foldername(name), 1) >= 2
    )
    WITH CHECK (
        bucket_id IN ('medical-documents', 'health-reports')
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND array_length(storage.foldername(name), 1) >= 2
    );

DROP POLICY IF EXISTS private_storage_delete_own ON storage.objects;
CREATE POLICY private_storage_delete_own ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id IN ('medical-documents', 'health-reports')
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND array_length(storage.foldername(name), 1) >= 2
    );
