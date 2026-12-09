/* =====================================================================
   MSC RBAC · 005 · Formatos de respaldo de las excepciones
   Entrevista con el profesor (EVA 3, pregunta 7): el respaldo puede ser un
   correo de Outlook (.msg), PDF, Word o una imagen (pantallazo), y se pueden
   mezclar. El tamaño máximo sigue siendo 5 MB por archivo (ERR-10, CP-30).
   Una excepción puede tener varios adjuntos: cada uno es una fila.
   ===================================================================== */
USE SecurityNetDemo;
GO
ALTER TABLE rbac.adjunto_auditoria DROP CONSTRAINT ck_adjunto_tipo;
GO
ALTER TABLE rbac.adjunto_auditoria ADD CONSTRAINT ck_adjunto_tipo CHECK (tipo_contenido IN (
    'application/pdf',
    'image/png',
    'image/jpeg',
    'application/vnd.ms-outlook',                                                -- .msg
    'application/msword',                                                        -- .doc
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'    -- .docx
));
GO
