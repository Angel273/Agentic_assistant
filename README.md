# Lumen BI

Asistente personal para documentar proyectos de Business Intelligence y preparar SQL, DAX, Power Query M y componentes HTML. El servidor solo consulta Gemini cuando se configura una clave o se solicita una respuesta. No tiene conectores a bases de datos de negocio ni ejecuta el código generado.

## Inicio local

Requiere Node 24, Python 3.12 y uv. En Linux o macOS, desde la rama `develop`, ejecuta

```sh
npm ci
uv venv --python 3.12
uv pip install -r requirements.txt
npm run dev
```

Abre [Lumen BI local](http://127.0.0.1:3100). En otra terminal de la misma carpeta, consulta el código de instalación con `cat .data/LUMEN_SETUP`. Úsalo en el primer registro junto a tu usuario y una contraseña de al menos 12 caracteres. El código deja de permitir registros cuando existe la cuenta. Una sesión dura 12 horas y un nuevo acceso invalida la anterior.

En Windows con PowerShell, usa `npm run build` y `.venv\Scripts\python.exe -m uvicorn server.app:app --port 3100` en lugar de `npm run dev`. Consulta el código con `Get-Content .data/LUMEN_SETUP`.

### Alternativa con Docker

```sh
docker build -t lumen-bi .
docker run -d --name lumen-bi-local -p 127.0.0.1:3100:3100 -v lumen-data:/data lumen-bi
docker exec lumen-bi-local cat /data/LUMEN_SETUP
```

El volumen conserva los datos al recrear el contenedor.

## Primer proyecto

1. Abre **Configuración**, conecta tu clave de Google AI Studio y selecciona un modelo Gemini de texto. Las tarifas opcionales por millón sirven para estimar el consumo a la tarifa actual. Consulta la facturación de Google para el importe real.
2. En **Explorador** crea una cuenta o usa **Mis proyectos**. Cada cuenta agrupa proyectos de un cliente o área bajo tu mismo usuario. Crea un proyecto en blanco o con plantilla. El visual de Power BI es opcional.
3. Guarda preferencias transversales en **Memoria personal**, reglas del cliente en la cuenta y definiciones específicas en el proyecto. Usa `MEMORY.md` y organiza documentos en carpetas con `AGENTS.md`. El proyecto tiene prioridad sobre la cuenta, que tiene prioridad sobre las preferencias personales.
4. Importa carpetas o archivos UTF-8 con extensiones .md, .sql, .dax, .html, .css o .json. Revisa antes de reemplazar rutas existentes. El ZIP exporta los archivos vigentes del espacio, sin conversaciones, agentes ni versiones previas.
5. Abre el chat con el Arquitecto o un especialista. Puedes pedirle que proponga un agente, organice la documentación o escriba un archivo. Usa **Finalizar y proponer memoria** para pedir un resumen. Solo se aplica tras aprobarlo. Verifica el código y las vistas previas estáticas en el entorno real de destino.

## Cuentas, chats y seguimiento

- Abre una cuenta o proyecto con el botón **+** de su fila. La flecha despliega sus conversaciones. En el menú de cada conversación puedes cambiar el título, fijarla o archivarla. Para evitar reenviar el contexto original en otro destino, los traslados son de solo lectura y se limitan a chats de Lumen sin propuestas pendientes dentro de la misma cuenta.
- **Lumen** utiliza por defecto el perfil automático. Los perfiles técnicos reutilizan los permisos del asistente principal. Los agentes personalizados con restricciones de carpeta siguen disponibles. Un cambio de perfil inicia una conversación.
- En **Metodología** publica reglas globales y una lista de pasos. Cada proyecto nuevo adopta la última versión. Los proyectos anteriores pueden adoptar una versión más nueva desde **Seguimiento**. Se conservan sus tareas existentes. Los pasos nuevos se comparan por título original. El chat general permanece aislado.
- Usa la plantilla **Operativo** para crear las carpetas de requerimientos, aprobaciones, comunicaciones, desarrollo, validaciones, entregables y seguimiento. El registro de correos es manual. La aplicación no accede a tu bandeja de entrada.
- En **Seguimiento** registra tareas, decisiones, riesgos, hechos, reglas, excepciones, aprobaciones, comunicaciones y cambios. Las tareas completas sobre el total de tareas determinan el avance. Una referencia de evidencia es declarativa y no comprueba la autenticidad del documento. La bitácora registra las modificaciones desde esta versión. Se guarda con los datos del espacio y no se incluye en el ZIP de archivos.
- El chat de Lumen en una cuenta recibe pendientes y riesgos abiertos y aprobaciones de sus proyectos no archivados. Los agentes con ámbito de subcarpeta no reciben los registros del espacio. Las propuestas del modelo solo se guardan al aprobarlas. La lista de fuentes muestra el contexto suministrado, sin garantizar que el modelo haya citado cada documento.
- La búsqueda híbrida se activa en **Herramientas** para el chat actual. Usa Gemini Embedding 001 con hasta 60 archivos automáticos autorizados, limita el texto de cada vector a 1500 caracteres y combina similitud coseno con términos compartidos para elegir hasta seis archivos completos. Los vectores no persisten. Requiere disponibilidad del modelo en la cuenta de Google y su costo adicional queda fuera del contador. Si el proveedor rechaza el pedido, desactiva la opción para continuar con la búsqueda por palabras.

## Límites y privacidad

- Los agentes pueden ser personales, de cuenta o de proyecto. Los especialistas de carpeta pueden recibir también la memoria y descripción del proyecto y los AGENTS.md superiores. El chat general queda fuera de las memorias.
- Cada archivo o carpeta puede heredar el modo de carga o ser permanente, automático, manual o excluido. El modo automático usa coincidencias de palabras y selecciona hasta seis archivos por espacio. Para incluir un documento manual usa `@[ruta/archivo.md]`. Consultar otro proyecto requiere habilitarlo en las propiedades del proyecto activo, dentro de la misma cuenta, y citarlo con `@[proyectos/Nombre/ruta.md]`. Los permisos se verifican en el servidor.
- El servidor valida las propuestas al aprobarlas. Hay hasta tres niveles debajo del Arquitecto y ocho hijos directos por agente y proyecto. Los hijos no pueden adquirir permisos adicionales. No se ejecutan tareas recursivas autónomas.
- Cada consulta envía a Google las instrucciones, los documentos seleccionados del ámbito y la conversación completa, incluidas las propuestas anteriores. El historial puede conservar fragmentos de archivos eliminados. Evita guardar secretos en documentos o mensajes. Para retirar información elimina también los chats pertinentes.
- El selector permite cambiar de modelo Gemini. Antes de generar se cuentan los tokens y se bloquea una consulta que no cabe, sin truncarla. El catálogo depende de la API y algunos modelos pueden rechazar la salida estructurada. Las reglas sobre fuentes y precisión se transmiten como instrucciones al modelo. Revisa las citas, los cálculos y el código antes de utilizarlos.
- Máximo de 500 archivos y 4 MB de contenido por espacio, 512 000 bytes por archivo y diez versiones anteriores por ruta. Los nombres de carpeta distinguen mayúsculas. El MVP carga el espacio personal completo y usa una revisión para evitar sobrescrituras simultáneas. Si editas en dos pestañas, recarga la desactualizada.
- Las respuestas se entregan completas. Los contadores solo incluyen respuestas procesadas y guardadas. No se importan automáticamente los datos locales del prototipo.

## Persistencia

FastAPI sirve únicamente la compilación de React en `dist` y la API bajo `/api`. No expongas el directorio del repositorio mediante un servidor estático o el servidor de Vite. La base SQLite local, la clave de cifrado Fernet y el código de registro residen en `.data` o `LUMEN_DATA`. La contraseña usa Argon2id y la clave Gemini se guarda cifrada. La documentación y los chats se almacenan en texto legible. Protege el disco y las copias. No compartas los archivos de instalación.

Para PostgreSQL configura `DATABASE_URL`, `LUMEN_KEY` y `LUMEN_SETUP` como secretos del entorno y usa HTTPS. Genera una clave Fernet estable con `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` y un código largo con `python -c "import secrets; print(secrets.token_urlsafe(32))"`. La cookie exige HTTPS con PostgreSQL. Para SQLite bajo HTTPS activa `LUMEN_HTTPS=1`. Usa una sola instancia y un solo proceso. Haz copias de la base de datos y conserva la clave de cifrado por separado. El primer inicio crea las tablas. La migración a la versión 2 conserva los proyectos bajo Mis proyectos y guarda el estado previo en bi_legacy dentro de la misma base. No sustituye una copia externa. Para volver a una versión anterior restaura primero una copia compatible. Las propuestas pendientes anteriores pueden requerir regeneración. Cambiar de base no migra datos.

## Pruebas locales

```sh
npm run build
.venv/bin/python -m pytest -q
node tests/browser.mjs
```

La prueba de navegador arranca su propio servidor temporal en el puerto 3113 y usa Chromium en `/usr/bin/chromium` o la ruta indicada por `CHROMIUM`. Las pruebas sustituyen el transporte de Gemini y usan bases temporales. Para probar el proveedor real, conecta tu clave desde la aplicación y revisa una pregunta conocida y otra sin respuesta documentada antes de trabajar con datos empresariales.

## Chat general y contexto

**Chat general** inicia una conversación independiente sin documentos, instrucciones de agentes ni herramientas de edición. El aviso naranja identifica el modo no estricto. Para trabajar con fuentes del proyecto, selecciona el proyecto y el agente. Los chats anteriores mantienen su modo.

El medidor consulta `countTokens` de Gemini al abrir un chat con historial, al cambiar el modelo y al actualizar el espacio con el chat abierto. Envía el historial y su contexto autorizado a Google para el recuento, sin el borrador. Muestra el porcentaje del límite de entrada, con aviso al 80 % y al 95 %. Si falla la medición, muestra la última entrada disponible y permite reintentar. Antes de generar se vuelve a comprobar el límite incluyendo la nueva consulta.

## Tarjetas y herramientas

Los bloques SQL se muestran en tarjetas con resaltado. Las consultas SQL simples de una sola línea se formatean para facilitar su lectura. HTML y SVG se renderizan en un iframe aislado con CSS, sin scripts ni conexiones externas. Podés alternar entre vista y código, ampliar, copiar o descargar como texto. La vista no evalúa DAX ni reproduce las restricciones particulares de cada visual de Power BI.

La llave junto al selector de modelo abre **Herramientas**. El razonamiento ampliado solicita un presupuesto de 4096 tokens en Gemini 2.5 o nivel alto en Gemini 3. Los alias latest pueden variar de capacidades. Google puede cobrar tokens adicionales. La opción de tarjeta ofrece a Gemini la función local `mostrar_tarjeta` para el próximo turno. Ese turno admite texto y tarjetas, sin modificar archivos ni agentes. La tarjeta solo presenta código. No requiere razonamiento ampliado.

## Costos estimados en USD

Debajo de la respuesta, desplegá el importe para consultar los tokens y la tarifa por millón. La pregunta incluye el contexto enviado y se descuenta la caché reportada. La salida incluye razonamiento. El total del chat suma importes sin redondear de los turnos guardados, aunque cambie el modelo. Los turnos sin desglose o tarifa quedan fuera del subtotal, que se marca como parcial.

El catálogo de texto estándar de pago en `server/pricing.py` se mantiene manualmente a partir de [precios de Google](https://ai.google.dev/gemini-api/docs/pricing) y [notas de cambios](https://ai.google.dev/gemini-api/docs/changelog). Se guarda la tarifa de cada respuesta nueva. Para el historial sin versión se indica si se usó una referencia para el alias. La estimación no incluye impuestos, créditos, cuotas gratuitas ni solicitudes fallidas. La factura de Google es la referencia definitiva.
