# Despliegue

La aplicación es un solo contenedor (API NestJS que también sirve la web) más MySQL. Necesita además un
`config_inventory` accesible por red, porque ahí vive la configuración de cada empresa.

## Antes de empezar

| Variable | Qué hace |
| --- | --- |
| `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` | Claves largas y aleatorias. No uses `inventory` ni `root`. |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Mínimo 32 caracteres. Genera con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. |
| `COOKIE_SECURE` | `true` siempre que haya HTTPS (producción). Con `false` las sesiones viajan sin cifrar. |
| `TRUST_PROXY` | `1` detrás de Caddy o nginx. Sin esto todos los usuarios parecen venir de la misma IP y el límite de intentos de acceso los afecta a todos juntos. |
| `CONFIG_SERVICE_URL` | URL de `config_inventory` **vista desde el contenedor** (no `localhost`). |
| `CONFIG_SERVICE_KEY` | Debe ser igual a `SERVICE_API_KEY` de `config_inventory`. |
| `INTERNAL_API_KEY` | Debe ser igual a `INVENTORY_INTERNAL_KEY` de `config_inventory`. |
| `SENTRY_DSN` | Opcional. Si lo defines, los errores 500 se envían a Sentry sin cookies ni cuerpos de petición. |
| `LOG_FORMAT` | `json` (por defecto en producción) o `text`. |
| `ENABLE_API_DOCS` | `true` publica la documentación OpenAPI en `/api/docs`. Déjala apagada en producción salvo que la protejas. |

## Primer arranque

```bash
cp .env.example .env     # completa los valores de arriba
docker compose --profile app up -d --build
docker compose exec app node dist/scripts/seed.js     # solo para la empresa con id 1
```

Las migraciones se aplican solas al iniciar (`RUN_MIGRATIONS=true`). Las empresas nuevas y su primer
administrador se crean desde `config_inventory`.

La base de datos solo escucha en `127.0.0.1` y la aplicación en `127.0.0.1:3000` (`APP_BIND`). Publica la
aplicación con un proxy inverso con HTTPS.

## HTTPS con Caddy

```caddyfile
inventario.tu-dominio.com {
    reverse_proxy 127.0.0.1:3000
}
```

Caddy obtiene y renueva el certificado solo. Con esto activo: `COOKIE_SECURE=true` y `TRUST_PROXY=1`.

## Lista de verificación

**Staging**

- [ ] Base de datos y claves distintas a las de producción.
- [ ] `ENABLE_API_DOCS=true` si quieres probar la API con la documentación.
- [ ] Una empresa de prueba creada desde `config_inventory`.

**Producción**

- [ ] `COOKIE_SECURE=true`, `TRUST_PROXY=1`, HTTPS funcionando.
- [ ] Contraseñas de MySQL cambiadas y puerto 3306 no expuesto fuera de la máquina.
- [ ] Las tres claves compartidas con `config_inventory` coinciden (si no, la app responde 503 al iniciar sesión).
- [ ] Respaldo diario activo, copia fuera de la máquina y una restauración probada (`docs/backups.md`).
- [ ] `SENTRY_DSN` definido y alerta de errores configurada.
- [ ] Monitoreo externo (UptimeRobot o similar) sobre `GET /api/health`.
- [ ] `docker compose logs app` sin errores tras el primer inicio.

## Actualizar

```bash
git pull
docker compose --profile app up -d --build
```

Haz un respaldo manual antes de actualizar si la versión trae migraciones nuevas
(`docker compose run --rm --no-deps backup sh /scripts/backup.sh`).

## Rotar claves

Cambia el valor en **ambos** proyectos y reinicia ambos servicios. Cambiar `JWT_*` cierra todas las sesiones.
