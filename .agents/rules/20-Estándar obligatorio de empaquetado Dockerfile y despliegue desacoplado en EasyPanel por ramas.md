---
description: Estándar obligatorio de empaquetado Dockerfile y despliegue desacoplado en EasyPanel por ramas
activation: always
---

# Estándar de Despliegue Dockerfile en EasyPanel (n8n_d / production)

## 1. Propósito y Alcance
Este estándar define los requisitos obligatorios para la creación de imágenes Docker y el despliegue de las aplicaciones del monorepo en EasyPanel. Toda modificación o actualización en la infraestructura de despliegue debe adherirse a esta regla para evitar fallos de construcción (build errors) en la plataforma.

---

## 2. Estándar para el Backend (Rama `api`)
El servicio `n8n_dfaq-agent-api` se construye y despliega exclusivamente desde la rama `api` de GitHub.

### Requisitos del Dockerfile:
* **Ubicación:** Debe existir un archivo `Dockerfile` en la raíz del repositorio en la rama `api`.
* **Motor base:** Utilizar imágenes ligeras oficiales (node:20-alpine). Evitar el uso de la etiqueta latest.
* **Multi-stage:** Implementar construcción en dos etapas (Etapa 1: Builder, Etapa 2: Runner) para minimizar el tamaño de la imagen final y omitir las dependencias de desarrollo (npm ci --omit=dev).
* **Auto-creación y Migraciones:** Asegurar que los archivos SQL ubicados en `apps/api/src/db/migrations` se copien explícitamente a la carpeta de distribución compilada en el runtime (`apps/api/dist/db/migrations`). El backend requiere estas plantillas para auto-aprovisionar la base de datos lógica en el arranque.
* **Puerto y Ejecución:** Exponer el puerto 3000 e iniciar mediante CMD ["node", "apps/api/dist/index.js"].

---

## 3. Estándar para el Frontend (Rama `http`)
El servicio `n8n_dfaq-agent-http` se construye y despliega exclusivamente desde la rama `http` de GitHub.

### Requisitos del Dockerfile:
* **Ubicación:** Debe existir un archivo `Dockerfile` en la raíz del repositorio en la rama `http`.
* **Compilación de Entorno:** Declarar obligatoriamente la inyección de la variable de entorno de compilación `VITE_API_URL` mediante los argumentos de construcción de Docker (ARG VITE_API_URL y ENV VITE_API_URL=$VITE_API_URL). Esto permite a Vite incrustar la URL correcta de la API en el empaquetado del cliente JavaScript durante el build.
* **Servidor Web:** Utilizar como imagen de runtime nginx:alpine en el puerto 80.
* **Soporte SPA (Single Page Application):** El Dockerfile debe sobreescribir la configuración de Nginx para redirigir todas las peticiones no encontradas al index.html (Vue Router fallback), evitando errores 404 al recargar. Esto se logra redirigiendo en la configuración de Nginx usando: try_files $uri $uri/ /index.html.

---

## 4. Trazabilidad de Commits (Regla de Despliegue)
Todo commit que impacte las ramas de despliegue (`api` o `http`) debe seguir estrictamente la nomenclatura estipulada en `10-versioning.mdc`:

[UI UI_VERSION@UI_HASH · API API_VERSION@API_HASH] descripcion_breve

Está prohibido realizar force push o actualizaciones directas en estas ramas sin verificar previamente la existencia y sintaxis correcta de los respectivos archivos Dockerfile en la raíz del espacio de trabajo.