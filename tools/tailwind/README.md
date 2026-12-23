# CSS de Tailwind

Las páginas usan `css/tailwind.css` ya compilado (antes se compilaba en el navegador en cada visita).
**Si agregás una clase de Tailwind nueva en un HTML o JS, volvé a compilar** desde la raíz del repo:

```
npm i --no-save tailwindcss@3 @tailwindcss/typography@0.5
npx tailwindcss -c tools/tailwind/tailwind.config.js -i tools/tailwind/in.css -o css/tailwind.css --minify
npx tailwindcss -c tools/tailwind/tailwind.config.js -i tools/tailwind/in-nobase.css -o css/tailwind-nobase.css --minify
```
