# Seguimiento privado de procedimientos

La entrada **Procedimientos · Revisión** consulta los cortes consolidados con `kind: procedure_register` mediante el RPC existente `cx_cmt_review_snapshot`. Requiere sesión y membresía activa; no utiliza contenido documental empaquetado en el sitio.

La carga técnica asistida se conserva como `technical_reference` en `cx_private.cmt_review_records`, con fuente, método, fecha y auditoría existentes. No modifica las fichas del registro manual ACC ni atribuye al usuario actuaciones automáticas. Los PDF y los datos de expedientes permanecen fuera de este repositorio público.

Cada corte contiene `cutoff`, `coverage_note`, `procedures` y `references`. Por procedimiento se conservan código, revisión, emisión, revisión ACC cuando esté acreditada, estado del flujo, opinión especializada, decisión final, fecha de la fuente, acción siguiente, incidencias del último reporte, propuestas internas e historial. El consolidado nuevo debe añadirse con código propio para conservar cortes anteriores; la vista utiliza el de fecha más reciente.

Los conteos se calculan solo desde las incidencias del último reporte de cada procedimiento. Los estados Abierto, Pendiente, Completado y Cerrado se mantienen separados. Los hallazgos internos nunca se cuentan como incidencias oficiales. Un corte consolidado reciente puede contener fuentes antiguas: la fecha de cada reporte permanece visible y no se calcula un estado actual ni un atraso contractual a partir de él.

Antes de una nueva actualización, cotejar las versiones, incidencias, respuestas y decisión final en ACC. La cobertura de la matriz depende del inventario aportado; debe conciliarse con el maestro documental de todas las especialidades. No equivale a una revisión técnica nueva ni a aceptación del procedimiento.
