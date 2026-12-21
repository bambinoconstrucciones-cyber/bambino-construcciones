# Bambino Construcciones — sitio web

Sitio independiente, listo para publicarse en GitHub Pages desde esta carpeta. La web muestra el catálogo del panel Bambino, permite armar un carrito y enviar el pedido por WhatsApp. También incluye un administrador protegido para publicar trabajos, fotos y precios.

## Preparación de Supabase

1. Abrí el panel Bambino con la cuenta principal y esperá a que muestre **Sincronizado**.
2. Abrí el proyecto `eimufadurxfzbkoumhqm` en Supabase y ejecutá (o volvé a ejecutar para actualizar la tienda) `supabase-public-site.sql`. El SQL asigna la tienda a la cuenta con el espacio de trabajo actualizado más recientemente; por eso conviene sincronizar primero la cuenta principal.
3. Antes de publicar la web, abrí `index.html#gestion` e iniciá sesión con esa misma cuenta. Las demás cuentas no pueden administrar el contenido público.
4. En Bambino, abrí **Productos**, editá un producto y marcá **Mostrar este producto en la tienda online**. Cargá las fotos que quieras mostrar en **Fotos públicas para la tienda online** y guardá. El nombre, categoría, descripción, precio, stock y stock mínimo se leen del producto; la tienda indica **Últimas unidades en stock** al llegar al mínimo y **Agotado** cuando el stock llega a cero. Los datos privados del panel y el precio de costo no se exponen.
5. En la web, entrá a **Administrar sitio** para cargar los trabajos, categorías, fotos y precios o textos de cotización. Solo los trabajos marcados como publicados aparecen en la página pública.

La clave incluida en `config.js` es una clave publicable, no una clave secreta. No reemplazarla por `service_role` ni publicar credenciales privadas. El SQL concede lectura pública únicamente a los campos que la tienda necesita; las fotos de la web van a un bucket separado del almacenamiento privado del panel.

## GitHub Pages

Subí el contenido de `Bambino web` a un repositorio separado del panel Bambino. En GitHub, elegí **Settings → Pages**, seleccioná la rama y la carpeta raíz, y guardá. GitHub publicará la web con su propio enlace. Si usás un dominio personalizado, agregalo en la configuración de Pages.

## Contenido inicial

La página incluye muebles de melamina, muebles de pino, electricidad y otros trabajos, con precios a consultar para no inventar valores. El mapa apunta a De los Fortines 912, Azul, Buenos Aires. Los enlaces de Facebook, Instagram y TikTok, el teléfono de WhatsApp y el logo están configurados con los datos proporcionados.
