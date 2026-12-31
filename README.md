# IREN Sur CX360

Estado del proceso (v2.12): Plan, procedimientos, cronograma, pruebas y cumplimiento del Alcance en una sola pantalla, con fuente, responsable y lo que falta. Lógica en `site/process-core.cjs` y vistas en `site/process-ui.js`. Es una lectura interna: no califica incumplimiento contractual ni libera pruebas. Ver [estado de implementación](docs/ESTADO_IMPLEMENTACION.md).

Aconex y pendientes (v2.11): quién debe responder y hasta cuándo, defectos notificados (NOD), alertas tempranas, avisos y resultados de prueba, cronograma aceptado, equipo designado e índice de correos, desde el registro privado. CX360 no consulta ni escribe en Aconex. Ver [estado de implementación](docs/ESTADO_IMPLEMENTACION.md).

Control documental (v2.9): inventario privado con huellas digitales, pendientes de lectura y discrepancias; contadores independientes de subsanación técnica y cierre ACC. Ver [control documental](docs/CONTROL_DOCUMENTAL.md) y [continuidad](AGENTS.md).

Control privado del comisionamiento del Hospital de Contingencia IREN Sur. Versión 2 para piloto y activación; no implica aceptación de operación de campo ni autoriza energización.

Titular declarado y administrador designado: Ing. José Rafael Zeña Peche, especialista IIEE y líder de comisionamiento por ANIN, jose.zena.p@uni.pe. Designación no equivale a cuenta autenticada, custodia institucional o decisión contractual. Nómina adicional pendiente; no se enviaron invitaciones.

Leer [estado verificado](docs/ESTADO_IMPLEMENTACION.md), [activación móvil](docs/ACTIVACION_MOVIL.md) y [Asistente Cx](docs/ASISTENTE_CX.md).

Pantalla «Hoy» (v2.8): agenda por especialidad calculada con la versión más reciente del cronograma de referencia, estado documental de cada actividad y fecha límite del aviso al Supervisor. Lógica en `site/agenda-core.cjs` y vistas en `site/agenda-ui.js`. No libera pruebas.

Navegación (v2.4): una pestaña por especialidad (IIEE, IISS, IIMM, TIC, EM) y, dentro de cada una, una subpestaña por sistema con su avance de pruebas L1–L5, protocolos, pruebas, hitos, restricciones, capacitación y OyM. Código en `site/specialty-core.cjs` (cálculo, probado) y `site/specialty-ui.js` (vistas).

Publicación: **https://energeticos2023.github.io/Iren-Sur-Cx360/** (GitHub Pages, rama `gh-pages`, desplegada automáticamente en cada push a `main`). Los datos no están en el sitio: requieren cuenta autorizada, MFA y RLS en Supabase. Destino anterior (ChatGPT Sites, privado): https://iren-sur-cx360.energ-ticos-7536.chatgpt.site.

## Desarrollo

Node.js 22 o posterior:

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run preview
npm run deploy:pages   # publicación manual alternativa
```

Prueba de navegador (Chrome + Playwright, API simulada): `node scripts/preview.cjs & node tests/browser-plan.cjs && node tests/browser-assistant.cjs && node tests/browser-access.cjs && node tests/browser-aconex.cjs && node tests/browser-process.cjs`. Las rutas de Chrome y Playwright se indican con `CX360_CHROME` y `CX360_PLAYWRIGHT`. Con el lote privado local: `CX360_SEED=private/catalog/seed_plancx_v3.json node tests/browser-plan.cjs`.

Servir dist/, nunca la raíz del repositorio ni site/ directamente. site/mobile.js es la entrada actual; site/app.js y pruebas históricas se conservan como antecedente. Dependencias fijadas y lockfile; sin dependencias CDN en la aplicación publicada.

Pruebas SQL sintéticas en tests/backend-security.sql y tests/backend-workflow.sql, en transacciones revertidas y exclusivamente en el proyecto dedicado. tests/browser.cjs usa Chrome y API simulada; su ruta de Playwright corresponde al runtime local y debe adaptarse en otro equipo.

## Backend

Supabase exclusivo azajuquqksrjyfbtcujq, organización Energeticos, separado de bases comerciales. Migraciones v2 en supabase/migrations/. No ejecutar supabase/schema.sql, ADMIN_BOOTSTRAP.sql ni seed_catalogo.sql: son antecedentes de v1. Las migraciones v2 ya fueron aplicadas al proyecto exclusivo; no repetir contra otro proyecto sin revisión.

site/public-config.json contiene clave pública específica, no contraseña ni service_role. Las funciones Edge usan secretos de servidor proporcionados por Supabase, nunca enviados al navegador o Git. RLS/funciones controlan disciplina, asignación, autoría, versión, independencia, revocación y auditoría.

La base documental del Asistente Cx (`cx_private.kb_chunks`) se genera con `private/kb/build_kb.py` y no se versiona. El catálogo del Plan Cx se carga por lotes en `cx_private.catalog_seed` (no expuesto por la API) y se materializa con `cx_load_catalog` por el administrador; su generador y datos viven en `private/` (ignorado por Git).

No subir expedientes, resultados reales, contraseñas ni tokens a GitHub: el repositorio es público. private/, tmp/, artifacts/, dist/ y node_modules/ están ignoradas. Las instrucciones originales de instalación son historia y no reemplazan el diagnóstico vigente.
