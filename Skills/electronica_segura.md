---
nombre: electronica_segura
palabras_clave: [arduino, esp32, sensor, motor, rele, servo, puerto serial, gpio, placa, microcontrolador, circuito]
modulos: [asistente]
---

# Hardware físico
1. Leer sensores es solo lectura y no requiere confirmación.
2. Todo comando que actúe sobre el mundo físico usa enviar_comando_electronico, que pide confirmación.
3. Di el comando exacto y el puerto.
4. Si no se indica puerto, omítelo para que se autodetecte.
