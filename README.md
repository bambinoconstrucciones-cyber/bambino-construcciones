# Bambino Construcciones — sitio web

Sitio independiente, listo para publicarse en GitHub Pages desde esta carpeta. La web muestra el catálogo del panel Bambino, permite armar un carrito y enviar el pedido por WhatsApp. También incluye un administrador protegido para publicar trabajos, fotos y precios.

## Preparación de Supabase

1. Abrí el proyecto `eimufadurxfzbkoumhqm` en Supabase y ejecutá `supabase-public-site.sql` si todavía no lo habías configurado. La cuenta asignada como propietaria se conserva en `bambino_public_store_owner`.
2. Ejecutá `supabase-shared-workspace.sql`. Este paso no cambia la cuenta propietaria ni combina los datos de espacios separados.
3. En Supabase **SQL Editor**, vinculá la cuenta de empresa al espacio principal. Reemplazá el correo por el que usa la cuenta de empresa y ejecutá:

   ```sql
   insert into public.bambino_workspace_members (owner_id, member_id)
   select store.owner_id, company_account.id
   from public.bambino_public_store_owner as store
   join auth.users as company_account
     on lower(company_account.email) = lower('CORREO_DE_LA_CUENTA_EMPRESA')
   where store.singleton = true
     and store.owner_id <> company_account.id
   on conflict (member_id) do nothing;
   ```

   La cuenta de empresa debe haberse registrado e iniciado sesión en el panel al menos una vez para que exista en `auth.users`. La fila de `bambino_public_store_owner` debe corresponder a la cuenta que ya contiene los datos que quieres conservar.
4. Para comprobar el vínculo, ejecutá:

   ```sql
   select company_account.email, membership.owner_id, store.owner_id as store_owner_id
   from public.bambino_workspace_members as membership
   join auth.users as company_account on company_account.id = membership.member_id
   join public.bambino_public_store_owner as store on store.singleton = true
   where lower(company_account.email) = lower('CORREO_DE_LA_CUENTA_EMPRESA');
   ```

   `owner_id` y `store_owner_id` deben coincidir. La cuenta original conserva su espacio; la cuenta de empresa pasa a leer y guardar en ese mismo espacio. Los datos que la cuenta de empresa hubiera guardado antes en su espacio separado quedan sin cambios en la base, pero no se mezclan ni aparecen en el espacio compartido.
5. Iniciá sesión en el panel con cualquiera de las dos cuentas y esperá a que muestre **Sincronizado**. En **Productos**, marcá **Mostrar este producto en la tienda online** y guardá. El nombre, categoría, descripción, precio, stock y stock mínimo se leen del producto; los datos privados del panel y el precio de costo no se exponen. Recargá la tienda pública para volver a consultar el catálogo.
6. Para administrar trabajos, categorías, fotos y precios del sitio, entrá a `index.html#gestion` con la cuenta propietaria original. La vinculación comparte el espacio del panel y las fotos de productos; no transfiere la administración del portfolio público.

Si volvés a ejecutar `supabase-schema.sql` del panel o `supabase-public-site.sql`, ejecutá también `supabase-shared-workspace.sql` después para restaurar los permisos compartidos.

La clave incluida en `config.js` es una clave publicable, no una clave secreta. No reemplazarla por `service_role` ni publicar credenciales privadas. El SQL concede lectura pública únicamente a los campos que la tienda necesita; las fotos de la web van a un bucket separado del almacenamiento privado del panel.

## GitHub Pages

Subí el contenido de `Bambino web` a un repositorio separado del panel Bambino. En GitHub, elegí **Settings → Pages**, seleccioná la rama y la carpeta raíz, y guardá. GitHub publicará la web con su propio enlace. Si usás un dominio personalizado, agregalo en la configuración de Pages.

## Contenido inicial

La página incluye muebles de melamina, muebles de pino, electricidad y otros trabajos, con precios a consultar para no inventar valores. El mapa apunta a De los Fortines 912, Azul, Buenos Aires. Los enlaces de Facebook, Instagram y TikTok, el teléfono de WhatsApp y el logo están configurados con los datos proporcionados.
