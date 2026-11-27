# Inventario

Aplicación web interna para una empresa que vende repuestos: saber qué hay en stock, qué falta y qué pedir, con detalle y clasificación de productos. Monolito pnpm: **Angular** (SPA) + **NestJS** (API) + **MySQL**, servido como un único despliegue.

El análisis del Excel de inventario que originó el diseño está en [`docs/domain-analysis.md`](docs/domain-analysis.md).

## Módulos

Panel · Productos (filtros, detalle, precios con IGV y soles, precio por mayor, edición en lote, exportación Excel y lista de precios) · Categorías · Centros de costo · Movimientos (libro de stock) · Conteos físicos · Reposición (qué pedir y cuánto) · Importaciones (pedido → tránsito → recepción) · Proveedores · Equipos compatibles · Usuarios · Configuración (IGV).

## Requisitos

Node 22+, pnpm 11 (`corepack enable`), Docker (para MySQL).

## Puesta en marcha

```bash
pnpm install
cp .env.example .env          # cambia los secretos JWT
pnpm db:up                    # MySQL 8.4 en Docker
pnpm db:migrate               # crea las tablas
pnpm db:seed                  # admin inicial + categorías + equipos
pnpm db:import-excel          # opcional: carga data/inventory.xlsx
pnpm db:import-prices         # opcional: aplica data/Precios*.xlsx (precios, centros de costo, consignación)
pnpm db:seed-sample           # solo desarrollo, sin Excel: 52 productos de ejemplo (usar en lugar de db:import-excel)
pnpm db:seed-demo             # solo desarrollo: datos aleatorios para que todas las pantallas tengan información
pnpm dev                      # API http://localhost:3200 + web http://localhost:4300
```

`db:seed-demo` completa precios, costos, stock mínimo, ubicaciones y centros de costo faltantes, y crea proveedores, 4 importaciones (pedido, en tránsito, borrador, recibida), ventas recientes y un conteo físico. Es determinista y se niega a correr en producción o si ya hay datos demo; para repetirlo: `pnpm db:import-excel --reset && pnpm db:import-prices && pnpm db:seed-demo`.

Usuario inicial: el definido en `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (`.env`). Cámbiala desde _Mi cuenta_.

`pnpm db:import-excel [archivo] [--reset] [--dry-run] [--min-stock=N] [--snapshot=YYYY-MM-DD]` clasifica productos, consolida códigos repetidos y crea importaciones y movimientos. `pnpm db:import-prices [archivo] [--dry-run] [--create-missing]` actualiza precios y datos comerciales de los productos existentes. Los Excel están en `.gitignore`: nunca se versionan.

**Precios**: todo está en soles (S/). El precio base se guarda sin IGV; el IGV (18 %) se configura en _Configuración_ y de ahí sale el precio con IGV. En pantalla y en los Excel siempre se rotula "sin IGV" o "con IGV".

## Producción (monolito)

```bash
docker compose --profile app up -d --build   # MySQL + app en :3000
```

La imagen compila Angular y Nest; Nest sirve la SPA y la API (`/api`). Las migraciones se aplican al iniciar (`RUN_MIGRATIONS=true`). Para el primer usuario ejecuta dentro del contenedor `node dist/scripts/seed.js`. Detrás de HTTPS define `COOKIE_SECURE=true`.

## Calidad

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm --filter @inventory/api test:e2e     # requiere MySQL (usa la BD inventory_test)
```

## Arquitectura

- **API** (`apps/api`): arquitectura limpia por módulo (`domain` → `application` → `infrastructure`/`presentation`), casos de uso, puertos como clases abstractas, Drizzle ORM, validación con zod, transacciones con `UnitOfWork` y un único punto de cambio de stock (`StockLedger`).
- **Web** (`apps/web`): Angular standalone + signals, Tailwind 4, filtros sincronizados con la URL, sistema de diseño propio en `shared/ui`.
- **Seguridad**: JWT en cookies httpOnly SameSite=Strict, scrypt, roles (`ADMIN` hoy), rate limit en login, Helmet.
- **Trabajo con IA**: `CLAUDE.md` y `.claude/skills` describen convenciones y flujos (módulos, migraciones, UI, pruebas, git).

## Operación y despliegue

- **Almacenes**: cada empresa tiene un almacén "Principal" y puede crear más. El stock de un producto es la suma de sus almacenes; las transferencias registran una salida y una entrada y no cuentan como ventas ni compras en el panel. Los conteos físicos y las recepciones de importaciones se hacen sobre un almacén.
- **Código de barras**: cada producto puede tener uno (único por empresa). `GET /api/products/lookup?code=` resuelve un código escaneado o escrito.
- **Auditoría**: cada cambio hecho por un usuario queda registrado (quién, qué, cuándo; antes y después en precios, mínimos, IGV y usuarios). Módulo `audit`, solo administradores. Nunca se guardan contraseñas ni cuerpos de petición.
- **Plan de la empresa**: `config_inventory` define el límite de usuarios y de productos y el vencimiento de la suscripción; este API los aplica y avisa a los administradores antes de que venza.
- **Reintentos seguros**: los movimientos y transferencias aceptan `clientRequestId`; enviarlos dos veces registra uno solo (lo usa la app móvil sin conexión).
- **Documentación de la API**: `/api/docs` (activa en desarrollo; en producción solo con `ENABLE_API_DOCS=true`).
- **Logs y errores**: JSON por línea en producción (`LOG_FORMAT`), `x-request-id` en cada respuesta y reporte opcional a Sentry (`SENTRY_DSN`).
- **Respaldos y despliegue**: ver [`docs/backups.md`](docs/backups.md) y [`docs/deployment.md`](docs/deployment.md).
- **CI**: `.github/workflows/ci.yml` corre lint, tipos, pruebas (incluidas las e2e con MySQL) y build.