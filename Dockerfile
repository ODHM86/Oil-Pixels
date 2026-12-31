FROM php:8.4-apache-bookworm

LABEL org.opencontainers.image.title="Oil Pixels" \
      org.opencontainers.image.version="1.6.0"

# The official PHP image already provides mbstring and mysqlnd.
RUN set -eux; \
    apt-get update; apt-get install -y --no-install-recommends libzip-dev; rm -rf /var/lib/apt/lists/*; \
    docker-php-ext-install pdo_mysql zip; \
    php -r 'foreach (["mbstring","pdo_mysql","session","sodium","zip"] as $name) if (!extension_loaded($name)) exit(1); if (!in_array("sqlite",PDO::getAvailableDrivers(),true)) exit(1);'; \
    cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"; \
    printf '%s\n' 'Listen 8080' > /etc/apache2/ports.conf; \
    a2dismod status; \
    chown root:root /var/www/html; \
    chmod 0755 /var/www/html

COPY deploy/apache.conf /etc/apache2/sites-available/000-default.conf
COPY deploy/php.ini /usr/local/etc/php/conf.d/99-oilpixels.ini
WORKDIR /var/www/html
COPY src/ src/
COPY data/papers.csv data/papers.csv
COPY LICENSE ./
COPY tools/import.php tools/osdu.php tools/documentation.php tools/
COPY public/ public/
RUN set -eux; \
    chmod -R u=rwX,go=rX public src data; \
    test -s data/papers.csv; \
    test -s public/install.php; \
    test -s public/health.php; \
    php -r 'require "src/version.php"; if (OILPIXELS_VERSION !== "1.6.0") exit(1);'; \
    php tools/documentation.php; \
    find public src -name '*.php' -exec php -l '{}' +; \
    apache2ctl -t

# Put Apache's writable state under the same ephemeral mount as PHP temp files.
ENV APACHE_RUN_DIR=/tmp/apache2/run \
    APACHE_PID_FILE=/tmp/apache2/run/apache2.pid \
    APACHE_LOCK_DIR=/tmp/apache2/lock

USER 33:33
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=4s --start-period=15s --retries=4 \
    CMD curl -fsS --max-time 3 http://127.0.0.1:8080/health.php || exit 1
CMD ["apache2-foreground"]
