# SPEC 002 — Certificación integral y regresión del Cronómetro
Versión V1.0 — 2026-12-05 — Arquitecto — estado: definida, no implementada.

## Bitácora
| Fecha | Cambio | Motivo | Impacto | Sección |
|---|---|---|---|---|
| 2026-12-05 | Creación V1.0 | Regresión de cierre automático desde 04/08/2026 | Certificación integral obligatoria | Todo |

## Objetivo y alcance
Proteger el producto completo, no solamente el hotfix. Inventario inicial: 501 controles en 26 áreas y 18 escenarios E2E. Fuentes: README.md, QA/INVENTARIO-FUNCIONAL.md y QA/MATRIZ-REGRESION.md. Levantar brechas del código, modelos, rutas, UI, integración, pruebas existentes y commits exactos SB/PR. Clasificar legado, requisitos pendientes y defectos; no canonizar defectos. No modificar producción, no recuperar tiempos históricos y no incorporar mejoras SB a PR mediante esta SPEC.

## Entregables y gates
T001 Arquitecto: reconciliar inventario con código y documentación, identificar commits UI/API desplegados y contratos esperados; resolver contradicciones y clasificación de cada ID.
T002 Programador: diseñar e implementar harness reproducible aislado (unitarias, integración MariaDB, contratos NetSuite, API, navegador E2E, fallas/reintentos, concurrencia, migración/rollback). Datos sintéticos deterministas, reloj controlable, sin secretos ni destinos PR. Mapear cada ID a aserciones verificables; automatizar limpieza/aislamiento. No alterar funcionalidad para hacer pasar pruebas.
T003 Auditor: revisión independiente de expectativas, cobertura y aserciones; ejecutar batería completa sobre commit limpio de referencia, registrar fallas reales y brechas. No declarar GO de producto defectuoso. Reproducir incidente de AUTO_STOP_SHIFT_END (incluido STOP colectivo) y preservar pruebas de STOP individual, deltas, pausas, multioperario, montaje y cantidades.
T004 Programador: entregar instrucción reproducible de ejecución, resultados máquina-legibles y gate CI que falle ante casos fallidos, omitidos, sin mapeo o evidencia. Proteger catálogo y expectativas de cambios unilaterales; exigir revisión arquitectónica de cambios de pruebas. No configurar CI productivo sin autorización y VP.
T005 Auditor: ejecutar personalmente la batería completa con herramientas autorizadas en ambiente aislado y validación externa NetSuiteSB con datos de prueba aprobados. Verificar ambos canales y ROT/operación final, no solo HTTP. Publicar dictamen y evidencia por ID, commit UI/API, configuración no secreta, datos iniciales/finales, comandos, resultados, fecha, incidencias y cobertura.
T006 Arquitecto: validar certificación de infraestructura; autorizar trabajo separado de hotfix en SB, luego port aislado a rama basada en commit exacto PR. Auditar cada candidato por separado. Ninguna recuperación histórica forma parte de esta SPEC.

## Criterios obligatorios
- Cobertura de todos los ID aplicables con oráculo independiente del código bajo prueba. Pruebas omitidas/no ejecutadas/bloqueadas o no concluyentes implican NO GO; exclusión solo mediante decisión documentada del Arquitecto.
- Reconciliar minutos montaje/ejecución y cantidades por OT/secuencia y eventos; admitir consolidación válida. Probar cero legítimo vs pérdida real, fallas parciales, reintentos, timeout incierto, pull y persistencia. No asumir que número de filas de ambos canales debe coincidir.
- Probar fallo en versión defectuosa y éxito en corregida para regresiones conocidas; no debilitar expectativas para lograr PASS.
- El Auditor ejecuta la batería, no Miguel. Miguel aprueba acciones reales y liberación; si no hay herramientas/acceso, NO GO. Auditor no cambia código ni datos operativos; puede ejecutar pruebas sobre laboratorio aislado y SB con autorización/VP. Evidencia de Programador no reemplaza ejecución independiente.
- Certificación ligada a hashes exactos UI/API, configuración y versión de batería; cambios posteriores invalidan certificación. No GO CON OBSERVACIONES para controles obligatorios fallidos.
- Monitoreo externo y recuperación histórica se diseñan aparte. No prometer detección absoluta mediante pruebas.

## Seguridad
No utilizar datos, credenciales o endpoints PR para escrituras de prueba. Verificar entorno y destinos antes de cualquier prueba con efectos. Mantener servicios productivos intactos. No exponer secretos en resultados. Usar usuarios/OT sintéticos y restauración controlada en laboratorio. El gate no está implementado todavía.

## Resultado de esta etapa
Inventario y matriz iniciales, todos NOT TESTED. Pendiente T001 antes de programar. La aprobación de esta SPEC no equivale a aprobar despliegue ni a certificar SB/PR.
