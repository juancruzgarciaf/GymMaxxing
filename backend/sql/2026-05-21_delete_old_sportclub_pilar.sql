DELETE FROM gimnasio
WHERE LOWER(nombre) = LOWER('SportClub Pilar')
  AND direccion = 'Av. Lagomarsino 905, Ruta 8 y Guido, Pilar, Buenos Aires'
  AND usuario_id IS NULL;
