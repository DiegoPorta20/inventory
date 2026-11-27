# Respaldos

El servicio `backup` de `docker-compose.yml` guarda un volcado comprimido de la base de datos cada
`BACKUP_INTERVAL_HOURS` (24 por defecto) en el volumen `backups` y conserva los últimos
`BACKUP_RETENTION_DAYS` días (14 por defecto). Cada archivo se verifica antes de guardarse: si el volcado
quedó incompleto se descarta y el error aparece en los logs del contenedor.

```bash
docker compose --profile app up -d       # levanta MySQL, la app y el respaldo
docker compose logs -f backup             # ver los respaldos
docker compose run --rm --no-deps backup sh /scripts/backup.sh   # un respaldo ahora mismo
```

## Un respaldo en el mismo disco no es un respaldo

El volumen `backups` vive en la misma máquina que la base de datos. Copia los archivos a otro lugar
(otro servidor, almacenamiento en la nube) al menos una vez al día:

```bash
# Ver dónde está el volumen y copiarlo con rclone, rsync, scp, etc.
docker run --rm -v inventory_backups:/backups -v "$PWD":/out alpine \
  sh -c 'cp /backups/*.sql.gz /out/'
```

## Restaurar

Restaura siempre primero en una base **nueva**, revisa los datos y recién entonces cambia la aplicación a esa base.

```bash
docker compose exec mysql mysql -uroot -p"$MYSQL_ROOT_PASSWORD" \
  -e "CREATE DATABASE inventory_restore CHARACTER SET utf8mb4"

docker compose run --rm --no-deps \
  -e MYSQL_USER=root -e MYSQL_PASSWORD="$MYSQL_ROOT_PASSWORD" \
  backup sh /scripts/restore.sh /backups/inventory-20260101-030000.sql.gz inventory_restore
```

Para volver a usar esa base, cambia `MYSQL_DATABASE` en `.env` y reinicia la aplicación.

## Prueba de restauración

Un respaldo que nunca se restauró no está probado. Haz la restauración de arriba al menos una vez al mes y
comprueba que la aplicación abre y que los conteos de productos coinciden.

## Qué incluye

Solo la base `inventory` (productos, movimientos, usuarios, auditoría, configuración por empresa). La
configuración de cada empresa (marca, módulos, planes y pagos) vive en la base de `config_inventory` y se
respalda con su propio procedimiento (ver `docs/deployment.md` de ese proyecto).
