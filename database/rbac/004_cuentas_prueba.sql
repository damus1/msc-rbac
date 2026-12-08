/* Cuentas de prueba para el ambiente de desarrollo (T-10).
   Contraseña de todas: Puerto.Seguro.2026 (la misma del portal simulado).
   Solo se guarda el hash, nunca la contraseña (RI-09). */
INSERT rbac.cuenta (id_colaborador, nombre_usuario, hash_contrasena, rol, estado)
SELECT c.id_colaborador, v.usuario, v.hash, v.rol, 'ACTIVA'
FROM (VALUES
    ('rsalas',  'ADMINISTRADOR_TI', 'AQAAAAIAAYagAAAAEGJ6yDxxpQdVJ5HmpIcLEZ/2wS437EgUF4JB8ww6n85pzRBZBR1lF2ru2ix1cwH1Iw=='),
    ('ctorres', 'ADMINISTRADOR_TI', 'AQAAAAIAAYagAAAAEMfxJaJGP+GCS3iRUot1ZeYO+KiNb1k8B/ZaMpN61lCAI6sihOi6xI0PSu4hK/B2kw=='),
    ('lrojas',  'COLABORADOR',      'AQAAAAIAAYagAAAAEEIByW7AqxqVLRnSEXVNOl46CcAWhsoEVzsOkrpfk3jHyOcqYztmjJgnD5yRltADvw=='),
    ('mgarcia', 'COLABORADOR',      'AQAAAAIAAYagAAAAEA5C427BmlM7+obh/BaG26c/c/fLnVayp1kKbGsSMsL/tRDv6nbwvaTdVVYo/s+zCg=='),
    ('jperez',  'COLABORADOR',      'AQAAAAIAAYagAAAAEN1ci/3Su3Z/2jMPqVo+MX7DhCbU4QxluaGGjbaRQkHI/7L5ZKB1Gk1sakTPfxsjrw==')
) AS v(usuario, rol, hash)
JOIN rbac.colaborador c ON c.dc_usuario = v.usuario;