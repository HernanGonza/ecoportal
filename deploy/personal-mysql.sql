-- Usuario de solo lectura del portal en la base de Personal (MySQL 8). No crea ni modifica tablas.
-- Antes de ejecutar: reemplazar <generar> por una clave larga sin caracteres especiales (va dentro de una URL):
--   openssl rand -base64 36 | tr -d '/+=\n'
-- '172.%' limita el usuario a las redes de Docker del mismo servidor.
CREATE USER 'ecoportal'@'172.%' IDENTIFIED BY '<generar>';
GRANT SELECT (id, email, firstName, lastName, isActive, dni, functionAreaId) ON rrhh_personal.employee TO 'ecoportal'@'172.%';
GRANT SELECT (id, name) ON rrhh_personal.function_area TO 'ecoportal'@'172.%';
GRANT SELECT (employeeId, passwordHash) ON rrhh_personal.`user` TO 'ecoportal'@'172.%';
-- Vuelta atrás:  DROP USER 'ecoportal'@'172.%';
