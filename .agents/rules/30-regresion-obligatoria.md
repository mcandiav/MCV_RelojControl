---
description: Certificación integral obligatoria Cronómetro
activation: always
---

# Regresión permanente — V1.0 (2026-12-05)

Esta regla específica prevalece sobre la regla general de auditoría basada en riesgos cuando se certifica Cronómetro. El Auditor debe ejecutar de forma independiente la batería integral completa en cada candidato de liberación, además de revisar riesgos y cobertura. No basta evidencia del Programador ni revisar solo lo modificado.

Fuentes: README.md, QA/INVENTARIO-FUNCIONAL.md, QA/MATRIZ-REGRESION.md, specs/002-certificacion-integral/spec.md.

- Arquitecto gobierna contratos, ID estables, resultados esperados y exclusiones. Programador implementa y mantiene pruebas; no elimina ni debilita pruebas o expectativas unilateralmente.
- Toda nueva funcionalidad o incidente amplía el catálogo y pruebas. Las pruebas son acumulativas y versionadas.
- Auditor verifica cobertura y ejecuta personalmente todas las pruebas aplicables en ambiente aislado y SB autorizado, sin modificar PR, código ni datos operativos. Miguel no ejecuta batería; autoriza acciones reales y despliegue.
- FAIL, NOT TESTED, BLOCKED, omisión, evidencia insuficiente o ausencia de cobertura implican NO GO. GO CON OBSERVACIONES no salva un incumplimiento obligatorio.
- Evidencia por ID y commit exacto UI/API, versión de batería, ambiente, datos y resultados. Cambio posterior invalida certificación. Una misma prueba puede cubrir varios ID con evidencia explícita.
- No desplegar sin GO independiente y autorización de Miguel. La protección automatizada de CI queda pendiente de implementación conforme SPEC 002.
- Para documentación de resultados, mantener una ronda independiente según QA/README.md; el Auditor entrega evidencia y el Arquitecto custodia los documentos. No duplicar reglas históricas incompatibles.
