# Guía rápida de StrataField

La aplicación se instala desde el navegador y usa PHP, MySQL, CSS y JavaScript. La interfaz y los nombres de los controles están en inglés.

## Si el asistente solicitó MySQL 8.0.19

La versión 1.0.1 admite MySQL desde 5.7.8, incluida la cadena de versión 5.7.44-48 de Percona, y MariaDB desde 10.2.7. Descomprime el parche dentro de la carpeta de StrataField, junto a `src/` y `public/`. Reemplaza solo los cuatro archivos del parche. Conserva la carpeta `config/`, la clave y la base de datos. Recarga `/install.php` y repite la conexión. Si usas MySQL 5.7, registra los datos mediante la aplicación para que se validen antes de guardarse.

## Instalación local con Docker Compose

Descomprime el ZIP y abre una terminal en la carpeta que contiene `compose.yaml`. Con Docker Compose v2 activo, OpenSSL y una terminal compatible con sh, ejecuta

```sh
sh deploy/init-env.sh
docker compose up --build -d --wait
sed -n 's/^STRATA_INSTALL_TOKEN=//p' .env
```

Abre [el asistente de instalación](http://127.0.0.1:8080/install.php). Copia el valor que imprimió el último comando, comprueba la conexión y crea tu cuenta de administrador. La contraseña debe tener entre 12 y 72 bytes. Desmarca **Include Cedar Ridge** para empezar sin datos de ejemplo. El asistente carga la biblioteca y se bloquea al terminar. Guarda el archivo privado `.env` y el volumen MySQL. Para volver a iniciar el servicio usa `docker compose up -d --wait`.

Para instalar en un servidor PHP existente, consulta [README](../README.md). Configura la raíz web en `public/`, crea una base de datos vacía y permite temporalmente que PHP escriba en `config/`. La primera visita a `/install.php` genera la clave privada `config/install.key`. El asistente solicita las credenciales de MySQL. Los [manifiestos de Kubernetes y las instrucciones de despliegue](deployment.md) incluyen almacenamiento persistente, acceso al asistente, TLS y respaldos.

## Uso inicial

1. En **Wells**, registra el campo y los pozos. Usa pies para profundidades, pulgadas para diámetros y psia para presiones absolutas.
2. En **Production log**, guarda los volúmenes diarios o descarga la plantilla de **Import CSV**. El gas se registra en miles de pies cúbicos estándar. Si se repite un pozo y fecha, el sistema rechaza el lote completo. Corrige un registro existente con el lápiz.
3. En **Overview**, revisa la fecha, la cobertura y los totales. Un día sin reporte queda en blanco. El estado de cada pozo se actualiza manualmente.
4. En **Nodal analysis**, selecciona un pozo. Revisa los supuestos, las horas de operación y el gas de levantamiento reciclado. Ejecuta **Run calculation** y guarda el escenario con **Save case**. Cambia la presión en cabeza, vuelve a calcular y compara los resultados.
5. En **Paper library**, busca por DOI, título o autor. El filtro **PVT correlations** muestra 138 candidatos. **PVT & fluids** agrega 1.632 registros. La cobertura es parcial. El acceso al texto completo depende del editor.

Los modelos sirven para evaluación preliminar. Antes de tomar decisiones operativas, contrasta los resultados con ensayos de pozo, datos PVT de laboratorio, límites de presión y curvas del fabricante. Consulta [métodos y limitaciones](engineering.md).
