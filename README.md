# Mis luces

App web para controlar luces Bluetooth MELK-OA10 desde Chrome en Android.

## Publicarla

Chrome solo permite usar Bluetooth en páginas https. Con GitHub Pages:

1. Crea un repositorio público en GitHub y sube el contenido de esta carpeta, incluida `icons`.
2. En **Settings → Pages**, elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`.
3. Abre en el móvil la dirección que te da GitHub.
4. En el menú de Chrome, pulsa **Añadir a pantalla de inicio**.
5. Para que recuerde las luces y las conecte al abrir, activa `chrome://flags/#enable-web-bluetooth-new-permissions-backend` y añádelas una última vez.

La página no contiene datos personales. Los ajustes se guardan solo en el móvil.

## Uso

- Pulsa **Añadir una luz** una vez por cada luz.
- Al conectar, la luz se apaga un momento y se vuelve a encender: es normal.
- Desmarca una luz para que los controles no la cambien.
- Una luz solo admite una conexión: cierra otras apps que la usen.

## Pruebas

`npm test` (necesita Node). No envían nada a las luces.

Las órdenes Bluetooth proceden de [elkbledom](https://github.com/dave-code-ruiz/elkbledom) (licencia MIT).
