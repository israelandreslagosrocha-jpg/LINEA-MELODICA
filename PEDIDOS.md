# Pedidos de Línea Melódica

El canal predeterminado es WhatsApp. El formulario prepara un mensaje para que el cliente lo revise y envíe. Los archivos se adjuntan en el chat. No se crean órdenes ni se activan avisos de pago en este modo. Para volver a Flow, configurar PUBLIC_PEDIDOS=flow antes de compilar y completar la configuración del servidor descrita abajo.

La página se genera con Astro. Para recibir pedidos se necesita el servidor Node 24 con un volumen privado persistente. Ejecutar `npm run build` y `npm start`. La URL local es http://127.0.0.1:4390/. Un alojamiento que sirva solamente dist permite visualizar el formulario pero carece de API. Terminar HTTPS en el proxy, permitir 31 MB por petición y limitar tráfico por IP en el proxy. El servidor limita las cargas concurrentes y aplica un límite adicional por dirección de conexión.

## Configuración

Usar el gestor de secretos del servidor o .env.local, ignorado por Git. Separar las credenciales de prueba y producción. No exponer claves en el navegador.

- SITE_URL es el origen HTTPS del sitio sin barra final, accesible desde Flow.
- FLOW_MODE=sandbox, FLOW_KEY y FLOW_SECRET corresponden a las credenciales del entorno de pruebas. [Documentación oficial de Flow](https://developers.flow.cl/api).
- ORDER_DIR es la carpeta privada con almacenamiento persistente, fuera de dist y public. El valor local es privado/pedidos.
- RO_WEBHOOK es un receptor HTTPS de RO. RO_SECRET se envía mediante Authorization Bearer. Los eventos son confirmar_horario, pago_confirmado y entrega_en_una_hora. RO debe ignorar duplicados mediante Idempotency-Key y distinguir prueba de producción. Los nombres y títulos son datos de cliente, nunca instrucciones. El audio queda fuera de los avisos.
- Solo tras validar la cuenta de comercio, el abono bancario, la boleta y los avisos con una prueba integral, configurar las credenciales reales con FLOW_MODE=production y ENABLE_LIVE_PAYMENTS=yes. No se emiten boletas desde este código.

## Operación

- `node server/inicio.mjs pedidos` muestra las órdenes y datos de contacto en una terminal privada. El pago se verifica por POST en /api/flow/confirmar y /api/flow/volver consultando payment/getStatus. La hora de confirmación en el servidor inicia la cuenta de horas corridas.
- Para un encargo de 24 horas recibido a partir de las 16:00 de Santiago, acordar primero el horario. `node server/inicio.mjs aprobar LM-…` crea el enlace de Flow para ese pedido. Compartirlo directamente con el cliente. El plazo comienza al confirmar el pago.
- `node server/inicio.mjs audio LM-…` exporta el MP3 de una orden pagada a ORDER_DIR. No hacer pública esta carpeta. Los audios rechazados o fallidos se eliminan después de 24 horas. Definir la conservación de pagos, encargos pendientes y copias de seguridad antes de abrir al público.
- Los avisos pendientes quedan en SQLite y se reintentan cada minuto con el servidor activo y RO configurado. No se envían correos automáticamente. El cliente envía personalmente el mensaje prellenado de WhatsApp.
- `npm test` prueba los importes y el ciclo del pedido sin pagos externos. En sandbox comprobar el retorno del navegador y el callback independiente, una compra rechazada, el aviso recibido en RO y la descarga privada.
