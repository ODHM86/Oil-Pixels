# Guía rápida de Oil Pixels 1.6.0

La aplicación se instala desde el navegador y usa PHP, MySQL, CSS y JavaScript. Elige Español o English al entrar o en la barra superior. Puedes cambiar de idioma sin perder la hoja de importación.

## Actualizar de 1.5.0 a 1.6.0

Comprueba que la aplicación y la última migración indiquen 1.5.0. Haz una copia de seguridad de la base de datos, la configuración privada y los archivos. Comprueba que puedas restaurarla y detén las escrituras, incluida la telemetría. En un servidor PHP con permisos de escritura, inicia sesión con la cuenta del instalador original. En **Administración → Actualizar por paquete**, selecciona `Oil-Pixels-1.6.0-upgrade.zip` sin descomprimir y pulsa **Verify package**. Verifica la firma y el cambio de 1.5.0 a 1.6.0. Confirma el respaldo, escribe la contraseña y selecciona **Install version 1.6.0**.

Vuelve a abrir el sitio. Comprueba la aplicación **1.6.0**, el esquema **1.5.0**, los seis manuales y los totales de producción antes de reanudar el servicio. Esta actualización no requiere migración. Si usas Docker Compose o Kubernetes, [sustituye la imagen web](deployment.md#upgrade-an-existing-deployment) y conserva la base de datos y las credenciales.

## Instalar el módulo opcional de PTA automatizado

Con la cuenta del instalador original, abre **Administración → PTA automatizado → Revisar paquete incluido**. Comprueba la versión, la suma de verificación y la lista de 38 modelos. Pulsa **Instalar módulo → Abrir módulo**. También puedes seleccionar **Elegir paquete** para revisar el [archivo original](../public/samples/automated-pta.opmodule.json). Los usuarios del equipo pueden actualizar la página y abrir **Ingeniería → PTA automatizado**. La herramienta básica de pruebas de presión sigue disponible de forma independiente. Consulta la [guía de instalación y permisos](installation-pta.md) y la [referencia de modelos](pta-models.md).

## Actualizar primero de 1.4.0 a 1.5.0

Desde 1.4.0, realiza una copia de seguridad y detén las escrituras. Como administrador original, sube `Oil-Pixels-1.5.0-upgrade.zip` sin descomprimir en Administración. Verifica el paquete, instálalo y ejecuta la actualización de la base de datos a 1.5.0. El paquete incluye los seis manuales. Para versiones anteriores primero actualiza a 1.4.0.

## Importar producción

En el registro de producción puedes importar sin Qg ni RGA. El gas queda sin dato en registros nuevos y se conserva en actualizaciones. El cero significa que se midió cero. Revisa las asignaciones automáticas, haz doble clic en la esquina inferior derecha para rellenar hacia abajo y usa Mayús + clic para seleccionar un rango. Ctrl o ⌘ + clic sobre las letras selecciona columnas separadas.

## Documentación

Selecciona **Documentación** al iniciar sesión o dentro del espacio de trabajo. Puedes abrir los PDF en el navegador y descargar las versiones editables de Word y PowerPoint. Las guías están en inglés. El [archivo de versiones](releases.md) reúne las ediciones publicadas.

La instalación completa incluye los manuales. Si actualizas desde 1.1.0, 1.2.0, 1.2.1 o 1.3.0, en el paso a 1.4.0 extrae también `Oil-Pixels-1.4.0-documentation.zip` en la raíz de la aplicación. Conserva el archivo firmado de actualización sin descomprimir para subirlo desde Administración.

## Recuperar la conexión

Si ves **Installation already complete**, abre la dirección normal del sitio sin `install.php`. Si el asistente vuelve a aparecer, restaura el archivo privado `config/local.php` de la instalación original. Si perdiste el archivo, haz una copia de seguridad y sigue la [guía de recuperación](administration.md#recover-a-connection). Desde la versión 1.2.1 puedes probar la conexión con la base existente y elegir **Reconnect workspace** con el correo y la contraseña del administrador original. Conserva las tablas y las cuentas.

Para actualizar desde 1.2.0, 1.2.1 o 1.3.0, realiza una copia de seguridad, detén las escrituras, inicia sesión como instalador original, abre **Administration → Package upgrade** y carga `Oil-Pixels-1.4.0-upgrade.zip` sin descomprimir. Si el esquema es anterior a 1.3.0, selecciona **Upgrade database**. Oil Pixels 1.4.0 conserva el esquema 1.3.0.

## Actualizar de 1.1.0 a 1.4.0

Haz una copia de seguridad de MySQL y los archivos. Pausa la escritura y conserva la configuración privada. Solo la cuenta que realizó la instalación original puede administrar el sistema. En un servidor PHP tradicional habilita las extensiones zip y sodium. Extrae el puente `StrataField-1.1.0-admin-bridge.zip` en la raíz de Oil Pixels una sola vez. Inicia sesión como instalador y abre `upgrade.php` en el mismo sitio. Selecciona `Oil-Pixels-1.4.0-upgrade.zip` sin descomprimir, comprueba la firma, confirma el respaldo, instala y continúa con **Upgrade database**. En Docker y Kubernetes conserva los volúmenes y la configuración, despliega solo la imagen web nueva y realiza la migración con la cuenta del instalador. Lee la [guía de administración](administration.md).

En **Modeling**, abre **Digital twin** para simular operaciones de producción y perforación o consultar telemetría de solo lectura. Los controles remotos son simulados. **Surface network** permite construir redes de recolección. **Geomodeling** genera una malla 3D a partir de horizontes sísmicos interpretados y controles petrofísicos para simular presión en una fase. **Field intelligence** compara predicciones de la red neuronal con una referencia sencilla. Consulta los [límites de los modelos](product-review.md).

## Actualización anterior a 1.1.0

Oil Pixels admite MySQL desde 5.7.8, incluida la cadena de versión 5.7.44-48 de Percona, y MariaDB desde 10.2.7. Si el asistente anterior se detuvo al comprobar la versión y la base de datos está vacía, usa el paquete completo y vuelve a abrir `/install.php`.

Para actualizar una instalación activa de 1.0.1, detén la escritura de datos y guarda una copia de seguridad de MySQL, los archivos y la configuración. Descomprime `StrataField-1.1.0-upgrade.zip` dentro de la carpeta existente que contiene `public/` y `src/`. Fusiona las carpetas, reemplaza los archivos incluidos y conserva `config/local.php`, el catálogo y los secretos. El usuario de MySQL necesita permisos `CREATE` y `REFERENCES` durante la migración. Inicia sesión como administrador en la página habitual y pulsa **Upgrade database**. Comprueba los pozos, las fechas y los totales antes de reabrir el acceso. Consulta la [guía de actualización](upgrade.md).

## Instalación portátil

En un servidor con PHP, mbstring y PDO SQLite, selecciona **Portable · SQLite** en el asistente. La nueva instalación guarda la base en `config/oilpixels.sqlite`. También se reconoce el archivo anterior `config/stratafield.sqlite`. Para trasladar el sitio, detén las escrituras y el servidor, copia la carpeta privada `config/` completa y sirve solo `public/`. Verifica los pozos y totales antes de reanudar la operación.

## Instalación local con Docker Compose

Si ya usas contenedores, conserva el nombre del proyecto, el volumen y las credenciales. Sigue la [guía para actualizar sin cambiar de base de datos](deployment.md#upgrade-an-existing-deployment) antes de continuar.

Descomprime el ZIP y abre una terminal en la carpeta que contiene `compose.yaml`. Con Docker Compose v2 activo, OpenSSL y una terminal compatible con sh, ejecuta

```sh
sh deploy/init-env.sh
docker compose up --build -d --wait
sed -n 's/^OILPIXELS_INSTALL_TOKEN=//p' .env
```

Abre [el asistente de instalación](http://127.0.0.1:8080/install.php). Copia el valor que imprimió el último comando, comprueba la conexión y crea tu cuenta de administrador. La contraseña debe tener entre 12 y 72 bytes. Desmarca **Include Cedar Ridge** para empezar sin datos de ejemplo. El asistente carga la biblioteca y se bloquea al terminar. Guarda el archivo privado `.env` y el volumen MySQL. Para volver a iniciar el servicio usa `docker compose up -d --wait`.

Para instalar en un servidor PHP existente, consulta [README](../README.md). Configura la raíz web en `public/`, crea una base de datos vacía y permite temporalmente que PHP escriba en `config/`. La primera visita a `/install.php` genera la clave privada `config/install.key`. El asistente solicita las credenciales de MySQL. Los [manifiestos de Kubernetes y las instrucciones de despliegue](deployment.md) incluyen almacenamiento persistente, acceso al asistente, TLS y respaldos.

## Uso inicial

1. En **Asset hierarchy**, registra país, región, cuenca, campo y yacimiento. Crea pozos o asigna su yacimiento principal con el lápiz. Los datos anteriores sin clasificación aparecen como **Unassigned**.
2. En **Production log**, pulsa **Import data** para cargar Excel o CSV o pegar celdas. Asigna cada columna y su unidad, selecciona cómo tratar duplicados y usa **Validate & preview** antes de guardar. Una hoja puede tener hasta 50.000 filas. Cada lote se guarda por separado, con un máximo de 5.000 filas y 50.000 mediciones de curvas. Los botones de la tabla permiten graficar caudales, GOR, corte de agua, presión y petróleo acumulado.
3. En **Well logs**, selecciona el pozo, pulsa **Import logs** y asigna profundidad medida, curvas y unidades. Usa el mismo nombre de registro para corregir profundidades existentes. Consulta la [guía de importación](import.md).
4. En cada módulo de ingeniería, elige **Field**, **Metric** o **Customize units**. Consulta la ecuación y abre **Equation notes and sources** para revisar las variables y limitaciones.
5. En **Overview**, revisa la fecha, la cobertura y los totales. Un día sin reporte queda en blanco. El estado de cada pozo se actualiza manualmente.
6. En **Nodal analysis**, selecciona un pozo. Revisa los supuestos, las horas de operación y el gas de levantamiento reciclado. Ejecuta **Run calculation** y guarda el escenario con **Save case**. Cambia la presión en cabeza, vuelve a calcular y compara los resultados.
7. En **Paper library**, busca por DOI, título o autor. El filtro **PVT correlations** muestra 138 candidatos. **PVT & fluids** agrega 1.632 registros. La cobertura es parcial. El acceso al texto completo depende del editor.

Los modelos sirven para evaluación preliminar. Antes de tomar decisiones operativas, contrasta los resultados con ensayos de pozo, datos PVT de laboratorio, límites de presión y curvas del fabricante. Consulta [métodos y limitaciones](engineering.md).
