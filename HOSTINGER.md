# Publicación en Hostinger

El flujo de GitHub Actions compila la web de WhatsApp y prueba la moderación en cada push a main. El destino previsto es un hosting con SSH, PHP 8.2 o posterior, sesiones, PDO SQLite y la ruta ~/domains/lineamelodica.cl/public_html. Verificar esa ruta antes de activar el flujo. El servidor de pedidos de Flow queda fuera del sitio publicado.

1. En el entorno production de GitHub configurar HOSTINGER_HOST, HOSTINGER_PORT, HOSTINGER_USER, HOSTINGER_SSH_KEY y HOSTINGER_KNOWN_HOSTS como secretos de Actions. Usar una clave de despliegue dedicada cuya parte pública esté en Hostinger y una entrada de known_hosts verificada para el servidor y puerto.
2. Ejecutar npm run hostinger una vez en el Mac. Guardar la clave de privado/clave-opiniones.txt en el gestor de contraseñas. Copiar únicamente el contenido de privado/hostinger/.linea-melodica/admin.sha256 al secreto OPINIONES_HASH. Mantener la clave fuera de Git y de public_html.
3. Para mostrar el ejemplo de Flowers configurar la variable de repositorio PUBLIC_FLOWERS_URL con la URL de Cloudinary del recorte aprobado. Sin ella la sección queda oculta.
4. Configurar la variable de repositorio HOSTINGER_ENABLED en true y ejecutar el flujo de main. Comprobar HTTPS, el formulario, el panel y el envío de avisos. Excluir /api/ de cachés. La bandeja persiste en .linea-melodica/opiniones.sqlite fuera de public_html. Mantener copias de seguridad de ese directorio.

Los clientes escriben en /opinion/. En /admin/ la clave abre la bandeja. Aprobar publica la opinión autorizada al recargar la portada. Rechazar la quita de pendientes, y Retirar de portada permite despublicarla después. Las opiniones privadas no se pueden publicar. Los avisos se intentan por mail de PHP, sujetos al servicio del alojamiento. El panel funciona aunque falle el correo.
