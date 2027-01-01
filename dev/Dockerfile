# PHP + Apache for local development. Same kind of server as Domeneshop: .htaccess works.
FROM php:8.3-apache

RUN docker-php-ext-install pdo_mysql \
 && a2enmod rewrite headers \
 # let .htaccess in the site folder work (Domeneshop allows it too)
 && sed -i '/<Directory \/var\/www\/>/,/<\/Directory>/ s/AllowOverride None/AllowOverride All/' /etc/apache2/apache2.conf \
 && mkdir -p /var/storage && chown www-data:www-data /var/storage

# Uploads: PDFs and mp3 files are bigger than PHP's default 2 MB.
# PHP errors and "sent" emails go to /tmp/php-error.log (read with: tail -F /tmp/php-error.log).
RUN { echo 'upload_max_filesize = 64M'; echo 'post_max_size = 64M'; echo 'log_errors = On'; echo 'error_log = /tmp/php-error.log'; } > /usr/local/etc/php/conf.d/ridder.ini
