# Logotipo de Nexora

## Idea

El símbolo es una "N" (inicial de Nexora) con un nodo de control sobre su diagonal. La N representa la marca y el nodo representa los parámetros que el cliente ajusta al configurar un producto.

## Construcción

- Cuadrícula de 32x32 unidades con una base cuadrada de esquinas redondeadas (`rx` 7.5).
- Letra N: trazo `M10 23V9l12 14V9` de 3.2 unidades, con extremos y uniones redondeados, en el color de fondo del tema.
- Nodo de control en (16, 16): disco de radio 3.5 en el color de la base y centro de radio 1.6 en el color de fondo.
- Logotipo horizontal: símbolo seguido de "Nexora" como contornos rellenos (no trazo ni fuente), en un `viewBox` de 120x32. Las mayúsculas ocupan de y=8 a y=24.

## Cómo se generó el texto

El texto no usa fuentes en tiempo de ejecución. Los contornos salen de Roboto Bold con fontTools:

```
pip install fonttools
python3 scripts/brand/gen_wordmark.py /usr/share/fonts/TTF/Roboto-Bold.ttf
```

El script imprime el ancho del `viewBox` y el atributo `d` del trazado. Ese `d` se pega en `TEXT_PATH` de `src/components/ui/Logo.tsx` y en `public/brand/logo-horizontal.svg`. Roboto se distribuye con licencia Apache 2.0, que permite este uso.

## Zona de respeto

Deja libre alrededor del logotipo, en los cuatro lados, 1/4 del lado del símbolo (S/4). En el logotipo horizontal, S es su alto.

## Tamaño mínimo

- Símbolo: 16 px de lado.
- Logotipo horizontal: 24 px de alto.

## Qué archivo usar

| Caso                                | Archivo o componente                                                 |
| ----------------------------------- | -------------------------------------------------------------------- |
| Interfaz de la aplicación           | `LogoSymbol` y `LogoHorizontal` de `src/components/ui/Logo.tsx`      |
| Pestaña del navegador               | `src/app/icon.svg`                                                   |
| Icono de Apple (pantalla de inicio) | `src/app/apple-icon.png` (180x180, fondo oscuro a sangre)            |
| Documentos externos                 | `public/brand/logo-simbolo.svg` y `public/brand/logo-horizontal.svg` |

Los colores salen de `currentColor` (la base, el nodo y el texto) y del fondo del tema (la N). Los archivos de `public/brand/` usan `var(--color-bg, #e9e9e6)` para verse bien fuera de la aplicación. El favicon tiene colores fijos y cambia con `prefers-color-scheme`. El PNG de Apple se renderizó con `rsvg-convert` a partir de un SVG equivalente con la N al 80 %.

## Usos correctos

- Sobre `--color-bg` o `--color-surface`, con el color heredado del tema.
- Con la proporción original y respetando la zona de respeto y el tamaño mínimo.

## Usos incorrectos

- Deformar o estirar el logotipo.
- Rotarlo, salvo la animación de hover del símbolo.
- Añadir sombras, degradados o colores fuera del tema.
- Sustituir el texto por una tipografía distinta.
- Ponerlo sobre fotos o fondos sin contraste.
