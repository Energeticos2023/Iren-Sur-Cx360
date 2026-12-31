# Control documental y resultados técnicos

La pantalla Procedimientos y revisiones ACC muestra el último inventario autorizado disponible por la RPC privada existente. Incluye huellas SHA-256, duplicados por contenido, alcance de la lectura y pendientes. El contenido real permanece exclusivamente en Supabase; no se incluye en la compilación ni en Git.

Un archivo extraído no se considera técnicamente revisado. Las hojas de cálculo, archivos ZIP y páginas escaneadas requieren controles específicos; el OCR es una ayuda y debe cotejarse. Los archivos originales permanecen intactos. Una copia idéntica con otro nombre no constituye una nueva revisión.

Los contadores técnicos distinguen subsanadas, parcialmente subsanadas, no subsanadas y registros sin resultado técnico acreditado. El cierre mostrado por ACC se cuenta en un eje independiente. Completado y cierre recomendado no se convierten en subsanación ni cierre oficial. Los identificadores internos permanecen identificados como referencias internas.

Las nuevas cargas deben ser idempotentes, conservar un respaldo local privado, verificar que los antecedentes no cambiaron y comprobar por lectura el contenido guardado. El registro de revisión conserva su auditoría. Las ampliaciones de conocimiento usan identificadores nuevos; no deben borrar ni reemplazar fragmentos anteriores sin una revisión específica.

No se altera la autenticación, MFA, RLS, permisos, decisiones contractuales ni cronogramas aceptados. La política de continuidad se encuentra en AGENTS.md.

Validación: pruebas de contadores independientes, deduplicación y escape de contenido en tests/document-audit.test.cjs, pruebas existentes y compilación. La validación de una cuenta real requiere sesión autorizada; no se simulan credenciales contra producción.
