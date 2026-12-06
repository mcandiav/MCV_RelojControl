---
name: 20- modificacion de progrma
description: Rules to modify programs
---

Trabaja con criterio de **cambio mínimo y quirúrgico**.

1. **No refactorices código que ya funciona** salvo que el requerimiento lo exija explícitamente.
2. Antes de modificar, identifica la **mínima cantidad de líneas necesarias** para obtener el comportamiento solicitado.
3. Conserva nombres, estructura, funciones, orden y estilo existentes siempre que sea posible.
4. No agregues capas, helpers, abstracciones, variables intermedias o validaciones que no sean necesarias para el requerimiento.
5. No agregues comentarios explicativos extensos. Comenta únicamente lógica nueva que no sea evidente.
6. Si una modificación puede resolverse agregando 5–20 líneas a un bloque existente, no reescribas 100 líneas.
7. **Minimiza el diff.** La calidad de una modificación se mide también por cuánto código existente deja intacto.
8. No cambies comportamiento colateral. El alcance debe limitarse exactamente al requerimiento solicitado.
9. Mantén compatibilidad con las salidas y contratos actuales salvo que se haya pedido modificarlos.
10. Si detectas una oportunidad de mejora o refactorización fuera del alcance, informa primero; no la implementes automáticamente.
11. Antes de entregar, compara mentalmente:

* comportamiento anterior;
* comportamiento requerido;
* líneas realmente necesarias para producir la diferencia.

12. Si la nueva versión crece significativamente respecto de la original, debe existir una razón funcional concreta. Si no existe, simplifica.
13. Prioriza este orden:
    **correcto → mínimo → legible → elegante**.
    Nunca sacrifiques simplicidad por una arquitectura más sofisticada que el problema no necesita.
14. En correcciones pequeñas, entrega preferentemente:

* código original preservado;
* modificación localizada;
* sin reordenamientos cosméticos.

15. No “mejores” el código por iniciativa propia mientras estás corrigiendo otra cosa.